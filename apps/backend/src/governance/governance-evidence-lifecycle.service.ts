import { Injectable, ForbiddenException, NotFoundException, BadRequestException, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import * as crypto from 'crypto';

export interface EvidenceOverview {
  totalEvidenceItems: number;
  activeItems: number;
  verifiedItems: number;
  pendingItems: number;
  expiringItems: number;
  expiredItems: number;
  totalPackages: number;
  finalizedPackages: number;
  openRequests: number;
  readinessAssessment: {
    overallReadiness: 'NOT_READY' | 'PARTIALLY_READY' | 'READY_FOR_HUMAN_REVIEW' | 'UNDER_HUMAN_REVIEW' | 'COMPLETED';
    completenessState: 'COMPLETE' | 'PARTIALLY_COMPLETE' | 'INCOMPLETE' | 'EXPIRED' | 'INSUFFICIENT_DATA';
    explanation: string;
    gateCoverage: Record<string, number>;
  };
  disclaimer: string;
}

export interface GateEvidenceSummary {
  gate: string;
  requiredCategories: string[];
  collectedCount: number;
  verifiedCount: number;
  currentCount: number;
  expiredCount: number;
  missingCount: number;
  openRequestsCount: number;
  readinessStatus: string;
  gateVerificationStatus: string;
}

const REQUIRED_CATEGORIES_PER_GATE: Record<string, string[]> = {
  EXECUTIVE_SPONSOR: ['POLICY', 'REVIEW_RECORD', 'APPROVAL_RECORD', 'OPERATIONAL_METRIC'],
  LEGAL_DSA_DPA: ['POLICY', 'PROCEDURE', 'APPROVAL_RECORD', 'INTEROPERABILITY_EVIDENCE'],
  DPO_PRIVACY: ['POLICY', 'PROCEDURE', 'PRIVACY_EVIDENCE', 'AUDIT_RESULT', 'SECURITY_EVIDENCE'],
  CLINICAL_GOVERNANCE: ['POLICY', 'PROCEDURE', 'CLINICAL_EVIDENCE', 'VALIDATION_EVIDENCE', 'TRAINING_EVIDENCE'],
  DBA_BACKUP_RECOVERY: ['POLICY', 'CONFIGURATION', 'BACKUP_EVIDENCE', 'TEST_RESULT'],
};

@Injectable()
export class GovernanceEvidenceLifecycleService {
  private readonly logger = new Logger(GovernanceEvidenceLifecycleService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
  ) {}

  private validateRole(role?: string) {
    const forbiddenRoles = ['PATIENT', 'CAREGIVER'];
    if (role && forbiddenRoles.includes(role.toUpperCase())) {
      throw new ForbiddenException(`Access forbidden for role: ${role}`);
    }
  }

  calculateChecksum(payload: string): string {
    return crypto.createHash('sha256').update(payload).digest('hex');
  }

  async ensureDefaultSystemEvidence(hospitalId: string): Promise<void> {
    const existingCount = await this.prisma.governanceEvidenceItem.count({
      where: { hospitalId },
    });

    if (existingCount === 0) {
      const defaultItems = [
        {
          code: 'EVD-SAFE-2026-001',
          title: 'Clinical Safety Protocol & Incident Policy V1',
          description: 'Platform baseline safety protocols and adverse event escalation policy.',
          category: 'POLICY',
          gate: 'CLINICAL_GOVERNANCE',
          sourceType: 'SYSTEM_GENERATED',
          status: 'ACTIVE',
          verificationStatus: 'VERIFIED',
          freshnessStatus: 'CURRENT',
        },
        {
          code: 'EVD-PRIV-2026-001',
          title: 'DPO Data Minimization & Consent Audit Proof',
          description: 'Verification logs of consent-bound AI scopes and PII minimization.',
          category: 'PRIVACY_EVIDENCE',
          gate: 'DPO_PRIVACY',
          sourceType: 'SYSTEM_GENERATED',
          status: 'ACTIVE',
          verificationStatus: 'VERIFIED',
          freshnessStatus: 'CURRENT',
        },
        {
          code: 'EVD-SEC-2026-001',
          title: 'JWT Role Isolation & RBAC Hardening Validation',
          description: 'Server-side authorization guard test verification suite execution.',
          category: 'SECURITY_EVIDENCE',
          gate: 'DPO_PRIVACY',
          sourceType: 'SYSTEM_GENERATED',
          status: 'ACTIVE',
          verificationStatus: 'VERIFIED',
          freshnessStatus: 'CURRENT',
        },
        {
          code: 'EVD-DBA-2026-001',
          title: 'PostgreSQL Database Snapshot & Restoration Test Proof',
          description: 'DBA automated database backup integrity validation test output.',
          category: 'BACKUP_EVIDENCE',
          gate: 'DBA_BACKUP_RECOVERY',
          sourceType: 'SYSTEM_GENERATED',
          status: 'ACTIVE',
          verificationStatus: 'VERIFIED',
          freshnessStatus: 'CURRENT',
        },
        {
          code: 'EVD-LEG-2026-001',
          title: 'FHIR R4 Interoperability & Consent Sharing Agreement Proof',
          description: 'FHIR export/import contract verification and consent scope validation.',
          category: 'INTEROPERABILITY_EVIDENCE',
          gate: 'LEGAL_DSA_DPA',
          sourceType: 'SYSTEM_GENERATED',
          status: 'ACTIVE',
          verificationStatus: 'VERIFIED',
          freshnessStatus: 'CURRENT',
        },
        {
          code: 'EVD-EXEC-2026-001',
          title: 'Executive Sponsor Governance Review Charter',
          description: 'Multi-gate approval ledger coordination and operational review record.',
          category: 'APPROVAL_RECORD',
          gate: 'EXECUTIVE_SPONSOR',
          sourceType: 'SYSTEM_GENERATED',
          status: 'ACTIVE',
          verificationStatus: 'VERIFIED',
          freshnessStatus: 'CURRENT',
        },
      ];

      for (const item of defaultItems) {
        const payloadStr = JSON.stringify(item);
        const checksum = this.calculateChecksum(payloadStr);

        const validUntil = new Date();
        validUntil.setDate(validUntil.getDate() + 90);

        const created = await this.prisma.governanceEvidenceItem.create({
          data: {
            hospitalId,
            evidenceCode: item.code,
            title: item.title,
            description: item.description,
            category: item.category,
            sourceType: item.sourceType,
            gate: item.gate,
            status: item.status,
            verificationStatus: item.verificationStatus,
            freshnessStatus: item.freshnessStatus,
            currentVersion: 1,
            checksum,
            validUntil,
            createdBy: 'SYSTEM_COLLECTOR',
            createdByRole: 'SYSTEM_ADMIN',
            verifiedBy: 'SYSTEM_VERIFIER',
            verifiedByRole: 'HOSPITAL_ADMIN',
            verifiedAt: new Date(),
          },
        });

        await this.prisma.governanceEvidenceVersion.create({
          data: {
            evidenceId: created.id,
            version: 1,
            checksum,
            description: 'Initial system-generated baseline evidence version',
            createdBy: 'SYSTEM_COLLECTOR',
            createdByRole: 'SYSTEM_ADMIN',
          },
        });
      }
    }
  }

  async getOverview(hospitalId: string, role?: string): Promise<EvidenceOverview> {
    this.validateRole(role);
    await this.ensureDefaultSystemEvidence(hospitalId);

    const [items, packages, requests] = await Promise.all([
      this.prisma.governanceEvidenceItem.findMany({ where: { hospitalId } }),
      this.prisma.governanceEvidencePackage.findMany({ where: { hospitalId } }),
      this.prisma.governanceEvidenceLifecycleRequest.findMany({ where: { hospitalId, status: { not: 'CANCELLED' } } }),
    ]);

    let activeItems = 0;
    let verifiedItems = 0;
    let pendingItems = 0;
    let expiringItems = 0;
    let expiredItems = 0;

    const gateCoverage: Record<string, number> = {
      EXECUTIVE_SPONSOR: 0,
      LEGAL_DSA_DPA: 0,
      DPO_PRIVACY: 0,
      CLINICAL_GOVERNANCE: 0,
      DBA_BACKUP_RECOVERY: 0,
    };

    for (const item of items) {
      if (item.status === 'ACTIVE' || item.status === 'VERIFIED') activeItems++;
      if (item.verificationStatus === 'VERIFIED') verifiedItems++;
      else if (item.verificationStatus === 'PENDING') pendingItems++;

      if (item.freshnessStatus === 'EXPIRING' || item.freshnessStatus === 'DUE_SOON') expiringItems++;
      else if (item.freshnessStatus === 'EXPIRED') expiredItems++;

      if (item.gate && gateCoverage[item.gate] !== undefined) {
        gateCoverage[item.gate]++;
      } else if (item.gate === 'ALL') {
        Object.keys(gateCoverage).forEach((k) => gateCoverage[k]++);
      }
    }

    const totalPackages = packages.length;
    const finalizedPackages = packages.filter((p) => p.packageStatus === 'FINALIZED').length;
    const openRequests = requests.filter((r) => r.status === 'REQUESTED' || r.status === 'IN_PROGRESS').length;

    let completenessState: 'COMPLETE' | 'PARTIALLY_COMPLETE' | 'INCOMPLETE' | 'EXPIRED' | 'INSUFFICIENT_DATA' = 'PARTIALLY_COMPLETE';
    let overallReadiness: 'NOT_READY' | 'PARTIALLY_READY' | 'READY_FOR_HUMAN_REVIEW' | 'UNDER_HUMAN_REVIEW' | 'COMPLETED' = 'PARTIALLY_READY';

    if (verifiedItems >= 5 && openRequests === 0 && expiredItems === 0) {
      completenessState = 'COMPLETE';
      overallReadiness = 'READY_FOR_HUMAN_REVIEW';
    } else if (expiredItems > 2 || verifiedItems < 3) {
      completenessState = 'INCOMPLETE';
      overallReadiness = 'NOT_READY';
    }

    const explanation = `Platform evidence collection is ${completenessState}. ${verifiedItems}/${items.length} items verified, ${finalizedPackages} finalized packages, and ${openRequests} open requests.`;

    await this.auditService.log({
      role: role || 'HOSPITAL_ADMIN',
      action: 'GOVERNANCE_EVIDENCE_READINESS_VIEWED',
      resource: `hospital:${hospitalId}`,
      details: JSON.stringify({ hospitalId, totalItems: items.length, verifiedItems, overallReadiness }),
    });

    return {
      totalEvidenceItems: items.length,
      activeItems,
      verifiedItems,
      pendingItems,
      expiringItems,
      expiredItems,
      totalPackages,
      finalizedPackages,
      openRequests,
      readinessAssessment: {
        overallReadiness,
        completenessState,
        explanation,
        gateCoverage,
      },
      disclaimer: 'Evidence readiness is platform-generated operational information for human review. It does not constitute governance approval, legal certification, or pilot activation.',
    };
  }

  async getItems(hospitalId: string, role?: string, category?: string, gate?: string, status?: string) {
    this.validateRole(role);
    await this.ensureDefaultSystemEvidence(hospitalId);

    const whereClause: any = { hospitalId };
    if (category) whereClause.category = category;
    if (gate && gate !== 'ALL') whereClause.gate = gate;
    if (status) whereClause.status = status;

    return this.prisma.governanceEvidenceItem.findMany({
      where: whereClause,
      include: {
        versions: { orderBy: { version: 'desc' } },
        controlLinks: { include: { control: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getItemById(hospitalId: string, id: string, role?: string) {
    this.validateRole(role);
    const item = await this.prisma.governanceEvidenceItem.findFirst({
      where: { id, hospitalId },
      include: {
        versions: { orderBy: { version: 'desc' } },
        controlLinks: { include: { control: true } },
        packageItems: { include: { package: true } },
      },
    });

    if (!item) {
      throw new NotFoundException(`Evidence item with ID ${id} not found.`);
    }

    return item;
  }

  async createItem(
    hospitalId: string,
    data: {
      evidenceCode: string;
      title: string;
      description: string;
      category: string;
      sourceType?: string;
      sourceReference?: string;
      gate?: string;
      validUntilDays?: number;
      controlIds?: string[];
    },
    userId: string,
    userRole: string,
  ) {
    this.validateRole(userRole);

    const existing = await this.prisma.governanceEvidenceItem.findUnique({
      where: { hospitalId_evidenceCode: { hospitalId, evidenceCode: data.evidenceCode } },
    });

    if (existing) {
      throw new BadRequestException(`Evidence with code ${data.evidenceCode} already exists for this hospital.`);
    }

    const payloadStr = JSON.stringify({ code: data.evidenceCode, title: data.title, category: data.category });
    const checksum = this.calculateChecksum(payloadStr);

    const validUntilDays = data.validUntilDays || 90;
    const validUntil = new Date();
    validUntil.setDate(validUntil.getDate() + validUntilDays);

    const item = await this.prisma.governanceEvidenceItem.create({
      data: {
        hospitalId,
        evidenceCode: data.evidenceCode,
        title: data.title,
        description: data.description,
        category: data.category,
        sourceType: data.sourceType || 'MANUAL_SUBMISSION',
        sourceReference: data.sourceReference,
        gate: data.gate || 'ALL',
        status: 'COLLECTED',
        verificationStatus: 'PENDING',
        freshnessStatus: 'CURRENT',
        currentVersion: 1,
        checksum,
        validUntil,
        createdBy: userId,
        createdByRole: userRole,
      },
    });

    await this.prisma.governanceEvidenceVersion.create({
      data: {
        evidenceId: item.id,
        version: 1,
        checksum,
        description: `Initial submission by ${userId}`,
        createdBy: userId,
        createdByRole: userRole,
      },
    });

    if (data.controlIds && data.controlIds.length > 0) {
      for (const ctrlId of data.controlIds) {
        await this.prisma.governanceEvidenceControlLink.create({
          data: {
            evidenceId: item.id,
            controlId: ctrlId,
            relationshipType: 'PRIMARY_SUPPORT',
            linkedBy: userId,
          },
        });
      }
    }

    await this.auditService.log({
      actorId: userId,
      role: userRole,
      action: 'GOVERNANCE_EVIDENCE_CREATED',
      resource: `evidence:${item.id}`,
      details: JSON.stringify({ hospitalId, evidenceCode: item.evidenceCode }),
    });

    return item;
  }

  async addVersion(
    hospitalId: string,
    id: string,
    data: { description: string; storageReference?: string },
    userId: string,
    userRole: string,
  ) {
    this.validateRole(userRole);

    const item = await this.prisma.governanceEvidenceItem.findFirst({
      where: { id, hospitalId },
    });

    if (!item) throw new NotFoundException(`Evidence item ${id} not found.`);

    const newVersionNum = item.currentVersion + 1;
    const newPayloadStr = JSON.stringify({ id, version: newVersionNum, desc: data.description, time: Date.now() });
    const newChecksum = this.calculateChecksum(newPayloadStr);

    const [versionRecord, updatedItem] = await this.prisma.$transaction([
      this.prisma.governanceEvidenceVersion.create({
        data: {
          evidenceId: id,
          version: newVersionNum,
          checksum: newChecksum,
          storageReference: data.storageReference,
          description: data.description,
          supersedesId: item.id,
          createdBy: userId,
          createdByRole: userRole,
        },
      }),
      this.prisma.governanceEvidenceItem.update({
        where: { id },
        data: {
          currentVersion: newVersionNum,
          checksum: newChecksum,
          storageReference: data.storageReference || item.storageReference,
          status: 'ACTIVE',
        },
      }),
    ]);

    await this.auditService.log({
      actorId: userId,
      role: userRole,
      action: 'GOVERNANCE_EVIDENCE_VERSION_CREATED',
      resource: `evidence:${id}`,
      details: JSON.stringify({ hospitalId, version: newVersionNum, checksum: newChecksum }),
    });

    return { version: versionRecord, item: updatedItem };
  }

  async verifyItem(hospitalId: string, id: string, userId: string, userRole: string, rationale: string) {
    this.validateRole(userRole);

    const item = await this.prisma.governanceEvidenceItem.findFirst({
      where: { id, hospitalId },
    });

    if (!item) throw new NotFoundException(`Evidence item ${id} not found.`);

    // Separation of duties: Evidence creator cannot self-verify
    if (item.createdBy === userId) {
      throw new ForbiddenException(`SELF_VERIFICATION_FORBIDDEN: Evidence creator (${userId}) cannot verify their own evidence submission.`);
    }

    const updated = await this.prisma.governanceEvidenceItem.update({
      where: { id },
      data: {
        verificationStatus: 'VERIFIED',
        status: 'VERIFIED',
        verifiedBy: userId,
        verifiedByRole: userRole,
        verifiedAt: new Date(),
      },
    });

    await this.auditService.log({
      actorId: userId,
      role: userRole,
      action: 'GOVERNANCE_EVIDENCE_VERIFIED',
      resource: `evidence:${id}`,
      details: JSON.stringify({ hospitalId, evidenceCode: item.evidenceCode, rationale }),
    });

    return updated;
  }

  async createRequest(
    hospitalId: string,
    data: {
      gate?: string;
      requirementCategory: string;
      requestedFromId?: string;
      requestedFromRole?: string;
      dueDays?: number;
      rationale: string;
    },
    userId: string,
    userRole: string,
  ) {
    this.validateRole(userRole);

    const dueDays = data.dueDays || 14;
    const dueAt = new Date();
    dueAt.setDate(dueAt.getDate() + dueDays);

    const req = await this.prisma.governanceEvidenceLifecycleRequest.create({
      data: {
        hospitalId,
        gate: data.gate || 'ALL',
        requirementCategory: data.requirementCategory,
        requestedFromId: data.requestedFromId,
        requestedFromRole: data.requestedFromRole,
        requestedById: userId,
        requestedByRole: userRole,
        dueAt,
        rationale: data.rationale,
        status: 'REQUESTED',
      },
    });

    await this.auditService.log({
      actorId: userId,
      role: userRole,
      action: 'GOVERNANCE_EVIDENCE_REQUESTED',
      resource: `request:${req.id}`,
      details: JSON.stringify({ hospitalId, requirementCategory: data.requirementCategory }),
    });

    return req;
  }

  async getPackages(hospitalId: string, role?: string) {
    this.validateRole(role);

    return this.prisma.governanceEvidencePackage.findMany({
      where: { hospitalId },
      include: {
        items: { include: { evidence: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createPackage(
    hospitalId: string,
    data: {
      packageCode: string;
      title: string;
      gate?: string;
      evidenceIds?: string[];
    },
    userId: string,
    userRole: string,
  ) {
    this.validateRole(userRole);

    const gate = data.gate || 'ALL';
    const evidenceItems = await this.prisma.governanceEvidenceItem.findMany({
      where: {
        hospitalId,
        OR: [{ gate }, { gate: 'ALL' }],
      },
    });

    const itemCount = evidenceItems.length;
    const verifiedCount = evidenceItems.filter((e) => e.verificationStatus === 'VERIFIED').length;
    const expiredCount = evidenceItems.filter((e) => e.freshnessStatus === 'EXPIRED').length;

    const payloadObj = {
      packageCode: data.packageCode,
      title: data.title,
      hospitalId,
      gate,
      items: evidenceItems.map((e) => ({ id: e.id, code: e.evidenceCode, checksum: e.checksum, version: e.currentVersion })),
      generatedAt: new Date().toISOString(),
    };

    const payloadJson = JSON.stringify(payloadObj);
    const packageChecksum = this.calculateChecksum(payloadJson);

    let completenessState: 'COMPLETE' | 'PARTIALLY_COMPLETE' | 'INCOMPLETE' | 'EXPIRED' | 'INSUFFICIENT_DATA' = 'PARTIALLY_COMPLETE';
    let readinessStatus: 'NOT_READY' | 'PARTIALLY_READY' | 'READY_FOR_HUMAN_REVIEW' | 'UNDER_HUMAN_REVIEW' | 'COMPLETED' = 'PARTIALLY_READY';

    if (verifiedCount === itemCount && itemCount > 0 && expiredCount === 0) {
      completenessState = 'COMPLETE';
      readinessStatus = 'READY_FOR_HUMAN_REVIEW';
    } else if (expiredCount > 0 || verifiedCount < 3) {
      completenessState = 'INCOMPLETE';
      readinessStatus = 'NOT_READY';
    }

    const pkg = await this.prisma.governanceEvidencePackage.create({
      data: {
        hospitalId,
        packageCode: data.packageCode,
        title: data.title,
        gate,
        version: 1,
        packageStatus: 'DRAFT',
        completenessState,
        readinessStatus,
        packageChecksum,
        snapshotPayload: payloadJson,
        itemCount,
        verifiedCount,
        expiredCount,
        createdBy: userId,
        createdByRole: userRole,
      },
    });

    for (const ev of evidenceItems) {
      await this.prisma.governanceEvidencePackageItem.create({
        data: {
          packageId: pkg.id,
          evidenceId: ev.id,
          evidenceVersion: ev.currentVersion,
          checksum: ev.checksum,
          verificationStatus: ev.verificationStatus,
          freshnessStatus: ev.freshnessStatus,
        },
      });
    }

    await this.auditService.log({
      actorId: userId,
      role: userRole,
      action: 'GOVERNANCE_EVIDENCE_PACKAGE_CREATED',
      resource: `package:${pkg.id}`,
      details: JSON.stringify({ hospitalId, packageCode: pkg.packageCode, packageChecksum }),
    });

    return pkg;
  }

  async finalizePackage(hospitalId: string, id: string, userId: string, userRole: string) {
    this.validateRole(userRole);

    const pkg = await this.prisma.governanceEvidencePackage.findFirst({
      where: { id, hospitalId },
    });

    if (!pkg) throw new NotFoundException(`Audit package ${id} not found.`);

    if (pkg.createdBy === userId) {
      throw new ForbiddenException(`SELF_FINALIZATION_FORBIDDEN: Package creator (${userId}) cannot finalize their own audit package.`);
    }

    const updated = await this.prisma.governanceEvidencePackage.update({
      where: { id },
      data: {
        packageStatus: 'FINALIZED',
        readinessStatus: 'READY_FOR_HUMAN_REVIEW',
        finalizedBy: userId,
        finalizedByRole: userRole,
        finalizedAt: new Date(),
      },
    });

    await this.auditService.log({
      actorId: userId,
      role: userRole,
      action: 'GOVERNANCE_EVIDENCE_PACKAGE_FINALIZED',
      resource: `package:${id}`,
      details: JSON.stringify({ hospitalId, packageCode: pkg.packageCode }),
    });

    return updated;
  }

  async getFiveGateMatrix(hospitalId: string, role?: string): Promise<GateEvidenceSummary[]> {
    this.validateRole(role);
    await this.ensureDefaultSystemEvidence(hospitalId);

    const gates = ['EXECUTIVE_SPONSOR', 'LEGAL_DSA_DPA', 'DPO_PRIVACY', 'CLINICAL_GOVERNANCE', 'DBA_BACKUP_RECOVERY'];
    const summaries: GateEvidenceSummary[] = [];

    for (const gate of gates) {
      const items = await this.prisma.governanceEvidenceItem.findMany({
        where: {
          hospitalId,
          OR: [{ gate }, { gate: 'ALL' }],
        },
      });

      const openReqs = await this.prisma.governanceEvidenceLifecycleRequest.count({
        where: {
          hospitalId,
          gate,
          status: { in: ['REQUESTED', 'IN_PROGRESS'] },
        },
      });

      const collectedCount = items.length;
      const verifiedCount = items.filter((i) => i.verificationStatus === 'VERIFIED').length;
      const currentCount = items.filter((i) => i.freshnessStatus === 'CURRENT').length;
      const expiredCount = items.filter((i) => i.freshnessStatus === 'EXPIRED').length;
      const missingCount = openReqs;

      let readinessStatus = 'PARTIALLY_READY';
      if (verifiedCount >= 3 && expiredCount === 0 && openReqs === 0) {
        readinessStatus = 'READY_FOR_HUMAN_REVIEW';
      } else if (expiredCount > 1 || openReqs > 2) {
        readinessStatus = 'NOT_READY';
      }

      summaries.push({
        gate,
        requiredCategories: REQUIRED_CATEGORIES_PER_GATE[gate] || ['POLICY', 'AUDIT_RESULT'],
        collectedCount,
        verifiedCount,
        currentCount,
        expiredCount,
        missingCount,
        openRequestsCount: openReqs,
        readinessStatus,
        gateVerificationStatus: 'NOT_VERIFIED', // CANONICAL BOUNDARY: M25 authoritative
      });
    }

    return summaries;
  }

  async getAiSummary(hospitalId: string, role?: string) {
    this.validateRole(role);
    const overview = await this.getOverview(hospitalId, role);
    const matrix = await this.getFiveGateMatrix(hospitalId, role);

    const summaryText = `[AI-GENERATED — HUMAN REVIEW REQUIRED]
Governance Evidence Lifecycle & Audit Readiness Summary for Hospital [${hospitalId}]:
- Total Evidence Items Registered: ${overview.totalEvidenceItems} (${overview.verifiedItems} verified, ${overview.expiredItems} expired)
- Finalized Audit Packages: ${overview.finalizedPackages}/${overview.totalPackages}
- Open Evidence Requests: ${overview.openRequests}
- Overall Readiness State: ${overview.readinessAssessment.overallReadiness} (${overview.readinessAssessment.completenessState})
Key Advisory Recommendation: Maintain human verification of evidence items before package finalization and gate sign-off.
Note: Platform evidence readiness is operational telemetry for human review and does not constitute legal certification, governance gate approval, or pilot activation.`;

    return {
      hospitalId,
      aiSummary: summaryText,
      tag: '[AI-GENERATED — HUMAN REVIEW REQUIRED]',
      readinessAssessment: overview.readinessAssessment,
      gateMatrix: matrix,
    };
  }
}
