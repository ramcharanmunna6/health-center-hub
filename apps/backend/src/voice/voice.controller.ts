import { Controller, Post, Body, UseGuards, Request } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { VoiceService } from './voice.service';
import { VoiceCommandDto } from './dto/voice-command.dto';
import { VoiceConfirmDto } from './dto/voice-confirm.dto';

@ApiTags('Voice & Accessibility')
@Controller('v1/voice')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class VoiceController {
  constructor(private readonly voiceService: VoiceService) {}

  @Post('command')
  @ApiOperation({ summary: 'Parse and execute or stage a natural voice command' })
  async processCommand(@Request() req: any, @Body() dto: VoiceCommandDto) {
    return this.voiceService.processCommand(req.user, dto.transcript, dto.language, dto.useDemoProvider, dto.privacyMode);
  }

  @Post('confirm')
  @ApiOperation({ summary: 'Confirm and execute a staged sensitive voice action' })
  async confirmCommand(@Request() req: any, @Body() dto: VoiceConfirmDto) {
    return this.voiceService.confirmCommand(req.user, dto.confirmationToken);
  }
}
