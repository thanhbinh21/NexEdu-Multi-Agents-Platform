import { Body, Controller, HttpCode, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { TraceId } from '@lms/nestjs-common';
import { AuthService } from './auth.service';

@Controller()
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  async register(@Body() body: any, @TraceId() traceId: string) {
    return this.authService.register(body, traceId);
  }

  @Post('login')
  @HttpCode(200)
  async login(@Body() body: any, @TraceId() traceId: string) {
    return this.authService.login(body, traceId);
  }

  @Post('refresh')
  @HttpCode(200)
  async refresh(@Body() body: any, @TraceId() traceId: string) {
    return this.authService.refresh(body, traceId);
  }

  @Post('logout')
  @HttpCode(200)
  async logout(@Req() req: Request, @TraceId() traceId: string) {
    return this.authService.logout(req, traceId);
  }

  @Post('become-educator')
  async becomeEducator(@Req() req: Request, @TraceId() traceId: string) {
    return this.authService.becomeEducator(req, traceId);
  }

  @Post('forgot-password')
  @HttpCode(200)
  async forgotPassword(@Body() body: any, @TraceId() traceId: string) {
    return this.authService.requestPasswordReset(body, traceId);
  }

  @Post('reset-password')
  @HttpCode(200)
  async resetPassword(@Body() body: any, @TraceId() traceId: string) {
    return this.authService.confirmPasswordReset(body, traceId);
  }
}
