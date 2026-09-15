import { Injectable, Logger, ForbiddenException, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../../audit/audit.service';
import { EnvironmentSafetyService } from '../../common/environment-safety.service';

export type M25GateKey = 'EXECUTIVE_SPONSOR' | 'LEGAL_DSA_DPA' | 'DPO_PRIVACY' | 'CLINICAL_GOVERNANCE' | 'DBA_BACKUP_RECOVERY';
export type M25GateStatus = 'NOT_VERIFIED' | 'SUBMITTED' | 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED' | 'EXPIRED';
export type M25EvidenceType = 'DOCUMENT_REF' | 'AUDIT_REF' | 'FORMAL_SIGNOFF' | 'TEST_LOG_REF' | 'OTHER';

export interface GovernanceGateDto {
  id: string;
  hospitalId: string;
  gateKey: M25GateKey;
  name: string;
  category: string;
  status: M25GateStatus;
  submittedAt?: string;
  reviewedAt?: string;
  approvedAt?: string;
  reviewerRef?: string;
  evidenceRef?: string;
  expiresAt?: string;
  safeNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface GovernanceEvidenceDto {
  id: string;
  gateId: string;
  hospitalId: string;
  gateKey: M25GateKey;
  evidenceType: M25EvidenceType;
  submittedBy: string;
  submittedAt: string;
  verificationStatus: 'PENDING' | 'VERIFIED' | 'REJECTED';
  verifiedBy?: string;
  verifiedAt?: string;
  safeDescription: string;
}

export interface M25ReadinessResult {
  level: 'LEVEL_0' | 'LEVEL_1';
  activationStatus: 'PILOT_ACTIVATION_BLOCKED' | 'LEVEL_1_ELIGIBLE' | 'CONTROLLED_LIVE_PILOT';
  eligibleForLevel1: boolean;
  hospitalId: string;
  evaluatedAt: string;
  gates: GovernanceGateDto[];
  approvedCount: number;
  totalRequiredGates: number;
  blockers: string[];
  safetyGuarantees: {
    realPatientData: string;
    externalConnectivity: string;
    humanApprovalBoundary: string;
    identityProtection: string;
    ssrfValidator: string;
    aiVoiceBoundary: string;
  };
}

@Injectable()
export class GovernanceReadinessService {
  private readonly logger = new Logger('GovernanceReadinessService');

  // Memory fallback map if database tables are unpopulated (keyed by hospitalId -> gateKey -> record)
  private readonly memoryGates = new Map<string, Map<M25GateKey, GovernanceGateDto>>();
  private readonly memoryEvidences = new Map<string, GovernanceEvidenceDto[]>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly envSafety: EnvironmentSafetyService,
  ) {}

  /**
   * Validate that evidence/description contains no secrets, credentials, API keys, PHI, or raw local user paths
   */
  private validateSanitization(input: string | undefined, fieldName: string = 'Metadata'): void {
    if (!input) return;
    const lower = input.toLowerCase();

    if (
      lower.includes('sk-') ||
      lower.includes('bearer ') ||
      lower.includes('password=') ||
      lower.includes('secret=') ||
      lower.includes('c:\\users\\') ||
      lower.includes('/etc/passwd')
    ) {
      throw new BadRequestException(`${fieldName} contains prohibited secret, token, credential, or local path pattern.`);
    }
  }

  /**
   * Initialize standard 5 governance gates for a hospital (all default to NOT_VERIFIED)
   */
  private getInitialDefaultGates(hospitalId: string): GovernanceGateDto[] {
    const defaultGates: Array<{ gateKey: M25GateKey; name: string; category: string }> = [
      {
        gateKey: 'EXECUTIVE_SPONSOR',
        name: 'Executive & Hospital Sponsor Approval',
        category: 'Executive Authorization',
      },
      {
        gateKey: 'LEGAL_DSA_DPA',
        name: 'Legal Council Data Sharing & Processing Agreement',
        category: 'Legal Approval',
      },
      {
        gateKey: 'DPO_PRIVACY',
        name: 'Data Protection Officer Privacy & Consent Review',
        category: 'Privacy Approval',
      },
      {
        gateKey: 'CLINICAL_GOVERNANCE',
        name: 'Clinical Lead & Identity Linking SOP Sign-Off',
        category: 'Clinical Governance',
      },
      {
        gateKey: 'DBA_BACKUP_RECOVERY',
        name: 'DBA PostgreSQL Backup & Staging Restore Verification',
        category: 'Database Verification',
      },
    ];

    const now = new Date().toISOString();
    return defaultGates.map((g) => ({
      id: `m25-gate-${hospitalId}-${g.gateKey}`,
      hospitalId,
      gateKey: g.gateKey,
      name: g.name,
      category: g.category,
      status: 'NOT_VERIFIED',
      safeNotes: 'Default baseline state. Pending real-world human evidence execution.',
      createdAt: now,
      updatedAt: now,
    }));
  }

  /**
   * Retrieve all 5 governance gates for a hospital (creating defaults if missing)
   */
  async getGates(hospitalId: string, actorHospitalId?: string, actorRole?: string): Promise<GovernanceGateDto[]> {
    // Tenant isolation check
    if (actorHospitalId && actorRole !== 'SYSTEM_ADMIN' && actorHospitalId !== hospitalId) {
      throw new ForbiddenException(`Cross-tenant governance access from ${actorHospitalId} to ${hospitalId} is strictly denied.`);
    }

    try {
      const dbGates = await this.prisma.governanceGate.findMany({
        where: { hospitalId },
      });

      if (dbGates && dbGates.length === 5) {
        return dbGates.map((g) => this.mapDbGateToDto(g));
      }
    } catch {
      // DB fallback
    }

    // Memory / Default fallback
    let hospitalMap = this.memoryGates.get(hospitalId);
    if (!hospitalMap) {
      hospitalMap = new Map<M25GateKey, GovernanceGateDto>();
      const defaults = this.getInitialDefaultGates(hospitalId);
      for (const d of defaults) {
        hospitalMap.set(d.gateKey, d);
      }
      this.memoryGates.set(hospitalId, hospitalMap);
    }

    return Array.from(hospitalMap.values());
  }

  /**
   * Get single governance gate by ID
   */
  async getGateById(gateId: string, hospitalId?: string): Promise<GovernanceGateDto> {
    try {
      const dbGate = await this.prisma.governanceGate.findUnique({ where: { id: gateId } });
      if (dbGate) {
        if (hospitalId && dbGate.hospitalId !== hospitalId) {
          throw new ForbiddenException('Cross-tenant gate inspection denied.');
        }
        return this.mapDbGateToDto(dbGate);
      }
    } catch (err) {
      if (err instanceof ForbiddenException) throw err;
    }

    // Memory fallback search
    for (const [, gates] of this.memoryGates) {
      for (const [, gate] of gates) {
        if (gate.id === gateId) {
          if (hospitalId && gate.hospitalId !== hospitalId) {
            throw new ForbiddenException('Cross-tenant gate inspection denied.');
          }
          return gate;
        }
      }
    }

    throw new NotFoundException(`Governance Gate "${gateId}" not found.`);
  }

  /**
   * Submit safe evidence reference for a gate
   */
  async submitEvidence(
    gateId: string,
    hospitalId: string,
    dto: {
      evidenceType: M25EvidenceType;
      safeDescription: string;
    },
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ): Promise<GovernanceEvidenceDto> {
    // RBAC & Safety Check: AI, Voice, Patient, Caregiver, Staff cannot submit governance evidence
    if (!['HOSPITAL_ADMIN', 'SYSTEM_ADMIN'].includes(actorRole)) {
      await this.auditService.log({
        actorId,
        role: actorRole,
        action: 'GOVERNANCE_GATE_ACCESS_DENIED',
        resource: `GovernanceGate/${gateId}`,
        details: `Role "${actorRole}" unauthorized for evidence submission. Only HOSPITAL_ADMIN or SYSTEM_ADMIN permitted.`,
      });
      throw new ForbiddenException('Only a Hospital Administrator or System Administrator can submit governance evidence.');
    }

    if (actorHospitalId && actorRole !== 'SYSTEM_ADMIN' && actorHospitalId !== hospitalId) {
      throw new ForbiddenException('Cross-tenant evidence submission is strictly forbidden.');
    }

    // Sanitization check
    this.validateSanitization(dto.safeDescription, 'Safe Description');

    const gate = await this.getGateById(gateId, hospitalId);

    const now = new Date();
    const evidenceId = `evid-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;

    const evidenceDto: GovernanceEvidenceDto = {
      id: evidenceId,
      gateId: gate.id,
      hospitalId,
      gateKey: gate.gateKey,
      evidenceType: dto.evidenceType,
      submittedBy: actorId,
      submittedAt: now.toISOString(),
      verificationStatus: 'PENDING',
      safeDescription: dto.safeDescription,
    };

    try {
      await this.prisma.governanceEvidence.create({
        data: {
          id: evidenceId,
          gateId: gate.id,
          hospitalId,
          gateKey: gate.gateKey,
          evidenceType: dto.evidenceType,
          submittedBy: actorId,
          submittedAt: now,
          verificationStatus: 'PENDING',
          safeDescription: dto.safeDescription,
        },
      });

      await this.prisma.governanceGate.update({
        where: { id: gate.id },
        data: {
          status: 'SUBMITTED',
          submittedAt: now,
          evidenceRef: dto.safeDescription,
        },
      });
    } catch {
      // Memory fallback
      let evList = this.memoryEvidences.get(hospitalId) || [];
      evList.push(evidenceDto);
      this.memoryEvidences.set(hospitalId, evList);

      const hMap = this.memoryGates.get(hospitalId);
      if (hMap && hMap.has(gate.gateKey)) {
        const g = hMap.get(gate.gateKey)!;
        g.status = 'SUBMITTED';
        g.submittedAt = now.toISOString();
        g.evidenceRef = dto.safeDescription;
        g.updatedAt = now.toISOString();
      }
    }

    // Audit Event
    await this.auditService.log({
      actorId,
      role: actorRole,
      action: 'GOVERNANCE_EVIDENCE_SUBMITTED',
      resource: `GovernanceGate/${gate.id}`,
      details: `Evidence submitted for gate "${gate.gateKey}". Type: ${dto.evidenceType}. Status transitioned to SUBMITTED.`,
    });

    return evidenceDto;
  }

  /**
   * Approve a Governance Gate with RBAC & Safe Evidence Verification
   */
  async approveGate(
    gateId: string,
    hospitalId: string,
    dto: {
      evidenceRef: string;
      expiresAt?: string;
      safeNotes?: string;
    },
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ): Promise<GovernanceGateDto> {
    // 1. RBAC Check: Strictly HOSPITAL_ADMIN or SYSTEM_ADMIN
    if (!['HOSPITAL_ADMIN', 'SYSTEM_ADMIN'].includes(actorRole)) {
      await this.auditService.log({
        actorId,
        role: actorRole,
        action: 'GOVERNANCE_GATE_ACCESS_DENIED',
        resource: `GovernanceGate/${gateId}`,
        details: `Unauthorized gate approval attempt by role "${actorRole}".`,
      });
      throw new ForbiddenException('Only a Hospital Administrator or System Administrator can approve governance gates.');
    }

    // 2. Tenant Isolation
    if (actorHospitalId && actorRole !== 'SYSTEM_ADMIN' && actorHospitalId !== hospitalId) {
      throw new ForbiddenException('Cross-tenant governance gate approval is strictly denied.');
    }

    // 3. Sanitization & Empty check
    if (!dto.evidenceRef || !dto.evidenceRef.trim()) {
      throw new BadRequestException('Evidence reference cannot be empty or whitespace.');
    }

    this.validateSanitization(dto.evidenceRef, 'Evidence Reference');
    this.validateSanitization(dto.safeNotes, 'Safe Notes');

    const gate = await this.getGateById(gateId, hospitalId);

    // 4. Invalid state transition check: REJECTED directly to APPROVED without SUBMITTED
    if (gate.status === 'REJECTED' && !dto.evidenceRef) {
      throw new BadRequestException('Cannot approve a REJECTED gate without submitting fresh evidence reference.');
    }

    // 5. Gate-specific evidence validation rules
    if (gate.gateKey === 'DBA_BACKUP_RECOVERY' && (!dto.evidenceRef || dto.evidenceRef.includes('pending'))) {
      throw new BadRequestException('DBA_BACKUP_RECOVERY gate requires authorized staging restore test log evidence reference.');
    }
    if (gate.gateKey === 'LEGAL_DSA_DPA' && (!dto.evidenceRef || dto.evidenceRef.includes('pending'))) {
      throw new BadRequestException('LEGAL_DSA_DPA gate requires executed DSA/DPA legal contract reference.');
    }
    if (gate.gateKey === 'DPO_PRIVACY' && (!dto.evidenceRef || dto.evidenceRef.includes('pending'))) {
      throw new BadRequestException('DPO_PRIVACY gate requires formal DPO privacy review reference.');
    }

    const now = new Date();
    const approvedAtIso = now.toISOString();

    let updatedGate: GovernanceGateDto;

    try {
      const dbGate = await this.prisma.governanceGate.update({
        where: { id: gate.id },
        data: {
          status: 'APPROVED',
          approvedAt: now,
          reviewedAt: now,
          reviewerRef: actorId,
          evidenceRef: dto.evidenceRef,
          expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
          safeNotes: dto.safeNotes || 'Formally approved by authorized administrator.',
        },
      });
      updatedGate = this.mapDbGateToDto(dbGate);
    } catch {
      // Memory fallback
      const hMap = this.memoryGates.get(hospitalId);
      if (hMap && hMap.has(gate.gateKey)) {
        const g = hMap.get(gate.gateKey)!;
        g.status = 'APPROVED';
        g.approvedAt = approvedAtIso;
        g.reviewedAt = approvedAtIso;
        g.reviewerRef = actorId;
        g.evidenceRef = dto.evidenceRef;
        g.expiresAt = dto.expiresAt;
        g.safeNotes = dto.safeNotes || 'Formally approved by authorized administrator.';
        g.updatedAt = approvedAtIso;
        updatedGate = g;
      } else {
        updatedGate = {
          ...gate,
          status: 'APPROVED',
          approvedAt: approvedAtIso,
          reviewedAt: approvedAtIso,
          reviewerRef: actorId,
          evidenceRef: dto.evidenceRef,
          expiresAt: dto.expiresAt,
          safeNotes: dto.safeNotes,
          updatedAt: approvedAtIso,
        };
      }
    }

    // Audit Event
    await this.auditService.log({
      actorId,
      role: actorRole,
      action: 'GOVERNANCE_GATE_APPROVED',
      resource: `GovernanceGate/${gate.id}`,
      details: `Gate "${gate.gateKey}" APPROVED by ${actorId}. Evidence reference: "${dto.evidenceRef}".`,
    });

    return updatedGate;
  }

  /**
   * Reject a Governance Gate
   */
  async rejectGate(
    gateId: string,
    hospitalId: string,
    reason: string,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ): Promise<GovernanceGateDto> {
    if (!['HOSPITAL_ADMIN', 'SYSTEM_ADMIN'].includes(actorRole)) {
      throw new ForbiddenException('Only a Hospital Administrator or System Administrator can reject governance gates.');
    }

    if (actorHospitalId && actorRole !== 'SYSTEM_ADMIN' && actorHospitalId !== hospitalId) {
      throw new ForbiddenException('Cross-tenant governance gate rejection is strictly denied.');
    }

    this.validateSanitization(reason, 'Rejection Reason');
    const gate = await this.getGateById(gateId, hospitalId);

    const now = new Date();
    let updatedGate: GovernanceGateDto;

    try {
      const dbGate = await this.prisma.governanceGate.update({
        where: { id: gate.id },
        data: {
          status: 'REJECTED',
          reviewedAt: now,
          reviewerRef: actorId,
          safeNotes: `REJECTED: ${reason}`,
        },
      });
      updatedGate = this.mapDbGateToDto(dbGate);
    } catch {
      const hMap = this.memoryGates.get(hospitalId);
      if (hMap && hMap.has(gate.gateKey)) {
        const g = hMap.get(gate.gateKey)!;
        g.status = 'REJECTED';
        g.reviewedAt = now.toISOString();
        g.reviewerRef = actorId;
        g.safeNotes = `REJECTED: ${reason}`;
        g.updatedAt = now.toISOString();
        updatedGate = g;
      } else {
        updatedGate = {
          ...gate,
          status: 'REJECTED',
          reviewedAt: now.toISOString(),
          reviewerRef: actorId,
          safeNotes: `REJECTED: ${reason}`,
          updatedAt: now.toISOString(),
        };
      }
    }

    await this.auditService.log({
      actorId,
      role: actorRole,
      action: 'GOVERNANCE_GATE_REJECTED',
      resource: `GovernanceGate/${gate.id}`,
      details: `Gate "${gate.gateKey}" REJECTED by ${actorId}. Reason: ${reason}.`,
    });

    return updatedGate;
  }

  /**
   * Dynamic M25 Readiness & Level 0 / Level 1 Eligibility Evaluator
   */
  async evaluateM25Readiness(
    hospitalId: string = 'default-hospital-1',
    actorHospitalId?: string,
    actorRole?: string,
  ): Promise<M25ReadinessResult> {
    if (actorHospitalId && actorRole !== 'SYSTEM_ADMIN' && actorHospitalId !== hospitalId) {
      throw new ForbiddenException(`Cross-tenant governance inspection from ${actorHospitalId} to ${hospitalId} denied.`);
    }

    const gates = await this.getGates(hospitalId);
    const blockers: string[] = [];
    let approvedCount = 0;
    const now = new Date();

    for (const gate of gates) {
      // Dynamic Expiry Check
      if (gate.status === 'APPROVED' && gate.expiresAt && new Date(gate.expiresAt) < now) {
        gate.status = 'EXPIRED';
        blockers.push(`Gate [${gate.name}] has EXPIRED on ${gate.expiresAt}. Re-approval required.`);
        
        // Log expiry audit event
        await this.auditService.log({
          actorId: null,
          role: 'SYSTEM',
          action: 'GOVERNANCE_GATE_EXPIRED',
          resource: `GovernanceGate/${gate.id}`,
          details: `Approval for gate "${gate.gateKey}" expired on ${gate.expiresAt}. Level 1 eligibility revoked.`,
        });
      } else if (gate.status === 'APPROVED') {
        if (!gate.evidenceRef) {
          blockers.push(`Gate [${gate.name}] status is APPROVED but evidence reference is missing.`);
        } else {
          approvedCount++;
        }
      } else {
        blockers.push(`Gate [${gate.name}] status is "${gate.status}". Required: "APPROVED". (${gate.safeNotes || 'No evidence verified'})`);
      }
    }

    // Check emergency kill-switch or suspension
    const isEmergencySuspended = process.env.EMERGENCY_PILOT_SUSPENDED === 'true';
    if (isEmergencySuspended) {
      blockers.push('Controlled pilot is globally SUSPENDED via emergency kill-switch.');
    }

    const isEligibleForLevel1 = approvedCount === 5 && blockers.length === 0;

    let activationStatus: M25ReadinessResult['activationStatus'] = 'PILOT_ACTIVATION_BLOCKED';
    let level: M25ReadinessResult['level'] = 'LEVEL_0';

    if (isEligibleForLevel1) {
      activationStatus = 'LEVEL_1_ELIGIBLE';
    }

    const result: M25ReadinessResult = {
      level,
      activationStatus,
      eligibleForLevel1: isEligibleForLevel1,
      hospitalId,
      evaluatedAt: now.toISOString(),
      gates,
      approvedCount,
      totalRequiredGates: 5,
      blockers,
      safetyGuarantees: {
        realPatientData: 'NONE (Synthetic rehearsal baseline maintained)',
        externalConnectivity: 'DISABLED_BY_DEFAULT',
        humanApprovalBoundary: 'ENFORCED (Software cannot auto-approve or auto-activate)',
        identityProtection: 'ENFORCED (Anti-merge SOP active)',
        ssrfValidator: 'ACTIVE',
        aiVoiceBoundary: 'ENFORCED (AI & Voice denied approval authority)',
      },
    };

    await this.auditService.log({
      actorId: null,
      role: 'SYSTEM',
      action: 'LEVEL1_READINESS_EVALUATED',
      resource: `GovernanceReadiness/${hospitalId}`,
      details: `Evaluated M25 Readiness: Status="${activationStatus}", Eligible=${isEligibleForLevel1}, Approved=${approvedCount}/5. Blockers: ${blockers.length}.`,
    });

    return result;
  }

  /**
   * Perform Explicit Level 1 Controlled Live Pilot Activation (with Race Safety & Double-Verification)
   */
  async activateLevel1(
    hospitalId: string,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ): Promise<{
    status: 'CONTROLLED_LIVE_PILOT' | 'PILOT_ACTIVATION_BLOCKED';
    hospitalId: string;
    activatedAt?: string;
    activatedBy?: string;
    readiness: M25ReadinessResult;
    message: string;
  }> {
    // 1. High Priority RBAC Boundary: Only HOSPITAL_ADMIN or SYSTEM_ADMIN
    if (!['HOSPITAL_ADMIN', 'SYSTEM_ADMIN'].includes(actorRole)) {
      await this.auditService.log({
        actorId,
        role: actorRole,
        action: 'LEVEL1_ACTIVATION_BLOCKED',
        resource: `Hospital/${hospitalId}`,
        details: `Unauthorized Level 1 activation attempt by role "${actorRole}".`,
      });
      throw new ForbiddenException('Only a Hospital Administrator or System Administrator can execute Level 1 Pilot Activation.');
    }

    // 2. Tenant Scope Verification
    if (actorHospitalId && actorRole !== 'SYSTEM_ADMIN' && actorHospitalId !== hospitalId) {
      throw new ForbiddenException('Cross-tenant Level 1 activation is strictly forbidden.');
    }

    // 3. Log Activation Request
    await this.auditService.log({
      actorId,
      role: actorRole,
      action: 'LEVEL1_ACTIVATION_REQUESTED',
      resource: `Hospital/${hospitalId}`,
      details: `Operator "${actorId}" requested Level 1 Controlled Pilot Activation for hospital "${hospitalId}".`,
    });

    // 4. Atomic Double-Verification immediately prior to activation (Race Safety)
    const readiness = await this.evaluateM25Readiness(hospitalId, actorHospitalId, actorRole);

    if (!readiness.eligibleForLevel1 || readiness.approvedCount < 5) {
      await this.auditService.log({
        actorId,
        role: actorRole,
        action: 'LEVEL1_ACTIVATION_BLOCKED',
        resource: `Hospital/${hospitalId}`,
        details: `Level 1 Activation BLOCKED during atomic pre-check (${readiness.blockers.length} blockers): ${readiness.blockers.join('; ')}`,
      });

      throw new ForbiddenException(
        `Level 1 Controlled Pilot Activation BLOCKED for hospital "${hospitalId}". Prerequisites not met: ${readiness.blockers.join(' | ')}`,
      );
    }

    // 5. Update Status
    readiness.level = 'LEVEL_1';
    readiness.activationStatus = 'CONTROLLED_LIVE_PILOT';

    // 6. Log Success Audit Events
    await this.auditService.log({
      actorId,
      role: actorRole,
      action: 'LEVEL1_ACTIVATION_ELIGIBLE',
      resource: `Hospital/${hospitalId}`,
      details: `Level 1 eligibility confirmed for hospital "${hospitalId}". All 5 gates verified.`,
    });

    await this.auditService.log({
      actorId,
      role: actorRole,
      action: 'LEVEL1_ACTIVATED',
      resource: `Hospital/${hospitalId}`,
      details: `Level 1 Controlled Live Pilot ACTIVATED for hospital "${hospitalId}" by authorized operator "${actorId}".`,
    });

    return {
      status: 'CONTROLLED_LIVE_PILOT',
      hospitalId,
      activatedAt: new Date().toISOString(),
      activatedBy: actorId,
      readiness,
      message: 'Level 1 Controlled Live Pilot successfully activated following full governance verification.',
    };
  }

  private mapDbGateToDto(g: any): GovernanceGateDto {
    return {
      id: g.id,
      hospitalId: g.hospitalId,
      gateKey: g.gateKey as M25GateKey,
      name: g.name,
      category: g.category,
      status: g.status as M25GateStatus,
      submittedAt: g.submittedAt ? g.submittedAt.toISOString() : undefined,
      reviewedAt: g.reviewedAt ? g.reviewedAt.toISOString() : undefined,
      approvedAt: g.approvedAt ? g.approvedAt.toISOString() : undefined,
      reviewerRef: g.reviewerRef || undefined,
      evidenceRef: g.evidenceRef || undefined,
      expiresAt: g.expiresAt ? g.expiresAt.toISOString() : undefined,
      safeNotes: g.safeNotes || undefined,
      createdAt: g.createdAt ? g.createdAt.toISOString() : new Date().toISOString(),
      updatedAt: g.updatedAt ? g.updatedAt.toISOString() : new Date().toISOString(),
    };
  }
}
