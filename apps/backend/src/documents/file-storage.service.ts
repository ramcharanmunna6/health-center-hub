import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { randomUUID } from 'crypto';

export interface UploadedFilePayload {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

@Injectable()
export class FileStorageService {
  private readonly storageDir: string;

  constructor() {
    this.storageDir = path.resolve(process.env.FILE_STORAGE_PATH || './uploads/private');
    if (!fs.existsSync(this.storageDir)) {
      fs.mkdirSync(this.storageDir, { recursive: true });
    }
  }

  validateFile(file: UploadedFilePayload) {
    if (!file) {
      throw new BadRequestException('No file payload attached');
    }

    // Max 10MB file limit
    const maxSizeBytes = 10 * 1024 * 1024;
    if (file.size > maxSizeBytes) {
      throw new BadRequestException('File size exceeds maximum allowed threshold of 10 MB');
    }

    // Allowed mime types
    const allowedMimeTypes = [
      'application/pdf',
      'image/png',
      'image/jpeg',
      'image/jpg',
      'text/plain',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ];

    if (!allowedMimeTypes.includes(file.mimetype)) {
      throw new BadRequestException(`File format ${file.mimetype} is not permitted`);
    }
  }

  async saveFile(file: UploadedFilePayload): Promise<{ storageKey: string; fileName: string }> {
    this.validateFile(file);

    // Sanitize user filename to prevent path traversal attacks
    const sanitizedOriginalName = path.basename(file.originalname).replace(/[^a-zA-Z0-9_.-]/g, '_');
    const ext = path.extname(sanitizedOriginalName) || '.bin';

    // Generate secure internal storage key
    const storageKey = `${randomUUID()}${ext}`;
    const destinationPath = path.join(this.storageDir, storageKey);

    // Security Check: Path traversal protection
    if (!destinationPath.startsWith(this.storageDir)) {
      throw new BadRequestException('Security Violation: Invalid file storage path traversal attempt detected');
    }

    await fs.promises.writeFile(destinationPath, file.buffer);

    return {
      storageKey,
      fileName: sanitizedOriginalName,
    };
  }

  getFileStream(storageKey: string): fs.ReadStream {
    if (!storageKey || storageKey.includes('..') || storageKey.includes('/') || storageKey.includes('\\')) {
      throw new BadRequestException('Security Violation: Path traversal attack detected in document storage key');
    }

    // Sanitize key
    const safeKey = path.basename(storageKey);
    const filePath = path.resolve(this.storageDir, safeKey);

    if (!filePath.startsWith(this.storageDir) || !fs.existsSync(filePath)) {
      throw new NotFoundException('Requested medical document file not found on private storage');
    }

    return fs.createReadStream(filePath);
  }
}
