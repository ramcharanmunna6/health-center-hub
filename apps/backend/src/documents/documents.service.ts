import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ConsentService } from '../consent/consent.service';
import { FileStorageService, UploadedFilePayload } from './file-storage.service';
import { UserRole } from '../common/enums/user-role.enum';
import { DocumentCategory } from '../common/enums/document-category.enum';
import { ConsentScope } from '../common/enums/consent-scope.enum';

@Injectable()
export class DocumentsService {
  constructor(
    private prisma: PrismaService,
    private auditService: AuditService,
    private consentService: ConsentService,
    private fileStorageService: FileStorageService,
  ) {}

  async uploadDocument(user: any, file: UploadedFilePayload, category?: string, title?: string) {
    if (user.role !== UserRole.PATIENT) {
      throw new ForbiddenException('Document upload is reserved for patients');
    }

    const patient = await this.prisma.patient.findUnique({ where: { userId: user.id } });
    if (!patient) throw new NotFoundException('Patient record not found');

    const { storageKey, fileName } = await this.fileStorageService.saveFile(file, patient.id);

    const docCategory = category && Object.values(DocumentCategory).includes(category as DocumentCategory)
      ? category
      : DocumentCategory.OTHER;

    const document = await this.prisma.document.create({
      data: {
        patientId: patient.id,
        category: docCategory,
        title: title || fileName,
        fileName,
        mimeType: file.mimetype,
        size: file.size,
        storageKey,
        uploadedBy: user.id,
      },
    });

    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'DOCUMENT_UPLOADED',
      resource: `DOCUMENT:${document.id}`,
      details: `Healthcare document '${document.title}' uploaded successfully`,
    });

    return document;
  }

  async findAllForUser(user: any) {
    if (user.role === UserRole.PATIENT) {
      const patient = await this.prisma.patient.findUnique({ where: { userId: user.id } });
      if (!patient) return [];
      return this.prisma.document.findMany({
        where: { patientId: patient.id },
        orderBy: { createdAt: 'desc' },
      });
    }

    if (user.role === UserRole.DOCTOR) {
      const doctor = await this.prisma.doctor.findUnique({ where: { userId: user.id } });
      if (!doctor) return [];
      const documents = await this.prisma.document.findMany({
        where: { hospitalId: doctor.hospitalId },
        include: {
          patient: { select: { id: true, fullName: true } },
        },
        orderBy: { createdAt: 'desc' },
      });

      const authorizedDocuments: any[] = [];
      for (const doc of documents) {
        try {
          await this.consentService.authorize(user, doc.patientId, ConsentScope.DOCUMENTS);
          authorizedDocuments.push(doc);
        } catch {
          // Exclude if DOCUMENTS scope not approved
        }
      }
      return authorizedDocuments;
    }

    throw new ForbiddenException('Access Denied: Administrative roles are prohibited from viewing patient documents');
  }

  async getDownloadStream(id: string, user: any) {
    const document = await this.prisma.document.findUnique({
      where: { id },
      include: { patient: true },
    });

    if (!document) throw new NotFoundException('Document record not found');

    // Authorize via Consent Engine
    await this.consentService.authorize(user, document.patientId, ConsentScope.DOCUMENTS);

    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'DOCUMENT_DOWNLOADED',
      resource: `DOCUMENT:${document.id}`,
      details: `Document '${document.title}' file stream requested`,
    });

    const fileStream = await this.fileStorageService.getObjectStream(document.storageKey);

    return {
      document,
      fileStream,
    };
  }

  async getSignedDownloadUrl(id: string, user: any, expiresInSeconds?: number) {
    const document = await this.prisma.document.findUnique({
      where: { id },
      include: { patient: true },
    });

    if (!document) throw new NotFoundException('Document record not found');

    await this.consentService.authorize(user, document.patientId, ConsentScope.DOCUMENTS);

    const signedUrl = await this.fileStorageService.createSignedUrl(
      document.storageKey,
      expiresInSeconds,
    );

    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'DOCUMENT_SIGNED_URL_GENERATED',
      resource: `DOCUMENT:${document.id}`,
      details: `Short-lived signed download URL generated for '${document.title}'`,
    });

    return {
      documentId: document.id,
      fileName: document.fileName,
      mimeType: document.mimeType,
      signedUrl,
    };
  }
}
