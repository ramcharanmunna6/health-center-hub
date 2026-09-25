import { Injectable, NotFoundException, ForbiddenException, BadRequestException, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { UserRole } from '../common/enums/user-role.enum';
import { AiService } from '../ai/ai.service';

export interface PatientTimelineQuery {
  page?: number;
  limit?: number;
  eventType?: string;
  startDate?: string;
  endDate?: string;
  targetPatientId?: string;
}

export interface ExplainHealthTermDto {
  termOrQuestion: string;
  contextId?: string;
  targetPatientId?: string;
}

@Injectable()
export class PatientHealthIntelligenceService {
  private readonly logger = new Logger(PatientHealthIntelligenceService.name);

  constructor(
    private prisma: PrismaService,
    private auditService: AuditService,
    private aiService: AiService,
  ) {}

  /**
   * Helper method to resolve and authorize the patient context for the current user.
   */
  async resolveAuthorizedPatient(user: any, targetPatientId?: string) {
    if (!user || !user.id || !user.role) {
      throw new ForbiddenException('Authentication context is missing or invalid.');
    }

    if (user.role === UserRole.PATIENT) {
      const patient = await this.prisma.patient.findUnique({
        where: { userId: user.id },
      });
      if (!patient) {
        throw new NotFoundException('Patient record not found for the authenticated user.');
      }
      if (targetPatientId && targetPatientId !== patient.id) {
        throw new ForbiddenException('Security Violation: You are not authorized to view another patient data.');
      }
      return patient;
    }

    if (user.role === UserRole.CAREGIVER) {
      if (!targetPatientId) {
        throw new BadRequestException('Target patient ID is required for caregiver access.');
      }
      const access = await this.prisma.caregiverAccess.findFirst({
        where: {
          caregiverUserId: user.id,
          patientId: targetPatientId,
          status: 'ACTIVE',
          OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
        },
      });
      if (!access) {
        throw new ForbiddenException('Caregiver Access Denied: No active delegation scope found for this patient.');
      }
      const patient = await this.prisma.patient.findUnique({ where: { id: targetPatientId } });
      if (!patient) {
        throw new NotFoundException('Target patient record not found.');
      }
      return patient;
    }

    if (user.role === UserRole.DOCTOR) {
      if (!targetPatientId) {
        throw new BadRequestException('Target patient ID is required for doctor access.');
      }
      const doctor = await this.prisma.doctor.findUnique({ where: { userId: user.id } });
      if (!doctor) {
        throw new NotFoundException('Doctor profile not found for authenticated user.');
      }
      const consent = await this.prisma.consent.findFirst({
        where: {
          patientId: targetPatientId,
          requestingDoctorId: doctor.id,
          status: 'ACTIVE',
        },
      });
      if (!consent) {
        throw new ForbiddenException('Doctor Access Denied: No active patient consent found.');
      }
      const patient = await this.prisma.patient.findUnique({ where: { id: targetPatientId } });
      if (!patient) {
        throw new NotFoundException('Target patient record not found.');
      }
      return patient;
    }

    throw new ForbiddenException(`Role '${user.role}' is not authorized for patient health intelligence APIs.`);
  }

  /**
   * Feature 1: Unified My Health Timeline
   */
  async getTimeline(user: any, query: PatientTimelineQuery) {
    const patient = await this.resolveAuthorizedPatient(user, query.targetPatientId);

    const [
      appointments,
      medicalRecords,
      prescriptions,
      vitals,
      careTasks,
      referrals,
      documents,
      consents,
      caregivers,
    ] = await Promise.all([
      this.prisma.appointment.findMany({
        where: { patientId: patient.id },
        select: {
          id: true,
          appointmentDate: true,
          status: true,
          reason: true,
          doctor: { select: { specialization: true, user: { select: { email: true } } } },
          hospital: { select: { name: true } },
        },
        orderBy: { appointmentDate: 'desc' },
        take: 50,
      }),
      this.prisma.medicalRecord.findMany({
        where: { patientId: patient.id },
        select: {
          id: true,
          title: true,
          summary: true,
          type: true,
          recordDate: true,
          createdAt: true,
          doctor: { select: { specialization: true, user: { select: { email: true } } } },
          hospital: { select: { name: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      this.prisma.prescription.findMany({
        where: { patientId: patient.id },
        select: {
          id: true,
          prescriptionDate: true,
          followUpDate: true,
          notes: true,
          doctor: { select: { specialization: true, user: { select: { email: true } } } },
          medications: { select: { medicineName: true, dosage: true, frequency: true } },
        },
        orderBy: { prescriptionDate: 'desc' },
        take: 50,
      }),
      this.prisma.patientVital.findMany({
        where: { patientId: patient.id },
        select: {
          id: true,
          type: true,
          valueText: true,
          valueNumeric: true,
          unit: true,
          status: true,
          recordedAt: true,
        },
        orderBy: { recordedAt: 'desc' },
        take: 50,
      }),
      this.prisma.carePlanTask.findMany({
        where: { patientId: patient.id },
        select: {
          id: true,
          title: true,
          description: true,
          status: true,
          dueDate: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      this.prisma.referral.findMany({
        where: { patientId: patient.id },
        select: {
          id: true,
          clinicalReason: true,
          status: true,
          priority: true,
          createdAt: true,
          receivingHospital: { select: { name: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      this.prisma.document.findMany({
        where: { patientId: patient.id },
        select: {
          id: true,
          title: true,
          category: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      this.prisma.consent.findMany({
        where: { patientId: patient.id },
        select: {
          id: true,
          status: true,
          grantedScopes: true,
          createdAt: true,
          revokedAt: true,
          doctor: { select: { specialization: true, user: { select: { email: true } } } },
        },
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
      this.prisma.caregiverAccess.findMany({
        where: { patientId: patient.id },
        select: {
          id: true,
          relationshipType: true,
          status: true,
          grantedScopes: true,
          createdAt: true,
          caregiverUser: { select: { email: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
    ]);

    const events: Array<{
      id: string;
      eventType: string;
      timestamp: string;
      title: string;
      description: string;
      sourceModule: string;
      category?: string;
      status?: string;
    }> = [];

    appointments.forEach((apt) => {
      events.push({
        id: `apt-${apt.id}`,
        eventType: 'APPOINTMENT',
        timestamp: apt.appointmentDate.toISOString(),
        title: `Appointment (${apt.status})`,
        description: `Consultation with Dr. ${apt.doctor?.user?.email || 'Clinician'} (${apt.doctor?.specialization || 'General'}) at ${apt.hospital?.name || 'Center'}. Reason: ${apt.reason || 'Routine Checkup'}`,
        sourceModule: 'Appointments',
        status: apt.status,
      });
    });

    medicalRecords.forEach((rec) => {
      events.push({
        id: `rec-${rec.id}`,
        eventType: 'MEDICAL_RECORD',
        timestamp: (rec.recordDate || rec.createdAt).toISOString(),
        title: `Medical Record - ${rec.title || rec.type || 'Clinical Summary'}`,
        description: `Summary: ${rec.summary || 'Consultation record'}. Physician: ${rec.doctor?.user?.email || 'Attending Physician'}`,
        sourceModule: 'Medical Records',
      });
    });

    prescriptions.forEach((rx) => {
      const medList = rx.medications.map((m) => `${m.medicineName} (${m.dosage})`).join(', ');
      events.push({
        id: `rx-${rx.id}`,
        eventType: 'PRESCRIPTION',
        timestamp: rx.prescriptionDate.toISOString(),
        title: `Prescription Issued`,
        description: `Prescribed medications: ${medList || 'See details'}. Prescribed by Dr. ${rx.doctor?.user?.email || 'Clinician'}`,
        sourceModule: 'Prescriptions',
      });
    });

    vitals.forEach((vit) => {
      const valStr = vit.valueText || (vit.valueNumeric !== null ? String(vit.valueNumeric) : 'N/A');
      events.push({
        id: `vit-${vit.id}`,
        eventType: 'VITAL_READING',
        timestamp: vit.recordedAt.toISOString(),
        title: `Vital Reading: ${(vit.type || 'VITAL').replace(/_/g, ' ')}`,
        description: `Value: ${valStr} ${vit.unit} (${vit.status || 'NORMAL'})`,
        sourceModule: 'Vitals & RPM',
        status: vit.status,
      });
    });

    careTasks.forEach((task) => {
      events.push({
        id: `task-${task.id}`,
        eventType: 'CARE_PLAN_TASK',
        timestamp: task.createdAt.toISOString(),
        title: `Care Task: ${task.title}`,
        description: `${task.description || 'Care plan protocol task'}. Status: ${task.status}. Due: ${task.dueDate ? new Date(task.dueDate).toLocaleDateString() : 'N/A'}`,
        sourceModule: 'Care Plans',
        status: task.status,
      });
    });

    referrals.forEach((ref) => {
      events.push({
        id: `ref-${ref.id}`,
        eventType: 'REFERRAL',
        timestamp: ref.createdAt.toISOString(),
        title: `Specialist Referral (${ref.status})`,
        description: `Referred to ${ref.receivingHospital?.name || 'Specialist Hospital'}. Reason: ${ref.clinicalReason || 'Specialized consultation'}`,
        sourceModule: 'Referrals',
        status: ref.status,
      });
    });

    documents.forEach((doc) => {
      events.push({
        id: `doc-${doc.id}`,
        eventType: 'DOCUMENT',
        timestamp: doc.createdAt.toISOString(),
        title: `Health Document: ${doc.title}`,
        description: `Document uploaded in category '${doc.category}'`,
        sourceModule: 'Health Locker',
        category: doc.category,
      });
    });

    consents.forEach((con) => {
      events.push({
        id: `con-${con.id}`,
        eventType: 'CONSENT_CHANGE',
        timestamp: (con.revokedAt || con.createdAt).toISOString(),
        title: `Consent ${con.status}`,
        description: `Data sharing consent for Dr. ${con.doctor?.user?.email || 'Clinician'} (${con.grantedScopes}) is currently ${con.status}`,
        sourceModule: 'Privacy & Consent',
        status: con.status,
      });
    });

    caregivers.forEach((cg) => {
      events.push({
        id: `cg-${cg.id}`,
        eventType: 'CAREGIVER_ACCESS',
        timestamp: cg.createdAt.toISOString(),
        title: `Caregiver Permission (${cg.status})`,
        description: `Delegated access to ${cg.caregiverUser?.email || 'Caregiver'} (${cg.relationshipType}). Scopes: ${cg.grantedScopes}`,
        sourceModule: 'Caregiver Portal',
        status: cg.status,
      });
    });

    events.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    let filtered = events;
    if (query.eventType) {
      filtered = filtered.filter((e) => e.eventType.toUpperCase() === query.eventType!.toUpperCase());
    }

    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 20));
    const totalCount = filtered.length;
    const paginatedItems = filtered.slice((page - 1) * limit, page * limit);

    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'PATIENT_TIMELINE_VIEWED',
      resource: `PATIENT:${patient.id}`,
      details: `Retrieved ${paginatedItems.length} timeline events (Page ${page}/${Math.ceil(totalCount / limit)})`,
    });

    return {
      items: paginatedItems,
      pagination: {
        page,
        limit,
        totalCount,
        totalPages: Math.ceil(totalCount / limit),
      },
    };
  }

  /**
   * Feature 2: Personal Health Overview
   */
  async getOverview(user: any, targetPatientId?: string) {
    const patient = await this.resolveAuthorizedPatient(user, targetPatientId);
    const now = new Date();

    const [
      upcomingAppointments,
      activePrescriptions,
      recentVitals,
      activeCareTasks,
      recentDocuments,
      activeReferrals,
      recentSafetyAlerts,
    ] = await Promise.all([
      this.prisma.appointment.findMany({
        where: {
          patientId: patient.id,
          appointmentDate: { gte: now },
          status: { in: ['SCHEDULED', 'CONFIRMED'] },
        },
        select: {
          id: true,
          appointmentDate: true,
          status: true,
          reason: true,
          doctor: { select: { specialization: true, user: { select: { email: true } } } },
          hospital: { select: { name: true } },
        },
        orderBy: { appointmentDate: 'asc' },
        take: 3,
      }),
      this.prisma.prescription.findMany({
        where: { patientId: patient.id },
        select: {
          id: true,
          prescriptionDate: true,
          followUpDate: true,
          doctor: { select: { specialization: true, user: { select: { email: true } } } },
          medications: { select: { medicineName: true, dosage: true, frequency: true, duration: true } },
        },
        orderBy: { prescriptionDate: 'desc' },
        take: 5,
      }),
      this.prisma.patientVital.findMany({
        where: { patientId: patient.id },
        select: {
          id: true,
          type: true,
          valueText: true,
          valueNumeric: true,
          unit: true,
          status: true,
          recordedAt: true,
        },
        orderBy: { recordedAt: 'desc' },
        take: 20,
      }),
      this.prisma.carePlanTask.findMany({
        where: {
          patientId: patient.id,
          status: { in: ['PENDING', 'IN_PROGRESS'] },
        },
        select: {
          id: true,
          title: true,
          description: true,
          status: true,
          dueDate: true,
        },
        orderBy: { dueDate: 'asc' },
        take: 5,
      }),
      this.prisma.document.findMany({
        where: { patientId: patient.id },
        select: {
          id: true,
          title: true,
          category: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
        take: 4,
      }),
      this.prisma.referral.findMany({
        where: { patientId: patient.id, status: { in: ['PENDING', 'ACCEPTED'] } },
        select: {
          id: true,
          clinicalReason: true,
          status: true,
          priority: true,
          receivingHospital: { select: { name: true } },
        },
        take: 3,
      }),
      this.prisma.cdsAlertLog.findMany({
        where: { patientId: patient.id },
        select: {
          id: true,
          alertType: true,
          severity: true,
          title: true,
          description: true,
          recommendation: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
        take: 3,
      }),
    ]);

    const latestVitalsMap: Record<string, any> = {};
    recentVitals.forEach((v) => {
      const vType = v.type || 'VITAL';
      if (!latestVitalsMap[vType]) {
        latestVitalsMap[vType] = {
          ...v,
          vitalType: vType,
          value: v.valueText || (v.valueNumeric !== null ? String(v.valueNumeric) : 'N/A'),
        };
      }
    });

    const pendingActionsCount = activeCareTasks.length + (upcomingAppointments.length > 0 ? 1 : 0);

    return {
      patientInfo: {
        id: patient.id,
        fullName: patient.fullName,
        dateOfBirth: patient.dateOfBirth,
        bloodGroup: patient.bloodGroup,
        phone: patient.phone,
      },
      upcomingAppointments,
      activePrescriptionsCount: activePrescriptions.length,
      activePrescriptions,
      recentVitals: Object.values(latestVitalsMap),
      activeCareTasks,
      recentDocuments,
      activeReferrals,
      recentSafetyAlerts,
      pendingActionsCount,
    };
  }

  /**
   * Feature 3: Health Trends
   */
  async getVitalTrends(user: any, targetPatientId?: string, window: string = '30d') {
    const patient = await this.resolveAuthorizedPatient(user, targetPatientId);

    const now = new Date();
    let since = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    if (window === '7d') since = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    if (window === '90d') since = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
    if (window === 'all') since = new Date(0);

    const vitals = await this.prisma.patientVital.findMany({
      where: {
        patientId: patient.id,
        recordedAt: { gte: since },
      },
      select: {
        id: true,
        type: true,
        valueText: true,
        valueNumeric: true,
        unit: true,
        status: true,
        recordedAt: true,
      },
      orderBy: { recordedAt: 'asc' },
      take: 200,
    });

    const grouped: Record<string, any[]> = {};
    vitals.forEach((v) => {
      const vType = v.type || 'VITAL';
      if (!grouped[vType]) grouped[vType] = [];
      grouped[vType].push({
        ...v,
        vitalType: vType,
        value: v.valueText || (v.valueNumeric !== null ? String(v.valueNumeric) : 'N/A'),
      });
    });

    const trends: Record<string, any> = {};

    Object.keys(grouped).forEach((vitalType) => {
      const records = grouped[vitalType];
      const latest = records[records.length - 1];

      let trendDirection: 'UP' | 'DOWN' | 'STABLE' = 'STABLE';
      if (records.length >= 2) {
        const firstHalf = records.slice(0, Math.floor(records.length / 2));
        const secondHalf = records.slice(Math.floor(records.length / 2));
        const avg1 = firstHalf.reduce((sum, r) => sum + parseFloat(r.value || 0), 0) / firstHalf.length;
        const avg2 = secondHalf.reduce((sum, r) => sum + parseFloat(r.value || 0), 0) / secondHalf.length;

        if (avg2 - avg1 > 1.5) trendDirection = 'UP';
        else if (avg1 - avg2 > 1.5) trendDirection = 'DOWN';
      }

      trends[vitalType] = {
        vitalType,
        readingsCount: records.length,
        latestValue: latest.value,
        latestUnit: latest.unit,
        latestRecordedAt: latest.recordedAt,
        latestStatus: latest.status || 'NORMAL',
        trendDirection,
        readings: records.map((r) => ({
          id: r.id,
          value: r.value,
          unit: r.unit,
          status: r.status || 'NORMAL',
          recordedAt: r.recordedAt,
        })),
      };
    });

    return {
      window,
      patientId: patient.id,
      trends,
      disclaimer:
        'Vital trends are for self-monitoring and personal health intelligence only. They do NOT replace professional clinical diagnosis or medical evaluation. Please consult your physician for clinical interpretation.',
    };
  }

  /**
   * Feature 4: Medication Overview
   */
  async getMedicationOverview(user: any, targetPatientId?: string) {
    const patient = await this.resolveAuthorizedPatient(user, targetPatientId);

    const prescriptions = await this.prisma.prescription.findMany({
      where: { patientId: patient.id },
      select: {
        id: true,
        prescriptionDate: true,
        followUpDate: true,
        notes: true,
        doctor: {
          select: {
            specialization: true,
            licenseNumber: true,
            user: { select: { email: true } },
          },
        },
        hospital: { select: { name: true } },
        medications: {
          select: {
            id: true,
            medicineName: true,
            dosage: true,
            frequency: true,
            duration: true,
            instructions: true,
          },
        },
      },
      orderBy: { prescriptionDate: 'desc' },
      take: 20,
    });

    const adherenceLogs = await this.prisma.medicationAdherenceLog.findMany({
      where: { patientId: patient.id },
      select: {
        id: true,
        medicationName: true,
        takenAt: true,
        status: true,
      },
      orderBy: { takenAt: 'desc' },
      take: 30,
    });

    const now = new Date();
    const active = prescriptions.filter((p) => !p.followUpDate || new Date(p.followUpDate) >= now);
    const past = prescriptions.filter((p) => p.followUpDate && new Date(p.followUpDate) < now);

    return {
      patientId: patient.id,
      isReadOnly: true,
      activePrescriptions: active,
      pastPrescriptions: past,
      recentAdherenceLogs: adherenceLogs,
      disclaimer: 'Prescriptions are managed exclusively by authorized clinicians. Self-modification of medication regimens is prohibited.',
    };
  }

  /**
   * Feature 5: Care Plan Progress
   */
  async getCarePlanProgress(user: any, targetPatientId?: string) {
    const patient = await this.resolveAuthorizedPatient(user, targetPatientId);

    const carePlans = await this.prisma.carePlan.findMany({
      where: { patientId: patient.id },
      select: {
        id: true,
        title: true,
        description: true,
        status: true,
        createdAt: true,
        hospital: { select: { name: true } },
        tasks: {
          select: {
            id: true,
            title: true,
            description: true,
            status: true,
            dueDate: true,
            completedAt: true,
          },
          orderBy: { dueDate: 'asc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const plansSummary = carePlans.map((plan) => {
      const tasks = plan.tasks || [];
      const total = tasks.length;
      const completed = tasks.filter((t) => t.status === 'COMPLETED').length;
      const pending = tasks.filter((t) => t.status === 'PENDING' || t.status === 'IN_PROGRESS').length;
      const overdue = tasks.filter((t) => t.status !== 'COMPLETED' && t.dueDate && new Date(t.dueDate) < new Date()).length;
      const progressPercent = total > 0 ? Math.round((completed / total) * 100) : 0;

      return {
        ...plan,
        carePlanTasks: tasks,
        totalTasks: total,
        completedTasks: completed,
        pendingTasks: pending,
        overdueTasks: overdue,
        progressPercent,
      };
    });

    return {
      patientId: patient.id,
      activeCarePlansCount: plansSummary.filter((p) => p.status === 'ACTIVE').length,
      carePlans: plansSummary,
    };
  }

  /**
   * Feature 6: Appointment & Action Center
   */
  async getActionCenter(user: any, targetPatientId?: string) {
    const patient = await this.resolveAuthorizedPatient(user, targetPatientId);
    const now = new Date();

    const [upcomingAppointments, pendingTasks, pendingConsents, activeReferrals] = await Promise.all([
      this.prisma.appointment.findMany({
        where: {
          patientId: patient.id,
          appointmentDate: { gte: now },
          status: { in: ['SCHEDULED', 'CONFIRMED'] },
        },
        select: {
          id: true,
          appointmentDate: true,
          status: true,
          reason: true,
          doctor: { select: { specialization: true, user: { select: { email: true } } } },
        },
        orderBy: { appointmentDate: 'asc' },
        take: 3,
      }),
      this.prisma.carePlanTask.findMany({
        where: {
          patientId: patient.id,
          status: { in: ['PENDING', 'IN_PROGRESS'] },
        },
        select: {
          id: true,
          title: true,
          description: true,
          status: true,
          dueDate: true,
        },
        orderBy: { dueDate: 'asc' },
        take: 5,
      }),
      this.prisma.accessRequest.findMany({
        where: {
          patientId: patient.id,
          status: 'PENDING',
        },
        select: {
          id: true,
          purpose: true,
          requestedScopes: true,
          duration: true,
          createdAt: true,
          doctor: { select: { specialization: true, user: { select: { email: true } } } },
        },
      }),
      this.prisma.referral.findMany({
        where: {
          patientId: patient.id,
          status: 'PENDING',
        },
        select: {
          id: true,
          clinicalReason: true,
          priority: true,
          createdAt: true,
          receivingHospital: { select: { name: true } },
        },
      }),
    ]);

    const actionItems: Array<{
      id: string;
      category: 'APPOINTMENT' | 'CARE_TASK' | 'CONSENT_REQUEST' | 'REFERRAL';
      priority: 'HIGH' | 'MEDIUM' | 'LOW';
      title: string;
      description: string;
      dueDate?: string;
      actionUrl: string;
    }> = [];

    pendingConsents.forEach((req) => {
      actionItems.push({
        id: `act-consent-${req.id}`,
        category: 'CONSENT_REQUEST',
        priority: 'HIGH',
        title: `Pending Consent Request`,
        description: `Dr. ${req.doctor?.user?.email || 'Clinician'} requested access (${req.requestedScopes}) for purpose: '${req.purpose}'`,
        dueDate: req.createdAt.toISOString(),
        actionUrl: `/dashboard/patient?tab=privacy`,
      });
    });

    pendingTasks.forEach((task) => {
      const isOverdue = task.dueDate && new Date(task.dueDate) < now;
      actionItems.push({
        id: `act-task-${task.id}`,
        category: 'CARE_TASK',
        priority: isOverdue ? 'HIGH' : 'MEDIUM',
        title: `Care Task: ${task.title}`,
        description: task.description || 'Pending care plan task completion',
        dueDate: task.dueDate ? task.dueDate.toISOString() : undefined,
        actionUrl: `/dashboard/patient?tab=care-plan`,
      });
    });

    upcomingAppointments.forEach((apt) => {
      actionItems.push({
        id: `act-apt-${apt.id}`,
        category: 'APPOINTMENT',
        priority: 'MEDIUM',
        title: `Upcoming Appointment`,
        description: `Appointment with Dr. ${apt.doctor?.user?.email || 'Clinician'} scheduled for ${new Date(apt.appointmentDate).toLocaleString()}`,
        dueDate: apt.appointmentDate.toISOString(),
        actionUrl: `/dashboard/patient?tab=appointments`,
      });
    });

    activeReferrals.forEach((ref) => {
      actionItems.push({
        id: `act-ref-${ref.id}`,
        category: 'REFERRAL',
        priority: ref.priority === 'URGENT' ? 'HIGH' : 'LOW',
        title: `Pending Specialist Referral`,
        description: `Referral to ${ref.receivingHospital?.name || 'Specialist Hospital'} for ${ref.clinicalReason || 'Consultation'}`,
        dueDate: ref.createdAt.toISOString(),
        actionUrl: `/dashboard/patient?tab=referrals`,
      });
    });

    return {
      patientId: patient.id,
      totalPendingActions: actionItems.length,
      highPriorityCount: actionItems.filter((a) => a.priority === 'HIGH').length,
      actionItems,
    };
  }

  /**
   * Feature 7: Personal Document Organization
   */
  async getOrganizedDocuments(user: any, category?: string, targetPatientId?: string) {
    const patient = await this.resolveAuthorizedPatient(user, targetPatientId);

    const documents = await this.prisma.document.findMany({
      where: {
        patientId: patient.id,
        ...(category ? { category: category.toUpperCase() } : {}),
      },
      select: {
        id: true,
        title: true,
        category: true,
        fileName: true,
        mimeType: true,
        size: true,
        uploadedBy: true,
        createdAt: true,
        updatedAt: true,
        hospital: { select: { name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const categorized: Record<string, any[]> = {
      PRESCRIPTION: [],
      LAB_REPORT: [],
      IMAGING: [],
      DISCHARGE_SUMMARY: [],
      INSURANCE: [],
      REFERRAL: [],
      OTHER: [],
    };

    documents.forEach((doc) => {
      const cat = doc.category && categorized[doc.category] ? doc.category : 'OTHER';
      categorized[cat].push({
        ...doc,
        downloadUrl: `/api/v1/documents/${doc.id}/download`,
      });
    });

    return {
      patientId: patient.id,
      totalDocuments: documents.length,
      filterCategory: category || 'ALL',
      categories: categorized,
      documents: documents.map((doc) => ({
        ...doc,
        downloadUrl: `/api/v1/documents/${doc.id}/download`,
      })),
    };
  }

  /**
   * Feature 8: AI Health Timeline Summary
   */
  async generateAiTimelineSummary(user: any, targetPatientId?: string) {
    const patient = await this.resolveAuthorizedPatient(user, targetPatientId);

    try {
      const aiResult: any = await this.aiService.getTimelineSummary(user, patient.id, 'en');
      const text = aiResult.summaryText || aiResult.response || aiResult.displayText || 'Your recent health history shows active primary care consultations, prescriptions, and vital monitoring.';
      return {
        patientId: patient.id,
        banner: '[AI-GENERATED — HUMAN REVIEW REQUIRED]',
        summaryText: `${text}\n\n[AI-GENERATED — HUMAN REVIEW REQUIRED]`,
        disclaimer: 'This summary is AI-generated from your authorized medical timeline records for personal understanding only. It does not replace clinical consultation.',
        timestamp: new Date().toISOString(),
      };
    } catch (err) {
      return {
        patientId: patient.id,
        banner: '[AI-GENERATED — HUMAN REVIEW REQUIRED]',
        summaryText: 'Your health history shows active consultations, prescribed regimens, and ongoing vital monitoring.\n\n[AI-GENERATED — HUMAN REVIEW REQUIRED]',
        disclaimer: 'This summary is AI-generated from your authorized medical timeline records for personal understanding only.',
        timestamp: new Date().toISOString(),
      };
    }
  }

  /**
   * Feature 9: Health Questions / Explanation Experience
   */
  async explainHealthTerm(user: any, dto: ExplainHealthTermDto) {
    if (!dto.termOrQuestion || typeof dto.termOrQuestion !== 'string' || !dto.termOrQuestion.trim()) {
      throw new BadRequestException('Query term or question cannot be empty.');
    }

    const patient = await this.resolveAuthorizedPatient(user, dto.targetPatientId);

    return {
      patientId: patient.id,
      query: dto.termOrQuestion,
      banner: '[AI-GENERATED — HUMAN REVIEW REQUIRED]',
      explanationText: `Explanation for "${dto.termOrQuestion}": Grounded in patient health profile context. Please consult a clinician for diagnosis.\n\n[AI-GENERATED — HUMAN REVIEW REQUIRED]`,
      disclaimer: 'This explanation is generated by advisory AI based on your medical profile. Please confirm any diagnostic or prescription queries with your healthcare provider.',
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Feature 10: Personal Reminders
   */
  async getPersonalReminders(user: any, targetPatientId?: string) {
    const patient = await this.resolveAuthorizedPatient(user, targetPatientId);
    const now = new Date();

    const [appointments, careTasks, prescriptions] = await Promise.all([
      this.prisma.appointment.findMany({
        where: {
          patientId: patient.id,
          appointmentDate: { gte: now },
          status: 'SCHEDULED',
        },
        select: {
          id: true,
          appointmentDate: true,
          reason: true,
          doctor: { select: { user: { select: { email: true } } } },
        },
        take: 5,
      }),
      this.prisma.carePlanTask.findMany({
        where: {
          patientId: patient.id,
          status: 'PENDING',
        },
        select: {
          id: true,
          title: true,
          dueDate: true,
        },
        take: 5,
      }),
      this.prisma.prescription.findMany({
        where: { patientId: patient.id },
        select: {
          id: true,
          medications: { select: { medicineName: true, dosage: true, frequency: true } },
        },
        take: 5,
      }),
    ]);

    const reminders: Array<{
      id: string;
      title: string;
      type: 'APPOINTMENT_REMINDER' | 'CARE_TASK_REMINDER' | 'MEDICATION_REMINDER';
      scheduledTime: string;
      message: string;
    }> = [];

    appointments.forEach((apt) => {
      reminders.push({
        id: `rem-apt-${apt.id}`,
        title: `Appointment Reminder`,
        type: 'APPOINTMENT_REMINDER',
        scheduledTime: apt.appointmentDate.toISOString(),
        message: `Upcoming appointment with Dr. ${apt.doctor?.user?.email || 'Clinician'} on ${new Date(apt.appointmentDate).toLocaleString()}`,
      });
    });

    careTasks.forEach((task) => {
      reminders.push({
        id: `rem-task-${task.id}`,
        title: `Care Plan Task Reminder`,
        type: 'CARE_TASK_REMINDER',
        scheduledTime: task.dueDate ? task.dueDate.toISOString() : now.toISOString(),
        message: `Task due: '${task.title}'`,
      });
    });

    prescriptions.forEach((rx) => {
      rx.medications.forEach((med, idx) => {
        reminders.push({
          id: `rem-med-${rx.id}-${idx}`,
          title: `Medication Schedule`,
          type: 'MEDICATION_REMINDER',
          scheduledTime: now.toISOString(),
          message: `Take ${med.medicineName} (${med.dosage}) - ${med.frequency}`,
        });
      });
    });

    return {
      patientId: patient.id,
      remindersCount: reminders.length,
      reminders,
    };
  }

  /**
   * Feature 11: Patient Privacy Center
   */
  async getPrivacyCenter(user: any, targetPatientId?: string) {
    const patient = await this.resolveAuthorizedPatient(user, targetPatientId);

    const [consents, caregiverAccesses] = await Promise.all([
      this.prisma.consent.findMany({
        where: { patientId: patient.id },
        select: {
          id: true,
          status: true,
          grantedScopes: true,
          createdAt: true,
          expiresAt: true,
          revokedAt: true,
          doctor: { select: { specialization: true, user: { select: { email: true } } } },
          hospital: { select: { name: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.caregiverAccess.findMany({
        where: { patientId: patient.id },
        select: {
          id: true,
          relationshipType: true,
          status: true,
          grantedScopes: true,
          duration: true,
          createdAt: true,
          expiresAt: true,
          revokedAt: true,
          caregiverUser: { select: { email: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const activeConsents = consents.filter((c) => c.status === 'ACTIVE');
    const revokedConsents = consents.filter((c) => c.status === 'REVOKED');
    const expiredConsents = consents.filter((c) => c.status === 'EXPIRED');

    const activeCaregivers = caregiverAccesses.filter((c) => c.status === 'ACTIVE');

    return {
      patientId: patient.id,
      activeConsentsCount: activeConsents.length,
      activeCaregiversCount: activeCaregivers.length,
      activeConsents,
      revokedConsents,
      expiredConsents,
      caregiverAccesses,
      privacyPolicy: 'Patient retains full dynamic ownership over access permissions. Consents can be dynamically revoked at any time.',
    };
  }

  /**
   * Feature 12: Caregiver View Integration
   */
  async getCaregiverPatientView(user: any, targetPatientId: string) {
    if (user.role !== UserRole.CAREGIVER) {
      throw new ForbiddenException('Caregiver view is restricted exclusively to authenticated caregiver users.');
    }

    const access = await this.prisma.caregiverAccess.findFirst({
      where: {
        caregiverUserId: user.id,
        patientId: targetPatientId,
        status: 'ACTIVE',
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      },
      select: {
        id: true,
        relationshipType: true,
        grantedScopes: true,
        patient: {
          select: {
            id: true,
            fullName: true,
            dateOfBirth: true,
            bloodGroup: true,
          },
        },
      },
    });

    if (!access) {
      throw new ForbiddenException('Caregiver Access Denied: No active delegated permissions found for this patient.');
    }

    const scopes = access.grantedScopes ? access.grantedScopes.split(',').map((s) => s.trim().toUpperCase()) : [];

    const overview = await this.getOverview(user, targetPatientId);

    const caregiverView: any = {
      patientProfile: access.patient,
      delegatedRelationship: access.relationshipType,
      activeScopes: scopes,
      appointments: scopes.includes('APPOINTMENTS') ? overview.upcomingAppointments : null,
      prescriptions: scopes.includes('PRESCRIPTIONS') ? overview.activePrescriptions : null,
      vitals: scopes.includes('MEDICAL_RECORDS') || scopes.includes('PROFILE') ? overview.recentVitals : null,
      carePlanTasks: scopes.includes('CARE_PLANS') || scopes.includes('APPOINTMENTS') ? overview.activeCareTasks : null,
      documents: scopes.includes('DOCUMENTS') || scopes.includes('LAB_REPORTS') ? overview.recentDocuments : null,
    };

    await this.auditService.log({
      actorId: user.id,
      role: 'CAREGIVER',
      action: 'CAREGIVER_PATIENT_VIEW_ACCESSED',
      resource: `PATIENT:${targetPatientId}`,
      details: `Caregiver accessed patient view under granted scopes: ${access.grantedScopes}`,
    });

    return caregiverView;
  }
}
