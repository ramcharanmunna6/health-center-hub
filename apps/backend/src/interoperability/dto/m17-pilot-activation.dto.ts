import { IsString, IsNotEmpty, IsOptional, IsIn } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class RecordApprovalDto {
  @ApiProperty({ description: 'Hospital ID' })
  @IsString()
  @IsNotEmpty()
  hospitalId!: string;

  @ApiProperty({ description: 'Approval Gate Key', enum: ['EXECUTIVE_SPONSOR', 'LEGAL_DSA_DPA', 'DPO_PRIVACY', 'CLINICAL_GOVERNANCE', 'DBA_BACKUP_RECOVERY'] })
  @IsString()
  @IsIn(['EXECUTIVE_SPONSOR', 'LEGAL_DSA_DPA', 'DPO_PRIVACY', 'CLINICAL_GOVERNANCE', 'DBA_BACKUP_RECOVERY'])
  gateKey!: 'EXECUTIVE_SPONSOR' | 'LEGAL_DSA_DPA' | 'DPO_PRIVACY' | 'CLINICAL_GOVERNANCE' | 'DBA_BACKUP_RECOVERY';

  @ApiProperty({ description: 'Approval Status', enum: ['APPROVED', 'PENDING', 'REJECTED', 'EXPIRED', 'NOT_VERIFIED'] })
  @IsString()
  @IsIn(['APPROVED', 'PENDING', 'REJECTED', 'EXPIRED', 'NOT_VERIFIED'])
  status!: 'APPROVED' | 'PENDING' | 'REJECTED' | 'EXPIRED' | 'NOT_VERIFIED';

  @ApiPropertyOptional({ description: 'Approver Name' })
  @IsString()
  @IsOptional()
  approverName?: string;

  @ApiPropertyOptional({ description: 'Approver Role' })
  @IsString()
  @IsOptional()
  approverRole?: string;

  @ApiPropertyOptional({ description: 'Evidence Reference Document' })
  @IsString()
  @IsOptional()
  evidenceReference?: string;

  @ApiPropertyOptional({ description: 'Notes' })
  @IsString()
  @IsOptional()
  notes?: string;
}

export class ActivateFirstPatientDto {
  @ApiProperty({ description: 'Hospital ID' })
  @IsString()
  @IsNotEmpty()
  hospitalId!: string;

  @ApiProperty({ description: 'Integration ID' })
  @IsString()
  @IsNotEmpty()
  integrationId!: string;
}

export class DeactivatePilotDto {
  @ApiProperty({ description: 'Hospital ID' })
  @IsString()
  @IsNotEmpty()
  hospitalId!: string;

  @ApiProperty({ description: 'Integration ID' })
  @IsString()
  @IsNotEmpty()
  integrationId!: string;

  @ApiPropertyOptional({ description: 'Reason for deactivation/rollback' })
  @IsString()
  @IsOptional()
  reason?: string;
}
