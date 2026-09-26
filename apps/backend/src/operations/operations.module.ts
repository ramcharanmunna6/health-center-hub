import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuditModule } from '../audit/audit.module';
import { OperationsController } from './operations.controller';
import { OperationsService } from './operations.service';
import { HospitalOperationsController } from './hospital-operations.controller';
import { HospitalOperationsService } from './hospital-operations.service';

@Module({
  imports: [PrismaModule, AuditModule],
  controllers: [OperationsController, HospitalOperationsController],
  providers: [OperationsService, HospitalOperationsService],
  exports: [OperationsService, HospitalOperationsService],
})
export class OperationsModule {}
