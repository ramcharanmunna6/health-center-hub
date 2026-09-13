import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { TimelineService } from './timeline.service';
import { TimelineFilterQuery, TimelineEvent } from './timeline.types';

@Controller('v1/timeline')
@UseGuards(JwtAuthGuard)
export class TimelineController {
  constructor(private readonly timelineService: TimelineService) {}

  @Get()
  async getTimeline(@Req() req: any, @Query() query: TimelineFilterQuery): Promise<TimelineEvent[]> {
    return this.timelineService.getPatientTimeline(req.user, query);
  }
}
