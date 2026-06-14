import { Body, Controller, HttpCode, Patch, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuthGuard } from '../common/guards/auth.guard';
import { AdminGuard } from '../common/guards/admin.guard';
import { TraceId } from '../common/decorators/trace-id.decorator';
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
  @HttpCode(200)
  async becomeEducator(
    @Req() req: Request,
    @TraceId() traceId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const response = await this.authService.becomeEducator(req, traceId);
    if (response.data?.refreshToken) {
      res.setHeader('x-refresh-token', response.data.refreshToken);
    }
    return response;
  }

  @Patch('users/role')
  @UseGuards(AdminGuard)
  async updateRole(@Body() body: any, @TraceId() traceId: string) {
    return this.authService.updateRole(body, traceId);
  }
}
