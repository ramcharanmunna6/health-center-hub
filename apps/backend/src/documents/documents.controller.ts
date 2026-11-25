import {
  Controller,
  Get,
  Post,
  Param,
  UseGuards,
  Request,
  UseInterceptors,
  UploadedFile,
  Body,
  Res,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiConsumes } from '@nestjs/swagger';
import { Response } from 'express';
import { DocumentsService } from './documents.service';
import { UploadedFilePayload } from './file-storage.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { UserRole } from '../common/enums/user-role.enum';

@ApiTags('Documents (Health Locker)')
@Controller('v1/documents')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class DocumentsController {
  constructor(private documentsService: DocumentsService) {}

  @Post('upload')
  @Roles(UserRole.PATIENT)
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload a demo healthcare document to private storage (Patient only)' })
  async uploadFile(
    @Request() req: any,
    @UploadedFile() file: UploadedFilePayload,
    @Body('category') category?: string,
    @Body('title') title?: string,
  ) {
    return this.documentsService.uploadDocument(req.user, file, category, title);
  }

  @Get()
  @Roles(UserRole.PATIENT, UserRole.DOCTOR)
  @ApiOperation({ summary: 'List uploaded healthcare documents for patient or doctor' })
  async findAll(@Request() req: any) {
    return this.documentsService.findAllForUser(req.user);
  }

  @Get(':id/download')
  @Roles(UserRole.PATIENT, UserRole.DOCTOR)
  @ApiOperation({ summary: 'Securely stream and download document file by ID' })
  async downloadFile(@Param('id') id: string, @Request() req: any, @Res() res: Response) {
    const { document, fileStream } = await this.documentsService.getDownloadStream(id, req.user);
    const safeFileName = (document.fileName || 'document').replace(/[^a-zA-Z0-9_.-]/g, '_');

    res.set({
      'Content-Type': document.mimeType,
      'Content-Disposition': `inline; filename="${safeFileName}"`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    });

    fileStream.pipe(res);
  }
}
