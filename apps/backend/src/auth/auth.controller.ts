import {
  Controller,
  Post,
  Get,
  Body,
  UseGuards,
  Request,
  Res,
  HttpCode,
  HttpStatus,
  SetMetadata,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { Response } from 'express';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { ForgotPasswordDto, ResetPasswordDto } from './dto/password-reset.dto';
import { JwtAuthGuard } from './jwt-auth.guard';
import { setAuthCookie, clearAuthCookie } from './auth-cookie.util';
import { RateLimiterGuard, RATE_LIMIT_KEY } from '../common/guards/rate-limiter.guard';

@ApiTags('Authentication')
@Controller('v1/auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  @Post('register')
  @UseGuards(RateLimiterGuard)
  @SetMetadata(RATE_LIMIT_KEY, { maxRequests: 5, windowMs: 60 * 1000 })
  @ApiOperation({ summary: 'Register a new Patient, Doctor, Hospital Staff, or Admin' })
  @ApiResponse({ status: 201, description: 'User registered successfully; HttpOnly session cookie set' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 409, description: 'Email already registered' })
  async register(@Body() dto: RegisterDto, @Res({ passthrough: true }) res: Response) {
    const result = await this.authService.register(dto);
    const token = this.authService.issueSessionToken(result.user);
    setAuthCookie(res, token);
    return result;
  }

  @Post('login')
  @UseGuards(RateLimiterGuard)
  @SetMetadata(RATE_LIMIT_KEY, { maxRequests: 10, windowMs: 60 * 1000 })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Authenticate user and set HttpOnly session cookie' })
  @ApiResponse({ status: 200, description: 'Login successful; HttpOnly session cookie set' })
  @ApiResponse({ status: 401, description: 'Invalid credentials' })
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response) {
    const result = await this.authService.login(dto);
    const token = this.authService.issueSessionToken(result.user);
    setAuthCookie(res, token);
    return result;
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get current authenticated user details and profile' })
  @ApiResponse({ status: 200, description: 'Authenticated user profile details' })
  @ApiResponse({ status: 401, description: 'Unauthorized session' })
  async getProfile(@Request() req: any) {
    return this.authService.getProfile(req.user.id);
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Clear HttpOnly session cookie and log out' })
  @ApiResponse({ status: 200, description: 'Logged out successfully' })
  async logout(@Res({ passthrough: true }) res: Response) {
    clearAuthCookie(res);
    return { message: 'Logged out successfully' };
  }

  @Post('forgot-password')
  @UseGuards(RateLimiterGuard)
  @SetMetadata(RATE_LIMIT_KEY, { maxRequests: 5, windowMs: 60 * 1000 })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Request password reset link via email (account-enumeration protected)' })
  async forgotPassword(@Body() body: ForgotPasswordDto) {
    return this.authService.requestPasswordReset(body.email);
  }

  @Post('reset-password')
  @UseGuards(RateLimiterGuard)
  @SetMetadata(RATE_LIMIT_KEY, { maxRequests: 5, windowMs: 60 * 1000 })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reset user password using single-use short-lived reset token' })
  async resetPassword(@Body() body: ResetPasswordDto) {
    return this.authService.resetPassword(body.token, body.newPassword);
  }
}
