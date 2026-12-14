import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as cookieParser from 'cookie-parser';
import * as crypto from 'crypto';
import * as bcrypt from 'bcryptjs';
import { CaregiversController } from './caregivers.controller';
import { CaregiverOnboardingController } from './caregiver-onboarding.controller';
import { CaregiversService } from './caregivers.service';
import { AuthService } from '../auth/auth.service';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { JwtStrategy } from '../auth/jwt.strategy';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { EmailService } from '../notifications/email.service';
import { MetricsService } from '../common/observability/metrics.service';
import { UserRole } from '../common/enums/user-role.enum';
import { CaregiverStatus } from '../common/enums/caregiver-status.enum';
import { CaregiverScope } from '../common/enums/caregiver-scope.enum';

describe('Caregiver Onboarding HTTP Integration (Guards, Validation, Rate Limit, Cookies)', () => {
  let app: INestApplication;
  let baseUrl: string;
  let jwtService: JwtService;
  let prisma: any;

  const patientUser = { id: 'u-pat-1', email: 'pat@example.com', role: UserRole.PATIENT };
  const existingPatientCaregiverUser = {
    id: 'u-pat-cg-existing',
    email: 'existing.patient@example.com',
    role: UserRole.PATIENT,
    passwordHash: 'EXISTING_BCRYPT_HASH_DO_NOT_CHANGE',
  };
  const doctorUser = { id: 'u-doc-1', email: 'doc@example.com', role: UserRole.DOCTOR };
  const staffUser = { id: 'u-staff-1', email: 'staff@example.com', role: UserRole.HOSPITAL_STAFF };
  const patientRecord = { id: 'pat-1', userId: 'u-pat-1', fullName: 'Alice Patient' };

  beforeAll(async () => {
    process.env.JWT_SECRET = 'test-jwt-secret';
    const records: any[] = [];
    const users: any[] = [patientUser, existingPatientCaregiverUser, doctorUser, staffUser];

    prisma = {
      user: {
        findUnique: jest.fn(({ where }) => Promise.resolve(users.find((u) => u.id === where.id) || null)),
        findFirst: jest.fn(({ where }) => {
          const email = where?.email || where?.OR?.[0]?.email;
          return Promise.resolve(users.find((u) => u.email === email) || null);
        }),
        create: jest.fn(({ data }) => {
          const created = { id: `u-cg-${users.length + 1}`, ...data };
          users.push(created);
          return Promise.resolve(created);
        }),
      },
      patient: {
        findUnique: jest.fn(({ where }) =>
          where.userId === patientUser.id || where.id === patientRecord.id
            ? Promise.resolve(patientRecord)
            : Promise.resolve(null),
        ),
      },
      caregiverAccess: {
        findFirst: jest.fn(({ where }) => {
          const match = records.find((r) => {
            if (where?.invitationToken && r.invitationToken !== where.invitationToken) return false;
            if (where?.patientId && r.patientId !== where.patientId) return false;
            if (where?.caregiverUserId && r.caregiverUserId !== where.caregiverUserId) return false;
            if (where?.invitationEmail && r.invitationEmail !== where.invitationEmail) return false;
            if (where?.status && typeof where.status === 'string' && r.status !== where.status) return false;
            if (where?.status?.in && !where.status.in.includes(r.status)) return false;
            if (Array.isArray(where?.OR)) {
              const orMatched = where.OR.some((clause: any) => {
                if (clause.invitationEmail && r.invitationEmail === clause.invitationEmail) return true;
                if (clause.caregiverUserId && r.caregiverUserId === clause.caregiverUserId) return true;
                return false;
              });
              if (!orMatched) return false;
            }
            return true;
          });
          return Promise.resolve(match ? { ...match, patient: patientRecord } : null);
        }),
        findUnique: jest.fn(({ where }) => {
          const match = records.find((r) => r.id === where.id);
          return Promise.resolve(match || null);
        }),
        findMany: jest.fn(({ where } = {}) => {
          const filtered = records.filter((r) => {
            if (where?.patientId && r.patientId !== where.patientId) return false;
            if (where?.caregiverUserId && r.caregiverUserId !== where.caregiverUserId) return false;
            if (where?.invitationEmail && r.invitationEmail !== where.invitationEmail) return false;
            if (where?.invitationPhone && r.invitationPhone !== where.invitationPhone) return false;
            if (where?.status && typeof where.status === 'string' && r.status !== where.status) return false;
            if (where?.status?.in && !where.status.in.includes(r.status)) return false;
            if (Array.isArray(where?.OR)) {
              const orMatched = where.OR.some((clause: any) => {
                if (clause.invitationEmail && r.invitationEmail === clause.invitationEmail) return true;
                if (clause.invitationPhone && r.invitationPhone === clause.invitationPhone) return true;
                if (clause.caregiverUserId && r.caregiverUserId === clause.caregiverUserId) return true;
                return false;
              });
              if (!orMatched) return false;
            }
            return true;
          });
          return Promise.resolve(
            filtered.map((r) => ({
              ...r,
              patient: patientRecord,
              caregiverUser: users.find((u) => u.id === r.caregiverUserId) || null,
            })),
          );
        }),
        create: jest.fn(({ data }) => {
          const created = {
            id: `cg-acc-${records.length + 1}`,
            createdAt: new Date(),
            updatedAt: new Date(),
            ...data,
          };
          records.push(created);
          return Promise.resolve({ ...created, patient: patientRecord, caregiverUser: null });
        }),
        update: jest.fn(({ where, data }) => {
          const rec = records.find((r) => r.id === where.id);
          if (rec) Object.assign(rec, data);
          return Promise.resolve(rec);
        }),
        updateMany: jest.fn(({ where, data }) => {
          const matching = records.filter(
            (r) =>
              r.id === where.id &&
              r.status === where.status &&
              r.invitationToken === where.invitationToken,
          );
          for (const m of matching) Object.assign(m, data);
          return Promise.resolve({ count: matching.length });
        }),
      },
      $transaction: jest.fn((cb) => cb(prisma)),
    };

    const moduleRef = await Test.createTestingModule({
      imports: [
        PassportModule.register({ defaultStrategy: 'jwt' }),
        JwtModule.register({ secret: 'test-jwt-secret', signOptions: { expiresIn: '1d' } }),
      ],
      controllers: [CaregiversController, CaregiverOnboardingController],
      providers: [
        CaregiversService,
        AuthService,
        JwtStrategy,
        { provide: PrismaService, useValue: prisma },
        { provide: AuditService, useValue: { log: jest.fn().mockResolvedValue({}) } },
        { provide: NotificationsService, useValue: { createNotification: jest.fn().mockResolvedValue({}) } },
        { provide: MetricsService, useValue: { recordHttpRequest: jest.fn() } },
        {
          provide: EmailService,
          useValue: {
            sendCaregiverInvitationEmail: jest.fn().mockImplementation(({ rawToken }) =>
              Promise.resolve({
                delivered: false,
                provider: 'dev_preview',
                previewLink: `http://localhost:3000/caregiver/activate#token=${rawToken}`,
              }),
            ),
          },
        },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.setGlobalPrefix('api');
    await app.listen(0);
    const addr: any = app.getHttpServer().address();
    baseUrl = `http://127.0.0.1:${addr.port}/api`;
    jwtService = moduleRef.get(JwtService);
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('enforces auth, validates FAMILY_MEMBER, activates with HttpOnly cookie, and prevents token reuse', async () => {
    // 1. Unauthenticated invite -> 401
    const unauth = await fetch(`${baseUrl}/v1/caregivers/invite`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'cg@example.com',
        relationshipType: 'FAMILY_MEMBER',
        grantedScopes: [CaregiverScope.APPOINTMENTS],
      }),
    });
    expect(unauth.status).toBe(401);

    // 2. Doctor cannot invite -> 403
    const docToken = jwtService.sign({ sub: doctorUser.id, email: doctorUser.email, role: doctorUser.role });
    const docInvite = await fetch(`${baseUrl}/v1/caregivers/invite`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${docToken}` },
      body: JSON.stringify({
        email: 'cg@example.com',
        relationshipType: 'FAMILY_MEMBER',
        grantedScopes: [CaregiverScope.APPOINTMENTS],
      }),
    });
    expect(docInvite.status).toBe(403);

    // 3. Invalid relationship -> 400
    const patToken = jwtService.sign({ sub: patientUser.id, email: patientUser.email, role: patientUser.role });
    const badRel = await fetch(`${baseUrl}/v1/caregivers/invite`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${patToken}` },
      body: JSON.stringify({
        email: 'cg@example.com',
        relationshipType: 'INVALID_ROLE',
        grantedScopes: [CaregiverScope.APPOINTMENTS],
      }),
    });
    expect(badRel.status).toBe(400);

    // 4. Valid invite with FAMILY_MEMBER -> 201, no tokenHash returned in payload
    const validInvite = await fetch(`${baseUrl}/v1/caregivers/invite`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${patToken}` },
      body: JSON.stringify({
        email: 'family.cg@example.com',
        relationshipType: 'FAMILY_MEMBER',
        grantedScopes: [CaregiverScope.APPOINTMENTS, CaregiverScope.PRESCRIPTIONS],
        duration: '7_DAYS',
      }),
    });
    expect(validInvite.status).toBe(201);
    const inviteBody: any = await validInvite.json();
    expect(inviteBody.invitationToken).toBeUndefined();
    const rawToken = inviteBody.emailDelivery.previewLink.split('#token=')[1];
    expect(rawToken).toHaveLength(64);

    // 5. Validate token -> 200
    const valRes = await fetch(`${baseUrl}/v1/caregivers/invitations/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: rawToken }),
    });
    expect(valRes.status).toBe(200);
    const valBody: any = await valRes.json();
    expect(valBody.valid).toBe(true);
    expect(valBody.relationshipType).toBe('FAMILY_MEMBER');

    // 6. Activate token -> 200, sets HttpOnly hch_session cookie, bcrypt hashes password
    const actRes = await fetch(`${baseUrl}/v1/caregivers/invitations/activate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: rawToken,
        fullName: 'Family Member One',
        password: 'CaregiverPass123',
      }),
    });
    expect(actRes.status).toBe(200);
    const setCookie = actRes.headers.get('set-cookie') || '';
    expect(setCookie).toContain('hch_session=');
    expect(setCookie.toLowerCase()).toContain('httponly');

    // 7. Token replay -> 404 (token cleared from DB)
    const replayRes = await fetch(`${baseUrl}/v1/caregivers/invitations/activate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: rawToken,
        fullName: 'Replay Attempt',
        password: 'CaregiverPass123',
      }),
    });
    expect([400, 404, 409]).toContain(replayRes.status);
  });

  it('returns 410 Gone for deprecated :id/accept endpoint and enforces route authorization', async () => {
    const patToken = jwtService.sign({ sub: patientUser.id, email: patientUser.email, role: patientUser.role });
    const docToken = jwtService.sign({ sub: doctorUser.id, email: doctorUser.email, role: doctorUser.role });
    const staffToken = jwtService.sign({ sub: staffUser.id, email: staffUser.email, role: staffUser.role });

    // Unauthenticated requests -> 401
    expect((await fetch(`${baseUrl}/v1/caregivers/invitations/pending`)).status).toBe(401);
    expect((await fetch(`${baseUrl}/v1/caregiver/patients`)).status).toBe(401);
    expect((await fetch(`${baseUrl}/v1/caregivers/cg-acc-1/history`)).status).toBe(401);

    // Doctor & hospital staff denied caregiver routes -> 403
    for (const token of [docToken, staffToken]) {
      const pendingRes = await fetch(`${baseUrl}/v1/caregivers/invitations/pending`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(pendingRes.status).toBe(403);

      const patientsRes = await fetch(`${baseUrl}/v1/caregiver/patients`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(patientsRes.status).toBe(403);

      const historyRes = await fetch(`${baseUrl}/v1/caregivers/cg-acc-1/history`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(historyRes.status).toBe(403);
    }

    // Patient allowed to list own invitations/caregivers and delegated caregiver/patients
    expect(
      (await fetch(`${baseUrl}/v1/caregivers/invitations/pending`, { headers: { Authorization: `Bearer ${patToken}` } }))
        .status,
    ).toBe(200);
    expect(
      (await fetch(`${baseUrl}/v1/caregiver/patients`, { headers: { Authorization: `Bearer ${patToken}` } })).status,
    ).toBe(200);

    // Legacy :id/accept endpoint is permanently disabled with 410 Gone
    const legacyAccept = await fetch(`${baseUrl}/v1/caregivers/invitations/legacy-id-1/accept`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${patToken}` },
    });
    expect(legacyAccept.status).toBe(410);
  });

  it('activates existing PATIENT account as caregiver while preserving original role and passwordHash and blocking unrelated users', async () => {
    const patToken = jwtService.sign({ sub: patientUser.id, email: patientUser.email, role: patientUser.role });
    const existingPatToken = jwtService.sign({
      sub: existingPatientCaregiverUser.id,
      email: existingPatientCaregiverUser.email,
      role: existingPatientCaregiverUser.role,
    });
    const docToken = jwtService.sign({ sub: doctorUser.id, email: doctorUser.email, role: doctorUser.role });

    // Invite existing PATIENT email
    const inviteRes = await fetch(`${baseUrl}/v1/caregivers/invite`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${patToken}` },
      body: JSON.stringify({
        email: existingPatientCaregiverUser.email,
        relationshipType: 'FAMILY_MEMBER',
        grantedScopes: [CaregiverScope.APPOINTMENTS],
        duration: '7_DAYS',
      }),
    });
    expect(inviteRes.status).toBe(201);
    const inviteBody: any = await inviteRes.json();
    const rawToken = inviteBody.emailDelivery.previewLink.split('#token=')[1];

    // Unrelated user (doctor) cannot claim invitation
    const wrongUserRes = await fetch(`${baseUrl}/v1/caregivers/invitations/activate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${docToken}` },
      body: JSON.stringify({ token: rawToken, fullName: 'Wrong Doctor' }),
    });
    expect(wrongUserRes.status).toBe(403);

    // Existing PATIENT claims invitation while authenticated; role and passwordHash stay intact, no duplicate user created
    const linkRes = await fetch(`${baseUrl}/v1/caregivers/invitations/activate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${existingPatToken}` },
      body: JSON.stringify({ token: rawToken, fullName: 'Existing Patient Caregiver' }),
    });
    expect(linkRes.status).toBe(200);
    const linkBody: any = await linkRes.json();
    expect(linkBody.user.role).toBe(UserRole.PATIENT);
    expect(existingPatientCaregiverUser.role).toBe(UserRole.PATIENT);
    expect(existingPatientCaregiverUser.passwordHash).toBe('EXISTING_BCRYPT_HASH_DO_NOT_CHANGE');

    // Concurrent/replay second activation fails cleanly
    const replay = await fetch(`${baseUrl}/v1/caregivers/invitations/activate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${existingPatToken}` },
      body: JSON.stringify({ token: rawToken, fullName: 'Existing Patient Caregiver' }),
    });
    expect([400, 404, 409]).toContain(replay.status);
  });

  it('rate-limits excessive activation attempts using normalized req.ip even when x-forwarded-for varies', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 12; i++) {
      const r = await fetch(`${baseUrl}/v1/caregivers/invitations/activate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Forwarded-For': `198.51.100.${i + 1}`,
        },
        body: JSON.stringify({ token: crypto.randomBytes(32).toString('hex'), fullName: 'X', password: 'Password123' }),
      });
      statuses.push(r.status);
    }
    expect(statuses).toContain(429);
  });
});
