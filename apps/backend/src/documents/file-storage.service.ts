import {
  Injectable,
  BadRequestException,
  NotFoundException,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { randomUUID } from 'crypto';
import { Readable } from 'stream';

export interface UploadedFilePayload {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

export type StorageProviderType = 'supabase' | 'local';

@Injectable()
export class FileStorageService {
  private readonly logger = new Logger(FileStorageService.name);
  private readonly storageDir: string;
  private readonly maxSizeBytes = 10 * 1024 * 1024; // 10 MB
  private readonly allowedMimeTypes = [
    'application/pdf',
    'image/png',
    'image/jpeg',
    'image/jpg',
    'text/plain',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ];

  constructor() {
    this.storageDir = path.resolve(process.env.FILE_STORAGE_PATH || './uploads/private');

    const env = (process.env.NODE_ENV || 'development').toLowerCase();
    const isProdOrPilot = env === 'production' || env === 'pilot';
    const provider = this.getStorageProvider();

    if (isProdOrPilot && provider === 'local') {
      throw new InternalServerErrorException(
        'Security Violation: Local filesystem storage is prohibited in production/pilot environments. Configure Supabase Storage.',
      );
    }

    if (provider === 'local' && !fs.existsSync(this.storageDir)) {
      fs.mkdirSync(this.storageDir, { recursive: true });
    }
  }

  getStorageProvider(): StorageProviderType {
    const env = (process.env.NODE_ENV || 'development').toLowerCase();
    const isProdOrPilot = env === 'production' || env === 'pilot';
    const explicitProvider = (process.env.STORAGE_PROVIDER || '').toLowerCase();

    if (isProdOrPilot) {
      if (explicitProvider === 'local') {
        return 'local'; // Constructor / runtime guard will reject this in prod/pilot
      }
      return 'supabase';
    }

    if (explicitProvider === 'supabase') {
      return 'supabase';
    }

    if (explicitProvider === 'local') {
      return 'local';
    }

    // Auto-select Supabase in dev/test only if both URL and service-role key are configured
    if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return 'supabase';
    }

    return 'local';
  }

  private getSupabaseConfig() {
    const url = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
    const bucket = process.env.SUPABASE_STORAGE_BUCKET || 'health-locker';
    const signedUrlExpiry = parseInt(process.env.SUPABASE_SIGNED_URL_EXPIRY_SECONDS || '60', 10) || 60;

    if (!url || !serviceRoleKey) {
      throw new InternalServerErrorException(
        'Supabase Storage is not configured. SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required on the backend.',
      );
    }

    return { url, serviceRoleKey, bucket, signedUrlExpiry };
  }

  validateFile(file: UploadedFilePayload) {
    if (!file || !file.buffer) {
      throw new BadRequestException('No file payload attached');
    }

    if (file.size > this.maxSizeBytes) {
      throw new BadRequestException('File size exceeds maximum allowed threshold of 10 MB');
    }

    if (!this.allowedMimeTypes.includes(file.mimetype)) {
      throw new BadRequestException(`File format ${file.mimetype} is not permitted`);
    }
  }

  /**
   * Validate storageKey against path traversal, null bytes, and arbitrary paths.
   */
  validateStorageKey(storageKey: string): string {
    if (
      !storageKey ||
      typeof storageKey !== 'string' ||
      storageKey.includes('..') ||
      storageKey.includes('\\') ||
      storageKey.includes('\0') ||
      storageKey.startsWith('/') ||
      storageKey.includes('//') ||
      storageKey.includes('?') ||
      storageKey.includes('#')
    ) {
      throw new BadRequestException('Security Violation: Path traversal attack detected in document storage key');
    }

    // Allow canonical Supabase object key format: health-locker/<patientId>/<uuid>-<sanitizedFilename>
    const supabaseKeyPattern = /^health-locker\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9_.-]+$/;
    // Allow legacy local UUID filename format: <uuid>.<ext>
    const legacyKeyPattern = /^[a-zA-Z0-9_.-]+$/;

    if (!supabaseKeyPattern.test(storageKey) && !legacyKeyPattern.test(storageKey)) {
      throw new BadRequestException('Security Violation: Invalid document storage key format');
    }

    return storageKey;
  }

  private assertNotLocalInProduction() {
    const env = (process.env.NODE_ENV || 'development').toLowerCase();
    if (env === 'production' || env === 'pilot') {
      throw new InternalServerErrorException(
        'Security Violation: Local filesystem storage cannot be used in production or pilot environments.',
      );
    }
  }

  async saveFile(
    file: UploadedFilePayload,
    patientId: string = 'unassigned',
  ): Promise<{ storageKey: string; fileName: string }> {
    this.validateFile(file);

    const sanitizedOriginalName = path
      .basename(file.originalname)
      .replace(/[^a-zA-Z0-9_.-]/g, '_');
    const safePatientId = (patientId || 'unassigned').replace(/[^a-zA-Z0-9_-]/g, '') || 'unassigned';
    const ext = path.extname(sanitizedOriginalName) || '.bin';
    const baseName = path.basename(sanitizedOriginalName, ext).slice(0, 64) || 'document';
    const uniqueObjectName = `${randomUUID()}-${baseName}${ext}`;

    const provider = this.getStorageProvider();

    if (provider === 'supabase') {
      const storageKey = `health-locker/${safePatientId}/${uniqueObjectName}`;
      this.validateStorageKey(storageKey);

      const { url, serviceRoleKey, bucket } = this.getSupabaseConfig();
      const uploadUrl = `${url}/storage/v1/object/${encodeURIComponent(bucket)}/${storageKey
        .split('/')
        .map(encodeURIComponent)
        .join('/')}`;

      let response: Response;
      try {
        response = await fetch(uploadUrl, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${serviceRoleKey}`,
            apikey: serviceRoleKey,
            'Content-Type': file.mimetype,
            'x-upsert': 'false',
          },
          body: new Uint8Array(file.buffer),
        });
      } catch (err: any) {
        this.logger.error(`Supabase Storage upload network failure: ${err?.message || 'Unknown error'}`);
        throw new InternalServerErrorException('Failed to upload document to durable cloud storage');
      }

      if (!response.ok) {
        this.logger.error(`Supabase Storage upload failed with HTTP ${response.status}`);
        throw new InternalServerErrorException(
          `Durable cloud storage rejected document upload (status ${response.status})`,
        );
      }

      return {
        storageKey,
        fileName: sanitizedOriginalName,
      };
    }

    // Explicit development/test-only local fallback
    this.assertNotLocalInProduction();

    const localStorageKey = `${randomUUID()}${ext}`;
    const destinationPath = path.resolve(this.storageDir, localStorageKey);

    if (!destinationPath.startsWith(this.storageDir)) {
      throw new BadRequestException('Security Violation: Invalid file storage path traversal attempt detected');
    }

    await fs.promises.writeFile(destinationPath, file.buffer);

    return {
      storageKey: localStorageKey,
      fileName: sanitizedOriginalName,
    };
  }

  /**
   * Generate a short-lived signed URL for a private Supabase Storage object.
   * Never exposes SUPABASE_SERVICE_ROLE_KEY to callers.
   */
  async createSignedUrl(storageKey: string, expiresInSeconds?: number): Promise<string> {
    const safeKey = this.validateStorageKey(storageKey);
    const { url, serviceRoleKey, bucket, signedUrlExpiry } = this.getSupabaseConfig();
    const expiry = expiresInSeconds && expiresInSeconds > 0 ? Math.min(expiresInSeconds, 300) : signedUrlExpiry;

    const signEndpoint = `${url}/storage/v1/object/sign/${encodeURIComponent(bucket)}/${safeKey
      .split('/')
      .map(encodeURIComponent)
      .join('/')}`;

    let response: Response;
    try {
      response = await fetch(signEndpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${serviceRoleKey}`,
          apikey: serviceRoleKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ expiresIn: expiry }),
      });
    } catch (err: any) {
      this.logger.error(`Supabase signed URL generation failed: ${err?.message || 'Unknown error'}`);
      throw new InternalServerErrorException('Failed to generate secure document access URL');
    }

    if (response.status === 404 || response.status === 400) {
      const errBody = await response.json().catch(() => ({}));
      if (String(errBody?.error || errBody?.message || '').toLowerCase().includes('not found')) {
        throw new NotFoundException('Requested medical document file not found in private cloud storage');
      }
    }

    if (!response.ok) {
      throw new InternalServerErrorException(
        `Failed to generate signed URL from private storage (status ${response.status})`,
      );
    }

    const data: any = await response.json();
    const signedPath: string = data?.signedURL || data?.signedUrl || '';
    if (!signedPath) {
      throw new InternalServerErrorException('Storage provider did not return a signed URL');
    }

    if (signedPath.startsWith('http://') || signedPath.startsWith('https://')) {
      return signedPath;
    }

    const normalizedPath = signedPath.startsWith('/storage/v1')
      ? signedPath
      : `/storage/v1${signedPath.startsWith('/') ? '' : '/'}${signedPath}`;

    return `${url}${normalizedPath}`;
  }

  /**
   * Synchronous local stream retrieval (retained for development/test compatibility).
   */
  getFileStream(storageKey: string): fs.ReadStream {
    this.assertNotLocalInProduction();

    if (!storageKey || storageKey.includes('..') || storageKey.includes('/') || storageKey.includes('\\')) {
      throw new BadRequestException('Security Violation: Path traversal attack detected in document storage key');
    }

    const safeKey = path.basename(storageKey);
    const filePath = path.resolve(this.storageDir, safeKey);

    if (!filePath.startsWith(this.storageDir) || !fs.existsSync(filePath)) {
      throw new NotFoundException('Requested medical document file not found on private storage');
    }

    return fs.createReadStream(filePath);
  }

  /**
   * Production-safe async stream retrieval supporting both Supabase Storage (private bucket)
   * and development-only local filesystem fallback.
   */
  async getObjectStream(storageKey: string): Promise<Readable> {
    const safeKey = this.validateStorageKey(storageKey);
    const provider = this.getStorageProvider();

    if (provider === 'supabase') {
      const { url, serviceRoleKey, bucket } = this.getSupabaseConfig();
      const objectUrl = `${url}/storage/v1/object/${encodeURIComponent(bucket)}/${safeKey
        .split('/')
        .map(encodeURIComponent)
        .join('/')}`;

      let response: Response;
      try {
        response = await fetch(objectUrl, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${serviceRoleKey}`,
            apikey: serviceRoleKey,
          },
        });
      } catch (err: any) {
        this.logger.error(`Supabase Storage download network failure: ${err?.message || 'Unknown error'}`);
        throw new InternalServerErrorException('Failed to retrieve document from durable cloud storage');
      }

      if (response.status === 404 || response.status === 400) {
        throw new NotFoundException('Requested medical document file not found in private cloud storage');
      }

      if (!response.ok) {
        this.logger.error(`Supabase Storage download failed with HTTP ${response.status}`);
        throw new InternalServerErrorException(
          `Durable cloud storage failed to serve document (status ${response.status})`,
        );
      }

      const arrayBuffer = await response.arrayBuffer();
      return Readable.from(Buffer.from(arrayBuffer));
    }

    return this.getFileStream(safeKey);
  }
}
