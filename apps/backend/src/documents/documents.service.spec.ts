import { Test, TestingModule } from '@nestjs/testing';
import { DocumentsService } from './documents.service';
import { FileStorageService } from './file-storage.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ConsentService } from '../consent/consent.service';
import { UserRole } from '../common/enums/user-role.enum';
import { ForbiddenException, BadRequestException } from '@nestjs/common';

describe('DocumentsService & FileStorage Security', () => {
  let documentsService: DocumentsService;
  let fileStorageService: FileStorageService;
  let prismaService: any;

  beforeEach(async () => {
    prismaService = {
      patient: { findUnique: jest.fn() },
      document: {
        findUnique: jest.fn(),
        create: jest.fn(),
      },
    };

    const consentServiceMock = {
      authorize: jest.fn().mockImplementation(async (user, patientId) => {
        if (user.role === UserRole.PATIENT && user.id !== 'patient-b-user' && patientId === 'patient-b-id') {
          throw new ForbiddenException('Security Violation: Patient cannot access another patient record');
        }
        return true;
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DocumentsService,
        FileStorageService,
        { provide: PrismaService, useValue: prismaService },
        { provide: AuditService, useValue: { log: jest.fn().mockResolvedValue({}) } },
        { provide: ConsentService, useValue: consentServiceMock },
      ],
    }).compile();

    documentsService = module.get<DocumentsService>(DocumentsService);
    fileStorageService = module.get<FileStorageService>(FileStorageService);
  });

  it('FILE VALIDATION: Should reject oversized files (> 10MB)', () => {
    const fakeFile: any = {
      originalname: 'test.pdf',
      mimetype: 'application/pdf',
      size: 15 * 1024 * 1024,
      buffer: Buffer.from('test'),
    };

    expect(() => fileStorageService.validateFile(fakeFile)).toThrow(BadRequestException);
  });

  it('DOCUMENT DOWNLOAD PRIVACY: Patient A cannot download Patient B document', async () => {
    prismaService.document.findUnique.mockResolvedValue({
      id: 'doc-b',
      patientId: 'patient-b-id',
      patient: { userId: 'patient-b-user' },
      storageKey: 'fake-uuid.pdf',
    });

    const patientAUser = { id: 'patient-a-user', role: UserRole.PATIENT };

    await expect(documentsService.getDownloadStream('doc-b', patientAUser)).rejects.toThrow(
      ForbiddenException,
    );
  });
});
