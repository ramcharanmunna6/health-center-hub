import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

export const UserRole = {
  PATIENT: 'PATIENT',
  DOCTOR: 'DOCTOR',
  HOSPITAL_STAFF: 'HOSPITAL_STAFF',
  HOSPITAL_ADMIN: 'HOSPITAL_ADMIN',
  CAREGIVER: 'CAREGIVER',
} as const;

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding synthetic demo data for Health Center Hub Milestone 4...');

  // Clean existing demo data in reverse order of foreign keys
  await prisma.caregiverAccess.deleteMany();
  await prisma.referral.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.emergencyProfile.deleteMany();
  await prisma.consent.deleteMany();
  await prisma.accessRequest.deleteMany();
  await prisma.prescriptionMedication.deleteMany();
  await prisma.prescription.deleteMany();
  await prisma.document.deleteMany();
  await prisma.medicalRecord.deleteMany();
  await prisma.appointment.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.doctor.deleteMany();
  await prisma.hospitalStaff.deleteMany();
  await prisma.patient.deleteMany();
  await prisma.hospital.deleteMany();
  await prisma.user.deleteMany();

  const hashFn = bcrypt.hashSync || bcrypt.hash;
  const commonPassword = await Promise.resolve(hashFn('DemoPassword123!', 10));

  // 1. Create Demo Hospital A
  const hospitalA = await prisma.hospital.create({
    data: {
      name: 'Central City Hospital',
      code: 'CCH-001',
      address: '100 Healthcare Boulevard, Suite 500',
      phone: '+1 (555) 234-5678',
      email: 'contact@centralcityhospital.demo',
      status: 'ACTIVE',
    },
  });

  // 2. Create Demo Hospital B
  const hospitalB = await prisma.hospital.create({
    data: {
      name: 'St. Jude Memorial Hospital',
      code: 'SJH-002',
      address: '450 University Avenue, Medical Center District',
      phone: '+1 (555) 876-5432',
      email: 'contact@stjudehospital.demo',
      status: 'ACTIVE',
    },
  });
  console.log(`✅ Created Multi-Hospital Topology: ${hospitalA.name} (${hospitalA.code}) & ${hospitalB.name} (${hospitalB.code})`);

  // 3. Create Demo Patient User & Profile
  const patientUser = await prisma.user.create({
    data: {
      email: 'patient@healthcenterhub.demo',
      passwordHash: commonPassword,
      role: UserRole.PATIENT,
      patient: {
        create: {
          fullName: 'Eleanor Vance',
          dateOfBirth: new Date('1990-05-15'),
          gender: 'Female',
          bloodGroup: 'O+',
          phone: '+1 (555) 987-6543',
          address: '42 Oak Avenue, Cityville',
          emergencyContact: 'John Vance (+1 555 111 2222)',
        },
      },
    },
    include: { patient: true },
  });
  const patient = patientUser.patient!;
  console.log(`✅ Created Demo Patient: ${patient.fullName} (${patientUser.email})`);

  // 4. Create Doctor A (Hospital A - Cardiology)
  const doctorAUser = await prisma.user.create({
    data: {
      email: 'dr.smith@healthcenterhub.demo',
      passwordHash: commonPassword,
      role: UserRole.DOCTOR,
      doctor: {
        create: {
          hospitalId: hospitalA.id,
          specialization: 'Cardiology',
          licenseNumber: 'MD-99482-CAR',
          department: 'Cardiovascular Medicine',
        },
      },
    },
    include: { doctor: true },
  });
  const doctorA = doctorAUser.doctor!;

  // 5. Create Doctor B (Hospital B - Neurology)
  const doctorBUser = await prisma.user.create({
    data: {
      email: 'dr.vance@healthcenterhub.demo',
      passwordHash: commonPassword,
      role: UserRole.DOCTOR,
      doctor: {
        create: {
          hospitalId: hospitalB.id,
          specialization: 'Neurology',
          licenseNumber: 'MD-88123-NEU',
          department: 'Neurological Sciences',
        },
      },
    },
    include: { doctor: true },
  });
  const doctorB = doctorBUser.doctor!;
  console.log(`✅ Created Clinicians: Dr. Smith (${hospitalA.name}) & Dr. Vance (${hospitalB.name})`);

  // 6. Create Demo Admin
  const adminUser = await prisma.user.create({
    data: {
      email: 'admin@healthcenterhub.demo',
      passwordHash: commonPassword,
      role: UserRole.HOSPITAL_ADMIN,
      staff: {
        create: {
          hospitalId: hospitalA.id,
          department: 'Administration',
          roleTitle: 'Chief Administrator',
        },
      },
    },
  });

  // 7. Emergency Profile
  await prisma.emergencyProfile.create({
    data: {
      patientId: patient.id,
      criticalAllergies: 'Penicillin, Latex',
      importantConditions: 'Mild Hypertension, Type 2 Diabetes',
      criticalMedications: 'Metformin 500mg, Lisinopril 10mg',
      emergencyContactName: 'John Vance (Husband)',
      emergencyContactPhone: '+1 (555) 111-2222',
    },
  });

  // 8. Appointments & Medical Records
  await prisma.appointment.create({
    data: {
      patientId: patient.id,
      doctorId: doctorA.id,
      hospitalId: hospitalA.id,
      department: doctorA.department,
      appointmentDate: new Date(Date.now() + 24 * 60 * 60 * 1000),
      slotTime: '10:00 AM',
      status: 'SCHEDULED',
      reason: 'Routine cardiovascular follow-up checkup',
    },
  });

  await prisma.medicalRecord.create({
    data: {
      patientId: patient.id,
      doctorId: doctorA.id,
      hospitalId: hospitalA.id,
      type: 'CONSULTATION',
      title: 'Annual Cardiovascular Assessment',
      summary: 'Patient reports stable energy levels. Blood pressure reads 120/80 mmHg.',
      clinicalNotes: 'Electrocardiogram shows normal sinus rhythm.',
      recordDate: new Date(),
    },
  });

  await prisma.prescription.create({
    data: {
      patientId: patient.id,
      doctorId: doctorA.id,
      hospitalId: hospitalA.id,
      prescriptionDate: new Date(),
      followUpDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
      notes: 'Take medications with meals. Hydrate adequately.',
      medications: {
        create: [
          {
            medicineName: 'Atorvastatin',
            dosage: '10 mg',
            frequency: 'Once daily (Evening)',
            duration: '30 days',
            instructions: 'Take after dinner with water.',
          },
        ],
      },
    },
  });

  // 9. Create Sample Inter-Hospital Referral (Hospital A -> Hospital B)
  const sampleReferral = await prisma.referral.create({
    data: {
      patientId: patient.id,
      referringDoctorId: doctorA.id,
      sendingHospitalId: hospitalA.id,
      receivingHospitalId: hospitalB.id,
      receivingDoctorId: doctorB.id,
      receivingDepartment: 'Neurological Sciences',
      priority: 'URGENT',
      clinicalReason: 'Inter-hospital referral for specialized neurological consultation & MRI assessment following mild syncopal episode.',
      requestedScopes: 'PROFILE,PRESCRIPTIONS,MEDICAL_RECORDS,LAB_REPORTS',
      status: 'PENDING_PATIENT_APPROVAL',
    },
  });
  console.log(`✅ Created Inter-Hospital Referral: ${hospitalA.name} ➔ ${hospitalB.name} (Status: ${sampleReferral.status})`);

  // 10. In-App Notification for Patient
  await prisma.notification.create({
    data: {
      userId: patientUser.id,
      title: 'Inter-Hospital Referral Authorization Required',
      message: `Dr. Smith (${hospitalA.name}) referred you to Dr. Vance at ${hospitalB.name}. Please authorize record sharing.`,
      type: 'REFERRAL_REQUEST',
      isRead: false,
    },
  });

  // 11. Audit Log
  await prisma.auditLog.create({
    data: {
      actorId: adminUser.id,
      role: 'HOSPITAL_ADMIN',
      action: 'SYSTEM_SEED_MILESTONE_6',
      resource: 'SYSTEM',
      details: 'Synthetic demo data successfully populated for Caregiver Access & Delegated Permissions.',
    },
  });

  // 12. Create Demo Caregiver & Active Access
  const caregiverUser = await prisma.user.create({
    data: {
      email: 'caregiver@healthcenterhub.demo',
      passwordHash: commonPassword,
      role: UserRole.CAREGIVER,
    },
  });

  const caregiverAccess = await prisma.caregiverAccess.create({
    data: {
      patientId: patient.id,
      caregiverUserId: caregiverUser.id,
      invitedByUserId: patientUser.id,
      relationshipType: 'PARENT',
      status: 'ACTIVE',
      grantedScopes: 'APPOINTMENTS,PRESCRIPTIONS,MEDICATION_REMINDERS',
      duration: '7_DAYS',
      grantedAt: new Date(),
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    },
  });
  console.log(`✅ Created Demo Caregiver: ${caregiverUser.email} (Relationship: ${caregiverAccess.relationshipType}, Scopes: ${caregiverAccess.grantedScopes})`);

  console.log('\n🎉 Milestone 6 Seeding completed successfully!');
}

main()
  .catch((e) => {
    console.error('❌ Seeding error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
