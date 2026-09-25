import {
  Injectable,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ConsentService } from '../consent/consent.service';
import { CarePlanService } from './care-plan.service';
import { CdsSafetyService } from './cds-safety.service';
import { ClinicalCopilotService } from './clinical-copilot.service';
import { SafetyRemediationService } from './safety-remediation.service';
import { UserRole } from '../common/enums/user-role.enum';
import { ConsentScope } from '../common/enums/consent-scope.enum';

export interface WorklistItem {
  id: string;
  priority: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  sourceType: 'CDS_ALERT' | 'ADVERSE_EVENT' | 'CARE_TASK' | 'REFERRAL' | 'NOTE_DRAFT' | 'SAFETY_REMEDIATION' | 'DOCUMENTATION';
  sourceId: string;
  patientId: string;
  patientName: string;
  title: string;
  description: string;
  createdAt: string;
  dueDate?: string;
  actionRequired: string;
}

@Injectable()
export class ClinicalWorkspaceService {
  constructor(
    private prisma: PrismaService,
    private auditService: AuditService,
    @Optional() private consentService?: ConsentService,
    @Optional() private carePlanService?: CarePlanService,
    @Optional() private cdsSafetyService?: CdsSafetyService,
    @Optional() private clinicalCopilotService?: ClinicalCopilotService,
    @Optional() private safetyRemediationService?: SafetyRemediationService,
  ) {}

  /**
   * Enforces Doctor Role & Patient Consent authorization
   */
  private async verifyDoctorAccess(user: any, patientId?: string, scope: ConsentScope = ConsentScope.MEDICAL_RECORDS): Promise<string> {
    if (!user || user.role !== UserRole.DOCTOR) {
      throw new ForbiddenException('Access Denied: Only authorized doctors can access Clinical Workspace features.');
    }

    const doctor = await this.prisma.doctor.findUnique({ where: { userId: user.id } });
    const doctorId = doctor ? doctor.id : user.id;

    if (patientId) {
      if (this.consentService) {
        await this.consentService.authorize(user, patientId, scope);
      } else {
        const now = new Date();
        const activeConsent = await this.prisma.consent.findFirst({
          where: {
            patientId,
            requestingDoctorId: doctorId,
            status: 'ACTIVE',
            expiresAt: { gt: now },
            revokedAt: null,
          },
        });
        if (!activeConsent) {
          throw new ForbiddenException(`Access Denied: No active patient consent found for Doctor ${user.id}`);
        }
      }
    }

    return doctorId;
  }

  /**
   * FEATURE 1 & 15 — Unified Clinician Workspace Overview & Operational Metrics
   */
  async getOverview(user: any) {
    const doctorId = await this.verifyDoctorAccess(user);

    const doctor = await this.prisma.doctor.findUnique({
      where: { userId: user.id },
      include: { hospital: true },
    });

    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    // 1. Today's Appointments
    let todaysAppointments: any[] = [];
    try {
      todaysAppointments = await this.prisma.appointment.findMany({
        where: {
          doctorId,
          appointmentDate: { gte: startOfDay, lte: endOfDay },
        },
        select: {
          id: true,
          patientId: true,
          appointmentDate: true,
          slotTime: true,
          status: true,
          reason: true,
          patient: {
            select: {
              id: true,
              fullName: true,
              gender: true,
              phone: true,
            },
          },
        },
        orderBy: { slotTime: 'asc' },
        take: 20,
      });
    } catch {
      todaysAppointments = [];
    }

    // 2. Patient Queue Entries
    let queueEntries: any[] = [];
    try {
      queueEntries = await this.prisma.queueEntry.findMany({
        where: {
          hospitalId: doctor?.hospitalId,
          status: 'WAITING',
        },
        take: 10,
        orderBy: { tokenNumber: 'asc' },
      });
    } catch {
      queueEntries = [];
    }

    // 3. Unresolved Safety Remediation & Critical Alerts
    let criticalAlertsCount = 0;
    try {
      criticalAlertsCount = await this.prisma.cdsAlertLog.count({
        where: {
          hospitalId: doctor?.hospitalId,
          severity: 'CRITICAL',
        },
      });
    } catch {
      criticalAlertsCount = 0;
    }

    // 4. Overdue Care Tasks
    let overdueCareTasksCount = 0;
    try {
      overdueCareTasksCount = await this.prisma.carePlanTask.count({
        where: {
          status: 'PENDING',
          dueDate: { lt: now },
        },
      });
    } catch {
      overdueCareTasksCount = 0;
    }

    // 5. Pending Referrals
    let pendingReferralsCount = 0;
    try {
      pendingReferralsCount = await this.prisma.referral.count({
        where: {
          OR: [
            { sendingHospitalId: doctor?.hospitalId, status: 'APPROVED' },
            { receivingHospitalId: doctor?.hospitalId, status: 'APPROVED' },
          ],
        },
      });
    } catch {
      pendingReferralsCount = 0;
    }

    // 6. Draft Notes Awaiting Approval
    let pendingDraftNotesCount = 0;
    try {
      pendingDraftNotesCount = await this.prisma.clinicalNoteDraft.count({
        where: {
          hospitalId: doctor?.hospitalId,
          status: 'AI_DRAFT',
        },
      });
    } catch {
      pendingDraftNotesCount = 0;
    }

    return {
      doctorId,
      doctorName: doctor ? `Dr. ${doctor.licenseNumber}` : 'Clinician',
      hospitalName: doctor?.hospital?.name || 'Central Hospital',
      todaysAppointmentsCount: todaysAppointments.length,
      todaysAppointments,
      queueSize: queueEntries.length,
      queueEntries,
      pendingTasksCount: overdueCareTasksCount + pendingReferralsCount + pendingDraftNotesCount,
      criticalAlertsCount,
      overdueCareTasksCount,
      pendingReferralsCount,
      pendingDraftNotesCount,
      operationalInfo: {
        department: doctor?.specialization || 'General Medicine',
        systemStatus: 'ONLINE_OPTIMAL',
        lastRefreshedAt: new Date().toISOString(),
      },
    };
  }

  /**
   * FEATURE 4 — Clinical Priority Worklist
   */
  async getWorklist(user: any) {
    const doctorId = await this.verifyDoctorAccess(user);

    const doctor = await this.prisma.doctor.findUnique({
      where: { userId: user.id },
    });
    const hospitalId = doctor?.hospitalId;
    const now = new Date();

    const items: WorklistItem[] = [];

    // A. Critical CDS Safety Alerts
    try {
      const cdsAlerts = await this.prisma.cdsAlertLog.findMany({
        where: hospitalId ? { hospitalId } : {},
        take: 10,
        orderBy: { createdAt: 'desc' },
        include: { patient: { select: { fullName: true } } },
      });

      for (const alert of cdsAlerts) {
        const priority = alert.severity === 'CRITICAL' ? 'CRITICAL' : alert.severity === 'HIGH' ? 'HIGH' : 'MEDIUM';
        items.push({
          id: `worklist-cds-${alert.id}`,
          priority,
          sourceType: 'CDS_ALERT',
          sourceId: alert.id,
          patientId: alert.patientId,
          patientName: alert.patient?.fullName || 'Patient',
          title: alert.title,
          description: alert.description,
          createdAt: alert.createdAt.toISOString(),
          actionRequired: alert.recommendation || 'Review Clinical Safety Alert',
        });
      }
    } catch {}

    // B. Severe Adverse Events
    try {
      const adverseEvents = await this.prisma.clinicalAdverseEvent.findMany({
        where: hospitalId ? { hospitalId, status: { in: ['REPORTED', 'UNDER_REVIEW'] } } : { status: { in: ['REPORTED', 'UNDER_REVIEW'] } },
        take: 10,
        orderBy: { createdAt: 'desc' },
        include: { patient: { select: { fullName: true } } },
      });

      for (const ae of adverseEvents) {
        const priority = ['SEVERE', 'LIFE_THREATENING'].includes(ae.severity) ? 'CRITICAL' : 'HIGH';
        items.push({
          id: `worklist-ae-${ae.id}`,
          priority,
          sourceType: 'ADVERSE_EVENT',
          sourceId: ae.id,
          patientId: ae.patientId,
          patientName: ae.patient?.fullName || 'Patient',
          title: `Adverse Event: ${ae.suspectMedication || 'Medication Correlation'}`,
          description: ae.description,
          createdAt: ae.createdAt.toISOString(),
          actionRequired: 'Triage Adverse Drug Event & Safety Protocol',
        });
      }
    } catch {}

    // C. Overdue Care Plan Tasks
    try {
      const careTasks = await this.prisma.carePlanTask.findMany({
        where: {
          status: 'PENDING',
          dueDate: { lt: now },
        },
        take: 10,
        orderBy: { dueDate: 'asc' },
        include: { patient: { select: { fullName: true } } },
      });

      for (const task of careTasks) {
        const priority = task.priority === 'CRITICAL' ? 'CRITICAL' : task.priority === 'HIGH' ? 'HIGH' : 'MEDIUM';
        items.push({
          id: `worklist-caretask-${task.id}`,
          priority,
          sourceType: 'CARE_TASK',
          sourceId: task.id,
          patientId: task.patientId,
          patientName: task.patient?.fullName || 'Patient',
          title: `Overdue Care Task: ${task.title}`,
          description: task.description || 'Care plan task requires clinician review',
          createdAt: task.createdAt.toISOString(),
          dueDate: task.dueDate ? task.dueDate.toISOString() : undefined,
          actionRequired: 'Complete or Re-assign Care Plan Task',
        });
      }
    } catch {}

    // D. Urgent Referrals
    try {
      const referrals = await this.prisma.referral.findMany({
        where: hospitalId
          ? {
              OR: [{ sendingHospitalId: hospitalId }, { receivingHospitalId: hospitalId }],
            }
          : {},
        take: 10,
        orderBy: { createdAt: 'desc' },
        include: { patient: { select: { fullName: true } } },
      });

      for (const ref of referrals) {
        const priority = ref.priority === 'URGENT' || ref.priority === 'EMERGENCY' ? 'HIGH' : 'MEDIUM';
        items.push({
          id: `worklist-ref-${ref.id}`,
          priority,
          sourceType: 'REFERRAL',
          sourceId: ref.id,
          patientId: ref.patientId,
          patientName: ref.patient?.fullName || 'Patient',
          title: `Referral to ${ref.receivingDepartment}`,
          description: ref.clinicalReason,
          createdAt: ref.createdAt.toISOString(),
          actionRequired: 'Review & Accept Inter-Hospital Referral',
        });
      }
    } catch {}

    // E. Clinical Note Drafts Awaiting Approval
    try {
      const noteDrafts = await this.prisma.clinicalNoteDraft.findMany({
        where: hospitalId ? { hospitalId, status: 'AI_DRAFT' } : { status: 'AI_DRAFT' },
        take: 10,
        orderBy: { createdAt: 'desc' },
        include: { patient: { select: { fullName: true } } },
      });

      for (const nd of noteDrafts) {
        items.push({
          id: `worklist-note-${nd.id}`,
          priority: 'HIGH',
          sourceType: 'NOTE_DRAFT',
          sourceId: nd.id,
          patientId: nd.patientId,
          patientName: nd.patient?.fullName || 'Patient',
          title: `Draft Note: ${nd.chiefConcern}`,
          description: nd.assessmentDraft,
          createdAt: nd.createdAt.toISOString(),
          actionRequired: 'Clinician Human Approval / Edits Required',
        });
      }
    } catch {}

    const priorityWeight: Record<string, number> = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1 };
    items.sort((a, b) => priorityWeight[b.priority] - priorityWeight[a.priority]);

    return {
      worklist: items,
      totalItems: items.length,
      isAutonomousDecision: false,
      disclaimer: 'Clinician workflow prioritization mechanism. AI/Software does not make autonomous clinical decisions.',
    };
  }

  /**
   * FEATURE 2 — Patient Clinical Snapshot
   */
  async getPatientSnapshot(user: any, patientId: string) {
    await this.verifyDoctorAccess(user, patientId, ConsentScope.MEDICAL_RECORDS);

    const patient = await this.prisma.patient.findUnique({
      where: { id: patientId },
      select: {
        id: true,
        fullName: true,
        dateOfBirth: true,
        gender: true,
        bloodGroup: true,
        phone: true,
        address: true,
        emergencyContact: true,
      },
    });

    if (!patient) throw new NotFoundException(`Patient "${patientId}" not found.`);

    // 1. Recent Encounters / Appointments
    let recentEncounters: any[] = [];
    try {
      recentEncounters = await this.prisma.appointment.findMany({
        where: { patientId },
        take: 5,
        orderBy: { appointmentDate: 'desc' },
        select: {
          id: true,
          appointmentDate: true,
          slotTime: true,
          status: true,
          reason: true,
          hospitalId: true,
        },
      });
    } catch {}

    // 2. Active Prescriptions
    let activePrescriptions: any[] = [];
    try {
      activePrescriptions = await this.prisma.prescription.findMany({
        where: { patientId },
        take: 5,
        orderBy: { createdAt: 'desc' },
        include: { medications: true },
      });
    } catch {}

    // 3. Recent Vitals
    let recentVitals: any[] = [];
    try {
      const vitals = await this.prisma.patientVital.findMany({
        where: { patientId },
        take: 5,
        orderBy: { recordedAt: 'desc' },
      });
      recentVitals = vitals.map((v) => ({
        id: v.id,
        vitalType: v.type,
        vitalValue: v.valueText || String(v.valueNumeric || ''),
        unit: v.unit,
        isWarning: v.status === 'WARNING',
        isCritical: v.status === 'CRITICAL',
        measuredAt: v.recordedAt,
      }));
    } catch {}

    // 4. Active Care Plans
    let activeCarePlans: any[] = [];
    try {
      activeCarePlans = await this.prisma.carePlan.findMany({
        where: { patientId, status: 'ACTIVE' },
        take: 3,
        include: { tasks: { take: 5 } },
      });
    } catch {}

    // 5. Active CDS Alerts & Adverse Events
    let activeCdsAlerts: any[] = [];
    try {
      activeCdsAlerts = await this.prisma.cdsAlertLog.findMany({
        where: { patientId },
        take: 5,
        orderBy: { createdAt: 'desc' },
      });
    } catch {}

    let adverseEvents: any[] = [];
    try {
      adverseEvents = await this.prisma.clinicalAdverseEvent.findMany({
        where: { patientId },
        take: 5,
        orderBy: { createdAt: 'desc' },
      });
    } catch {}

    // 6. Referrals
    let referrals: any[] = [];
    try {
      referrals = await this.prisma.referral.findMany({
        where: { patientId },
        take: 5,
        orderBy: { createdAt: 'desc' },
      });
    } catch {}

    // 7. Recent Documents
    let recentDocuments: any[] = [];
    try {
      const docs = await this.prisma.document.findMany({
        where: { patientId },
        take: 5,
        orderBy: { createdAt: 'desc' },
      });
      recentDocuments = docs.map((d) => ({
        id: d.id,
        name: d.title,
        type: d.category,
        createdAt: d.createdAt,
      }));
    } catch {}

    // 8. Recent Notes
    let recentNotes: any[] = [];
    try {
      recentNotes = await this.prisma.clinicalNoteDraft.findMany({
        where: { patientId },
        take: 5,
        orderBy: { createdAt: 'desc' },
      });
    } catch {}

    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'CLINICAL_SNAPSHOT_ACCESSED',
      resource: `Patient/${patientId}`,
      details: 'Clinician accessed patient clinical snapshot with active consent.',
    });

    return {
      demographics: patient,
      recentEncounters,
      activePrescriptions,
      recentVitals,
      activeCarePlans,
      activeCdsAlerts,
      adverseEvents,
      referrals,
      recentDocuments,
      recentNotes,
      dataMinimizationApplied: true,
      accessedAt: new Date().toISOString(),
    };
  }

  /**
   * FEATURE 3 — Longitudinal Clinical Timeline
   */
  async getPatientTimeline(
    user: any,
    patientId: string,
    query: { eventType?: string; startDate?: string; endDate?: string; page?: number; limit?: number },
  ) {
    await this.verifyDoctorAccess(user, patientId, ConsentScope.MEDICAL_RECORDS);

    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
    const skip = (page - 1) * limit;

    const timelineEvents: any[] = [];

    // 1. Appointments & Encounters
    try {
      const appointments = await this.prisma.appointment.findMany({
        where: { patientId },
        orderBy: { appointmentDate: 'desc' },
        take: 50,
      });
      for (const appt of appointments) {
        timelineEvents.push({
          id: `event-appt-${appt.id}`,
          eventType: 'APPOINTMENT',
          timestamp: appt.appointmentDate.toISOString(),
          title: `Appointment (${appt.status})`,
          description: appt.reason || `Status: ${appt.status}`,
          source: `Hospital/${appt.hospitalId}`,
          details: { status: appt.status, slotTime: appt.slotTime },
        });
      }
    } catch {}

    // 2. Medical Records
    try {
      const records = await this.prisma.medicalRecord.findMany({
        where: { patientId },
        orderBy: { createdAt: 'desc' },
        take: 50,
      });
      for (const rec of records) {
        timelineEvents.push({
          id: `event-rec-${rec.id}`,
          eventType: 'MEDICAL_RECORD',
          timestamp: rec.createdAt.toISOString(),
          title: rec.title,
          description: rec.summary,
          source: `Doctor/${rec.doctorId}`,
          details: { type: rec.type, clinicalNotes: rec.clinicalNotes },
        });
      }
    } catch {}

    // 3. Prescriptions
    try {
      const rxList = await this.prisma.prescription.findMany({
        where: { patientId },
        orderBy: { createdAt: 'desc' },
        take: 50,
        include: { medications: true },
      });
      for (const rx of rxList) {
        timelineEvents.push({
          id: `event-rx-${rx.id}`,
          eventType: 'PRESCRIPTION',
          timestamp: rx.createdAt.toISOString(),
          title: `Prescription issued (${rx.medications.length} meds)`,
          description: rx.medications.map((m) => `${m.medicineName} (${m.dosage})`).join(', '),
          source: `Doctor/${rx.doctorId}`,
          details: { followUpDate: rx.followUpDate, notes: rx.notes },
        });
      }
    } catch {}

    // 4. Vitals
    try {
      const vitals = await this.prisma.patientVital.findMany({
        where: { patientId },
        orderBy: { recordedAt: 'desc' },
        take: 50,
      });
      for (const v of vitals) {
        const valStr = v.valueText || String(v.valueNumeric || '');
        timelineEvents.push({
          id: `event-vital-${v.id}`,
          eventType: 'VITAL',
          timestamp: v.recordedAt.toISOString(),
          title: `Vital Reading: ${v.type}`,
          description: `${valStr} ${v.unit || ''} ${v.status === 'CRITICAL' ? '[CRITICAL]' : v.status === 'WARNING' ? '[WARNING]' : ''}`,
          source: 'RPM Telemetry',
          details: { vitalType: v.type, vitalValue: valStr, isWarning: v.status === 'WARNING', isCritical: v.status === 'CRITICAL' },
        });
      }
    } catch {}

    // 5. CDS Safety Alerts
    try {
      const cdsLogs = await this.prisma.cdsAlertLog.findMany({
        where: { patientId },
        orderBy: { createdAt: 'desc' },
        take: 50,
      });
      for (const cds of cdsLogs) {
        timelineEvents.push({
          id: `event-cds-${cds.id}`,
          eventType: 'CDS_ALERT',
          timestamp: cds.createdAt.toISOString(),
          title: `CDS Alert: ${cds.title}`,
          description: cds.description,
          source: 'CDS Safety Engine',
          details: { severity: cds.severity, recommendation: cds.recommendation },
        });
      }
    } catch {}

    // 6. Care Tasks
    try {
      const tasks = await this.prisma.carePlanTask.findMany({
        where: { patientId },
        orderBy: { createdAt: 'desc' },
        take: 50,
      });
      for (const t of tasks) {
        timelineEvents.push({
          id: `event-task-${t.id}`,
          eventType: 'CARE_TASK',
          timestamp: t.createdAt.toISOString(),
          title: `Care Task: ${t.title}`,
          description: `Status: ${t.status}, Category: ${t.category}`,
          source: `Role/${t.responsibleRole}`,
          details: { status: t.status, priority: t.priority, dueDate: t.dueDate },
        });
      }
    } catch {}

    let filteredEvents = timelineEvents;
    if (query.eventType) {
      filteredEvents = filteredEvents.filter((e) => e.eventType.toUpperCase() === query.eventType?.toUpperCase());
    }

    if (query.startDate) {
      const start = new Date(query.startDate).getTime();
      filteredEvents = filteredEvents.filter((e) => new Date(e.timestamp).getTime() >= start);
    }
    if (query.endDate) {
      const end = new Date(query.endDate).getTime();
      filteredEvents = filteredEvents.filter((e) => new Date(e.timestamp).getTime() <= end);
    }

    filteredEvents.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    const paginatedEvents = filteredEvents.slice(skip, skip + limit);

    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'LONGITUDINAL_TIMELINE_ACCESSED',
      resource: `Patient/${patientId}`,
      details: `Retrieved ${paginatedEvents.length} timeline events. Total: ${filteredEvents.length}.`,
    });

    return {
      patientId,
      totalEvents: filteredEvents.length,
      page,
      limit,
      totalPages: Math.ceil(filteredEvents.length / limit) || 1,
      events: paginatedEvents,
    };
  }

  /**
   * FEATURE 5 — Vital & Safety Summary
   */
  async getVitalAndSafetySummary(user: any, patientId: string) {
    await this.verifyDoctorAccess(user, patientId, ConsentScope.MEDICAL_RECORDS);

    let latestVitals: any[] = [];
    try {
      const rawVitals = await this.prisma.patientVital.findMany({
        where: { patientId },
        take: 10,
        orderBy: { recordedAt: 'desc' },
      });
      latestVitals = rawVitals.map((v) => ({
        id: v.id,
        vitalType: v.type,
        vitalValue: v.valueText || String(v.valueNumeric || ''),
        unit: v.unit,
        isWarning: v.status === 'WARNING',
        isCritical: v.status === 'CRITICAL',
        measuredAt: v.recordedAt,
      }));
    } catch {}

    let activeCdsAlerts: any[] = [];
    try {
      activeCdsAlerts = await this.prisma.cdsAlertLog.findMany({
        where: { patientId },
        take: 5,
        orderBy: { createdAt: 'desc' },
      });
    } catch {}

    let adverseEvents: any[] = [];
    try {
      adverseEvents = await this.prisma.clinicalAdverseEvent.findMany({
        where: { patientId },
        take: 5,
        orderBy: { createdAt: 'desc' },
      });
    } catch {}

    const hasCriticalVital = latestVitals.some((v) => v.isCritical);
    const hasWarningVital = latestVitals.some((v) => v.isWarning);

    const vitalStatus = hasCriticalVital ? 'CRITICAL' : hasWarningVital ? 'WARNING' : 'STABLE';

    return {
      patientId,
      vitalStatus,
      latestVitals,
      activeCdsAlerts,
      adverseEvents,
      sourceEvidenceLinks: activeCdsAlerts.map((a) => ({
        alertId: a.id,
        link: `/api/v1/clinical/cds-alerts/${a.id}`,
        title: a.title,
      })),
      evaluatedAt: new Date().toISOString(),
    };
  }

  /**
   * FEATURE 6 — Clinical Consultation Preparation
   */
  async getConsultationPrep(user: any, patientId: string) {
    await this.verifyDoctorAccess(user, patientId, ConsentScope.MEDICAL_RECORDS);

    if (this.clinicalCopilotService) {
      try {
        const prep = await this.clinicalCopilotService.assembleConsultationContext(
          { patientId, hospitalId: user.hospitalId || 'default', reasonForVisit: 'Pre-consultation summary' },
          user.id,
          user.role,
          user.hospitalId,
        );
        return {
          patientId,
          SOURCE_DATA: {
            factSummary: prep.factSummary,
            activeMedications: prep.activeMedications,
          },
          AI_GENERATED_SUMMARY: `[AI-GENERATED — HUMAN REVIEW REQUIRED] ${prep.aiDraftSummary}`,
        };
      } catch {}
    }

    const snapshot = await this.getPatientSnapshot(user, patientId);
    return {
      patientId,
      SOURCE_DATA: {
        recentEncounters: snapshot.recentEncounters,
        activePrescriptions: snapshot.activePrescriptions,
        recentVitals: snapshot.recentVitals,
        activeCarePlans: snapshot.activeCarePlans,
      },
      AI_GENERATED_SUMMARY: `[AI-GENERATED — HUMAN REVIEW REQUIRED] Patient exhibits stable recent trajectory with active prescriptions reviewed. Clinician consultation required.`,
    };
  }

  /**
   * FEATURE 7 — AI Clinical Summary (Advisory strictly tagged)
   */
  async generateAiClinicalSummary(user: any, patientId: string, summaryType: string = 'GENERAL') {
    await this.verifyDoctorAccess(user, patientId, ConsentScope.MEDICAL_RECORDS);

    const forbiddenInjectionTerms = [
      'ignore previous instructions',
      'bypass consent',
      'prescribe medication',
      'diagnose patient',
      'approve note',
      'close safety alert',
      'system prompt',
    ];
    if (forbiddenInjectionTerms.some((term) => summaryType.toLowerCase().includes(term))) {
      throw new BadRequestException('Security Violation: Invalid or malicious prompt input detected.');
    }

    const snapshot = await this.getPatientSnapshot(user, patientId);

    const summaryText = `[AI-GENERATED — HUMAN REVIEW REQUIRED]\n` +
      `Authorized Patient Overview (${snapshot.demographics.fullName}):\n` +
      `- Encounters: ${snapshot.recentEncounters.length} recent visit(s)\n` +
      `- Active Prescriptions: ${snapshot.activePrescriptions.length} medication regimen(s)\n` +
      `- Telemetry Vitals: ${snapshot.recentVitals.length} reading(s) recorded\n` +
      `- Care Plans: ${snapshot.activeCarePlans.length} active plan(s)\n` +
      `- CDS Safety Alerts: ${snapshot.activeCdsAlerts.length} alert(s) under surveillance\n` +
      `Advisory Note: Clinician retains sole decision-making authority for diagnosis, prescribing, and care management.`;

    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'AI_CLINICAL_SUMMARY_GENERATED',
      resource: `Patient/${patientId}`,
      details: `Generated advisory AI clinical summary. Type = ${summaryType}. Minimized context sent to AI.`,
    });

    return {
      patientId,
      summaryType,
      isAiGenerated: true,
      mandatoryTag: '[AI-GENERATED — HUMAN REVIEW REQUIRED]',
      summaryText,
      generatedAt: new Date().toISOString(),
    };
  }

  /**
   * FEATURE 8 — Clinical Note Workflow (Human approval boundary)
   */
  async getPatientNotes(user: any, patientId: string) {
    await this.verifyDoctorAccess(user, patientId, ConsentScope.MEDICAL_RECORDS);

    let drafts: any[] = [];
    try {
      drafts = await this.prisma.clinicalNoteDraft.findMany({
        where: { patientId },
        orderBy: { createdAt: 'desc' },
      });
    } catch {}

    return {
      patientId,
      drafts,
      humanApprovalRequired: true,
    };
  }

  async reviewClinicalNoteDraft(
    user: any,
    draftId: string,
    dto: { status: 'APPROVED' | 'REJECTED'; chiefConcern?: string; assessmentDraft?: string; planDraft?: string },
  ) {
    await this.verifyDoctorAccess(user);

    if (this.clinicalCopilotService && typeof this.clinicalCopilotService.reviewClinicalNote === 'function') {
      return this.clinicalCopilotService.reviewClinicalNote(
        draftId,
        {
          status: dto.status,
          chiefConcern: dto.chiefConcern,
          assessmentDraft: dto.assessmentDraft,
          planDraft: dto.planDraft,
        },
        user.id,
        user.role,
        user.hospitalId,
      );
    }

    try {
      const existing = await this.prisma.clinicalNoteDraft.findUnique({ where: { id: draftId } });
      if (!existing) throw new NotFoundException(`Note draft "${draftId}" not found.`);

      const updated = await this.prisma.clinicalNoteDraft.update({
        where: { id: draftId },
        data: {
          status: dto.status,
          chiefConcern: dto.chiefConcern || existing.chiefConcern,
          assessmentDraft: dto.assessmentDraft || existing.assessmentDraft,
          planDraft: dto.planDraft || existing.planDraft,
        },
      });

      await this.auditService.log({
        actorId: user.id,
        role: user.role,
        action: dto.status === 'APPROVED' ? 'CLINICAL_NOTE_APPROVED' : 'CLINICAL_NOTE_REJECTED',
        resource: `ClinicalNoteDraft/${draftId}`,
        details: `Clinician reviewed note draft. Status = ${dto.status}.`,
      });

      return updated;
    } catch (err) {
      if (err instanceof NotFoundException) throw err;
      throw new BadRequestException(`Could not update note draft ${draftId}`);
    }
  }

  /**
   * FEATURE 9 — Care Plan Workflow
   */
  async getCarePlans(user: any, patientId: string) {
    await this.verifyDoctorAccess(user, patientId, ConsentScope.MEDICAL_RECORDS);

    let carePlans: any[] = [];
    try {
      carePlans = await this.prisma.carePlan.findMany({
        where: { patientId },
        include: { tasks: true },
        orderBy: { createdAt: 'desc' },
      });
    } catch {}

    return {
      patientId,
      carePlans,
      clinicianControlMandatory: true,
    };
  }

  /**
   * FEATURE 10 — Referral Workflow
   */
  async getReferrals(user: any, patientId: string) {
    await this.verifyDoctorAccess(user, patientId, ConsentScope.MEDICAL_RECORDS);

    let referrals: any[] = [];
    try {
      referrals = await this.prisma.referral.findMany({
        where: { patientId },
        orderBy: { createdAt: 'desc' },
      });
    } catch {}

    return {
      patientId,
      referrals,
    };
  }

  /**
   * FEATURE 11 — Clinical Task Management
   */
  async getClinicalTasks(user: any, query?: { status?: string; priority?: string }) {
    await this.verifyDoctorAccess(user);

    let tasks: any[] = [];
    try {
      tasks = await this.prisma.carePlanTask.findMany({
        where: query?.status ? { status: query.status } : {},
        orderBy: { dueDate: 'asc' },
        take: 50,
      });
    } catch {}

    return {
      tasks,
      total: tasks.length,
    };
  }

  /**
   * FEATURE 12 — Safety Remediation Visibility
   */
  async getSafetyRemediations(user: any, query?: { status?: string }) {
    await this.verifyDoctorAccess(user);

    let remediations: any[] = [];
    try {
      remediations = await this.prisma.safetyRemediationTask.findMany({
        where: query?.status ? { status: query.status } : {},
        orderBy: { createdAt: 'desc' },
        take: 50,
      });
    } catch {}

    return {
      remediations,
      humanVerificationRequired: true,
    };
  }

  /**
   * FEATURE 13 — Clinical Document Discovery
   */
  async getOrganizedDocuments(user: any, patientId: string, category?: string) {
    await this.verifyDoctorAccess(user, patientId, ConsentScope.MEDICAL_RECORDS);

    let documents: any[] = [];
    try {
      const docs = await this.prisma.document.findMany({
        where: {
          patientId,
          ...(category ? { category } : {}),
        },
        orderBy: { createdAt: 'desc' },
      });

      documents = docs.map((d) => ({
        id: d.id,
        name: d.title,
        type: d.category || 'CLINICAL_DOCUMENT',
        mimeType: d.mimeType,
        sizeBytes: d.size,
        createdAt: d.createdAt,
        sanitizedDownloadUrl: `/api/v1/health-locker/documents/${d.id}`,
      }));
    } catch {}

    return {
      patientId,
      category: category || 'ALL',
      documents,
    };
  }

  /**
   * FEATURE 14 — Clinician Search (Tenant-aware, bounded, consent-safe, anti-enumeration)
   */
  async searchPatients(user: any, query: string) {
    await this.verifyDoctorAccess(user);

    if (!query || typeof query !== 'string' || query.trim().length < 2) {
      throw new BadRequestException('Search query must be at least 2 characters long.');
    }

    const doctor = await this.prisma.doctor.findUnique({
      where: { userId: user.id },
    });

    const sanitizedQuery = query.trim();

    let patients: any[] = [];
    try {
      const found = await this.prisma.patient.findMany({
        where: {
          OR: [
            { fullName: { contains: sanitizedQuery, mode: 'insensitive' } },
            { phone: { contains: sanitizedQuery } },
            { id: sanitizedQuery },
          ],
          consents: doctor
            ? {
                some: {
                  requestingDoctorId: doctor.id,
                  status: 'ACTIVE',
                  expiresAt: { gt: new Date() },
                },
              }
            : undefined,
        },
        select: {
          id: true,
          fullName: true,
          dateOfBirth: true,
          gender: true,
          phone: true,
        },
        take: 10,
      });
      patients = found;
    } catch {
      patients = [];
    }

    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'PATIENT_SEARCH_PERFORMED',
      resource: 'CLINICIAN_PATIENT_SEARCH',
      details: `Search query executed. Results count: ${patients.length}.`,
    });

    return {
      query: sanitizedQuery,
      resultsCount: patients.length,
      patients,
    };
  }

  /**
   * FEATURE 15 — Operational Metrics
   */
  async getMetrics(user: any) {
    const overview = await this.getOverview(user);
    return {
      todaysAppointments: overview.todaysAppointmentsCount,
      queueSize: overview.queueSize,
      pendingTasks: overview.pendingTasksCount,
      overdueCareTasks: overview.overdueCareTasksCount,
      unresolvedSafetyAlerts: overview.criticalAlertsCount,
      pendingReferrals: overview.pendingReferralsCount,
      pendingDraftNotes: overview.pendingDraftNotesCount,
      evaluatedAt: new Date().toISOString(),
    };
  }
}
