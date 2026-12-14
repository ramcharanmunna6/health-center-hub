import {
  Controller,
  Post,
  Body,
  Res,
  Request,
  HttpCode,
  HttpStatus,
  UseGuards,
  SetMetadata,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Response } from 'express';
import { CaregiversService } from './caregivers.service';
import { ActivateCaregiverDto, ValidateCaregiverTokenDto } from './dto/activate-caregiver.dto';
import { AuthService } from '../auth/auth.service';
import { AUTH_COOKIE_NAME, setAuthCookie } from '../auth/auth-cookie.util';
import { RateLimiterGuard, RATE_LIMIT_KEY } from '../common/guards/rate-limiter.guard';

@Controller('v1/caregivers/invitations')
@UseGuards(RateLimiterGuard)
export class CaregiverOnboardingController {
  constructor(
    private readonly caregiversService: CaregiversService,
    private readonly authService: AuthService,
    private readonly jwtService: JwtService,
  ) {}

  @Post('validate')
  @HttpCode(HttpStatus.OK)
  @SetMetadata(RATE_LIMIT_KEY, { maxRequests: 15, windowMs: 60 * 1000 })
  async validateToken(@Body() dto: ValidateCaregiverTokenDto) {
    return this.caregiversService.validateInvitationToken(dto.token);
  }

  @Post('activate')
  @HttpCode(HttpStatus.OK)
  @SetMetadata(RATE_LIMIT_KEY, { maxRequests: 10, windowMs: 60 * 1000 })
  async activateInvitation(
    @Body() dto: ActivateCaregiverDto,
    @Request() req: any,
    @Res({ passthrough: true }) res: Response,
  ) {
    let authenticatedUser: any = null;
    const authHeader = req.headers?.authorization;
    const bearerToken =
      typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : null;
    const rawJwt = bearerToken || req.cookies?.[AUTH_COOKIE_NAME] || null;

    if (rawJwt) {
      try {
        const payload = this.jwtService.verify(rawJwt);
        authenticatedUser = {
          id: payload.sub,
          email: payload.email,
          role: payload.role,
        };
      } catch {
        authenticatedUser = null;
      }
    }

    const result = await this.caregiversService.activateInvitation(dto, authenticatedUser);
    if (!authenticatedUser || authenticatedUser.id !== result.user.id) {
      const sessionToken = this.authService.issueSessionToken(result.user);
      setAuthCookie(res, sessionToken);
    }
    return result;
  }
}
