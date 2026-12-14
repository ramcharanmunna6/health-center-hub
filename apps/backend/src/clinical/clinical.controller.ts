import { Controller, Get, Query, Req, UseGuards, ForbiddenException, NotFoundException } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { MedicationSafetyService } from './medication-safety.service';
import { DuplicateTestService } from './duplicate-test.service';
import { MedicationSafetyAlert, DuplicateTestAlert, ClinicalSafetySummary } from './clinical.types';
import { PrismaService } from '../prisma/prisma.service';
import { UserRole } from '../common/enums/user-role.enum';

@Controller('v1/clinical')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.PATIENT, UserRole.DOCTOR, UserRole.CAREGIVER)
export class ClinicalController {
  constructor(
    private readonly medicationSafetyService: MedicationSafetyService,
    private readonly duplicateTestService: DuplicateTestService,
    private readonly prisma: PrismaService,
  ) {}

  @Get('medication-safety')
  async getMedicationSafety(@Req() req: any, @Query('patientId') patientId?: string): Promise<MedicationSafetyAlert[]> {
    const targetPatientId = await this.resolveTargetPatientId(req.user, patientId);
    return this.medicationSafetyService.checkMedicationSafety(req.user, targetPatientId);
  }

  @Get('duplicate-tests')
  async getDuplicateTests(
    @Req() req: any,
    @Query('patientId') patientId?: string,
    @Query('timeframeDays') timeframeDays?: string,
  ): Promise<DuplicateTestAlert[]> {
    const targetPatientId = await this.resolveTargetPatientId(req.user, patientId);
    const days = timeframeDays ? parseInt(timeframeDays, 10) : 7;
    return this.duplicateTestService.checkDuplicateTests(req.user, targetPatientId, days);
  }

  @Get('safety-summary')
  async getSafetySummary(@Req() req: any, @Query('patientId') patientId?: string): Promise<ClinicalSafetySummary> {
    const targetPatientId = await this.resolveTargetPatientId(req.user, patientId);
    const [medicationAlerts, duplicateTestAlerts] = await Promise.all([
      this.medicationSafetyService.checkMedicationSafety(req.user, targetPatientId),
      this.duplicateTestService.checkDuplicateTests(req.user, targetPatientId, 7),
    ]);

    return {
      patientId: targetPatientId,
      medicationAlerts,
      duplicateTestAlerts,
      checkedAt: new Date(),
    };
  }

  private async resolveTargetPatientId(user: any, requestedPatientId?: string): Promise<string> {
    if (user.role === UserRole.PATIENT) {
      if (requestedPatientId) {
        return requestedPatientId;
      }
      const patient = await this.prisma.patient.findUnique({ where: { userId: user.id } });
      if (!patient) throw new NotFoundException('Patient profile not found');
      return patient.id;
    }

    if (!requestedPatientId) {
      throw new ForbiddenException('Target patientId query parameter is required for non-patient users');
    }

    return requestedPatientId;
  }
}
