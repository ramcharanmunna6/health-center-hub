import { Test, TestingModule } from '@nestjs/testing';
import { DocumentsService } from './documents.service';
import { FileStorageService, UploadedFilePayload } from './file-storage.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ConsentService } from '../consent/consent.service';
import { UserRole } from '../common/enums/user-role.enum';
import {
  ForbiddenException,
  BadRequestException,
  NotFoundException,
  InternalServerErrorException,
} from '@nestjs/common';

describe('DocumentsService & FileStorage Security (Supabase & Local Dev)', () => {
  let documentsService: DocumentsService;
  let fileStorageService: FileStorageService;
  let prismaService: any;
  let auditService: any;
  let consentService: any;

  const originalEnv = process.env;
  const originalFetch = global.fetch;

  beforeEach(async () => {
    process.env = { ...originalEnv };
    prismaService = {
      patient: { findUnique: jest.fn() },
      doctor: { findUnique: jest.fn() },
      document: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
      },
    };

    auditService = { log: jest.fn().mockResolvedValue({}) };

    consentService = {
      authorize: jest.fn().mockImplementation(async (user, patientId) => {
        if (user.role === UserRole.PATIENT && user.id !== 'patient-b-user' && patientId === 'patient-b-id') {
          throw new ForbiddenException('Security Violation: Patient cannot access another patient record');
        }
        if (user.role === UserRole.DOCTOR && user.id === 'doctor-unconsented') {
          throw new ForbiddenException('Access Denied: No active patient consent');
        }
        return true;
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DocumentsService,
        FileStorageService,
        { provide: PrismaService, useValue: prismaService },
        { provide: AuditService, useValue: auditService },
        { provide: ConsentService, useValue: consentService },
      ],
    }).compile();

    documentsService = module.get<DocumentsService>(DocumentsService);
    fileStorageService = module.get<FileStorageService>(FileStorageService);
  });

  afterEach(() => {
    process.env = originalEnv;
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('FILE VALIDATION: Should reject oversized files (> 10MB)', () => {
    const fakeFile: UploadedFilePayload = {
      originalname: 'test.pdf',
      mimetype: 'application/pdf',
      size: 15 * 1024 * 1024,
      buffer: Buffer.from('test'),
    };

    expect(() => fileStorageService.validateFile(fakeFile)).toThrow(BadRequestException);
  });

  it('FILE VALIDATION: Should reject invalid MIME types', () => {
    const executableFile: UploadedFilePayload = {
      originalname: 'malware.exe',
      mimetype: 'application/x-msdownload',
      size: 1024,
      buffer: Buffer.from('MZ'),
    };

    expect(() => fileStorageService.validateFile(executableFile)).toThrow(BadRequestException);
  });

  it('PATH TRAVERSAL PROTECTION: Should reject traversal and invalid storage keys', () => {
    expect(() => fileStorageService.validateStorageKey('../etc/passwd')).toThrow(BadRequestException);
    expect(() => fileStorageService.validateStorageKey('..\\windows\\win.ini')).toThrow(BadRequestException);
    expect(() => fileStorageService.validateStorageKey('/uploads/private/key.pdf')).toThrow(BadRequestException);
    expect(() => fileStorageService.validateStorageKey('health-locker/../secret.pdf')).toThrow(BadRequestException);
    expect(() => fileStorageService.validateStorageKey('health-locker/pat-1/file.pdf?token=abc')).toThrow(
      BadRequestException,
    );
  });

  it('AUTHENTICATED UPLOAD (SUPABASE): Uploads to private bucket with sanitized health-locker/<patientId>/<uuid>-<name> key', async () => {
    process.env.STORAGE_PROVIDER = 'supabase';
    process.env.SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'secret-service-role-key-for-test';
    process.env.SUPABASE_STORAGE_BUCKET = 'health-locker';

    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
    });
    global.fetch = fetchMock as any;

    prismaService.patient.findUnique.mockResolvedValue({ id: 'pat-123', userId: 'user-pat-123' });
    prismaService.document.create.mockImplementation(async ({ data }: any) => ({
      id: 'doc-1',
      ...data,
    }));

    const file: UploadedFilePayload = {
      originalname: '../../lab report (final).pdf',
      mimetype: 'application/pdf',
      size: 512,
      buffer: Buffer.from('%PDF-1.4 mock'),
    };

    const doc = await documentsService.uploadDocument(
      { id: 'user-pat-123', role: UserRole.PATIENT },
      file,
      'LAB_REPORT',
      'Blood Panel',
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [calledUrl, calledInit] = fetchMock.mock.calls[0];
    expect(calledUrl).toMatch(
      /^https:\/\/example\.supabase\.co\/storage\/v1\/object\/health-locker\/health-locker\/pat-123\/[0-9a-f-]+-lab_report__final_\.pdf$/,
    );
    expect(calledInit.method).toBe('POST');
    expect(calledInit.headers.Authorization).toBe('Bearer secret-service-role-key-for-test');
    expect(calledInit.headers['x-upsert']).toBe('false');
    expect(doc.storageKey).toMatch(/^health-locker\/pat-123\/[0-9a-f-]+-lab_report__final_\.pdf$/);
    expect(doc.fileName).toBe('lab_report__final_.pdf');
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'DOCUMENT_UPLOADED' }),
    );
  });

  it('UNAUTHORIZED UPLOAD: Non-patient roles cannot upload documents', async () => {
    const file: UploadedFilePayload = {
      originalname: 'test.pdf',
      mimetype: 'application/pdf',
      size: 100,
      buffer: Buffer.from('pdf'),
    };

    await expect(
      documentsService.uploadDocument({ id: 'doc-user', role: UserRole.DOCTOR }, file),
    ).rejects.toThrow(ForbiddenException);
  });

  it('AUTHORIZED DOWNLOAD (SUPABASE): Streams private object using backend service-role credentials', async () => {
    process.env.STORAGE_PROVIDER = 'supabase';
    process.env.SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'secret-service-role-key-for-test';
    process.env.SUPABASE_STORAGE_BUCKET = 'health-locker';

    const payloadBytes = Buffer.from('confidential-medical-pdf');
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      arrayBuffer: async () => payloadBytes.buffer.slice(payloadBytes.byteOffset, payloadBytes.byteOffset + payloadBytes.byteLength),
    });
    global.fetch = fetchMock as any;

    prismaService.document.findUnique.mockResolvedValue({
      id: 'doc-1',
      patientId: 'pat-123',
      title: 'Lab Report',
      fileName: 'lab.pdf',
      mimeType: 'application/pdf',
      storageKey: 'health-locker/pat-123/uuid-1-lab.pdf',
      patient: { userId: 'user-pat-123' },
    });

    const result = await documentsService.getDownloadStream('doc-1', {
      id: 'user-pat-123',
      role: UserRole.PATIENT,
    });

    expect(fetchMock).toHaveBeenCalledWith(
      'https://example.supabase.co/storage/v1/object/health-locker/health-locker/pat-123/uuid-1-lab.pdf',
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({
          Authorization: 'Bearer secret-service-role-key-for-test',
        }),
      }),
    );

    const chunks: Buffer[] = [];
    for await (const chunk of result.fileStream) {
      chunks.push(Buffer.from(chunk));
    }
    expect(Buffer.concat(chunks).toString()).toBe('confidential-medical-pdf');
  });

  it('UNAUTHORIZED DOWNLOAD: Patient A cannot download Patient B document', async () => {
    prismaService.document.findUnique.mockResolvedValue({
      id: 'doc-b',
      patientId: 'patient-b-id',
      patient: { userId: 'patient-b-user' },
      storageKey: 'health-locker/patient-b-id/fake-uuid.pdf',
    });

    const patientAUser = { id: 'patient-a-user', role: UserRole.PATIENT };

    await expect(documentsService.getDownloadStream('doc-b', patientAUser)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('UNAUTHORIZED DOWNLOAD: Unconsented doctor cannot download patient document', async () => {
    prismaService.document.findUnique.mockResolvedValue({
      id: 'doc-1',
      patientId: 'pat-123',
      patient: { userId: 'user-pat-123' },
      storageKey: 'health-locker/pat-123/uuid-1-lab.pdf',
    });

    await expect(
      documentsService.getDownloadStream('doc-1', {
        id: 'doctor-unconsented',
        role: UserRole.DOCTOR,
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('MISSING STORAGE OBJECT: Returns NotFoundException when private bucket returns 404', async () => {
    process.env.STORAGE_PROVIDER = 'supabase';
    process.env.SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'secret-service-role-key-for-test';

    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 404,
    }) as any;

    await expect(
      fileStorageService.getObjectStream('health-locker/pat-123/missing-file.pdf'),
    ).rejects.toThrow(NotFoundException);
  });

  it('STORAGE PROVIDER FAILURE: Throws InternalServerErrorException without leaking service-role key', async () => {
    process.env.STORAGE_PROVIDER = 'supabase';
    process.env.SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'super-secret-service-role-token';

    global.fetch = jest.fn().mockRejectedValue(new Error('ECONNREFUSED')) as any;

    const file: UploadedFilePayload = {
      originalname: 'scan.png',
      mimetype: 'image/png',
      size: 256,
      buffer: Buffer.from('png'),
    };

    try {
      await fileStorageService.saveFile(file, 'pat-123');
      fail('Expected InternalServerErrorException');
    } catch (err: any) {
      expect(err).toBeInstanceOf(InternalServerErrorException);
      expect(err.message).not.toContain('super-secret-service-role-token');
    }
  });

  it('SIGNED URL EXPIRATION & AUTH: Generates short-lived signed URL (capped <= 300s) after consent check', async () => {
    process.env.STORAGE_PROVIDER = 'supabase';
    process.env.SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'secret-service-role-key-for-test';
    process.env.SUPABASE_STORAGE_BUCKET = 'health-locker';

    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        signedURL: '/object/sign/health-locker/health-locker/pat-123/uuid-1-lab.pdf?token=short-lived-jwt',
      }),
    });
    global.fetch = fetchMock as any;

    prismaService.document.findUnique.mockResolvedValue({
      id: 'doc-1',
      patientId: 'pat-123',
      title: 'Lab Report',
      fileName: 'lab.pdf',
      mimeType: 'application/pdf',
      storageKey: 'health-locker/pat-123/uuid-1-lab.pdf',
      patient: { userId: 'user-pat-123' },
    });

    const res = await documentsService.getSignedDownloadUrl(
      'doc-1',
      { id: 'user-pat-123', role: UserRole.PATIENT },
      900, // Attempt > 300s should be capped to 300s
    );

    expect(fetchMock).toHaveBeenCalledWith(
      'https://example.supabase.co/storage/v1/object/sign/health-locker/health-locker/pat-123/uuid-1-lab.pdf',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ expiresIn: 300 }),
      }),
    );
    expect(res.signedUrl).toBe(
      'https://example.supabase.co/storage/v1/object/sign/health-locker/health-locker/pat-123/uuid-1-lab.pdf?token=short-lived-jwt',
    );
    expect(res.signedUrl).not.toContain('secret-service-role-key-for-test');
  });

  it('PRODUCTION GUARD: Refuses local filesystem storage when NODE_ENV=production', () => {
    process.env.NODE_ENV = 'production';
    process.env.STORAGE_PROVIDER = 'local';

    expect(() => new FileStorageService()).toThrow(InternalServerErrorException);
  });
});
