import { Controller, Get, Post, Param, Body, UseGuards, Req } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { UserRole } from '../common/enums/user-role.enum';
import { HospitalsService } from './hospitals.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

@ApiTags('Hospitals')
@Controller('v1/hospitals')
export class HospitalsController {
  constructor(private hospitalsService: HospitalsService) {}

  @Get()
  @ApiOperation({ summary: 'List active healthcare hospitals' })
  async getHospitals() {
    return this.hospitalsService.findAll();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get hospital details by ID' })
  async getHospitalById(@Param('id') id: string) {
    return this.hospitalsService.findOne(id);
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.HOSPITAL_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Register a new hospital (Hospital Admin only)' })
  async createHospital(@Body() body: { name: string; code: string; address: string; phone: string; email: string }) {
    return this.hospitalsService.create(body);
  }

  @Post(':id/verify')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.HOSPITAL_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Submit hospital for pilot verification review' })
  async submitVerification(@Param('id') id: string, @Body() body: { notes?: string }) {
    return this.hospitalsService.submitVerification(id, body?.notes);
  }

  @Post(':id/review-verification')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.HOSPITAL_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Review hospital pilot verification status (Platform Admin only)' })
  async reviewVerification(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { status: 'APPROVED' | 'REJECTED' | 'SUSPENDED'; notes?: string },
  ) {
    return this.hospitalsService.reviewVerification(req.user.id, id, body.status, body.notes);
  }

  @Get(':id/verification')
  @ApiOperation({ summary: 'Get hospital pilot verification status' })
  async getVerificationStatus(@Param('id') id: string) {
    return this.hospitalsService.getVerificationStatus(id);
  }
}
