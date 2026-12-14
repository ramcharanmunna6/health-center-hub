import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { UserRole } from '../common/enums/user-role.enum';
import { TimelineService } from './timeline.service';
import { TimelineFilterQuery, TimelineEvent } from './timeline.types';

@Controller('v1/timeline')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(
  UserRole.PATIENT,
  UserRole.CAREGIVER,
  UserRole.DOCTOR,
  UserRole.HOSPITAL_STAFF,
  UserRole.HOSPITAL_ADMIN,
)
export class TimelineController {
  constructor(private readonly timelineService: TimelineService) {}

  @Get()
  async getTimeline(@Req() req: any, @Query() query: TimelineFilterQuery): Promise<TimelineEvent[]> {
    return this.timelineService.getPatientTimeline(req.user, query);
  }
}
