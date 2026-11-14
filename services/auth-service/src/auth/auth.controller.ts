import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuthGuard, TraceId } from '@lms/nestjs-common';
import { googleOAuthPkceCookieName, normalizeGoogleOAuthOrigin } from '@lms/types';
import { AuthService } from './auth.service';
import { CurrentAccountGuard } from './current-account.guard';

@Controller()
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  @HttpCode(202)
  async register(@Body() body: any, @Res({ passthrough: true }) res: Response, @TraceId() traceId: string) {
    const response = await this.authService.register(body, traceId);
    res.status(response.code);
    return response;
  }

  @Post('login')
  @HttpCode(200)
  async login(@Body() body: any, @Req() req: Request, @TraceId() traceId: string) {
    return this.authService.login(body, traceId, req);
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

  @Get('session')
  @UseGuards(AuthGuard, CurrentAccountGuard)
  async getSession(@Req() req: Request, @TraceId() traceId: string) {
    return this.authService.getSession(req, traceId);
  }

  @Get('security')
  @UseGuards(AuthGuard, CurrentAccountGuard)
  async getSecurityState(@Req() req: Request, @TraceId() traceId: string) {
    return this.authService.getSecurityState(req, traceId);
  }

  @Get('sessions')
  @UseGuards(AuthGuard, CurrentAccountGuard)
  async listSessions(@Req() req: Request, @Query('cursor') cursor: string | undefined, @Query('limit') limit: string | undefined, @TraceId() traceId: string) {
    return this.authService.listSessions(req, { cursor, limit }, traceId);
  }

  @Post('sessions/:id/revoke')
  @HttpCode(200)
  @UseGuards(AuthGuard, CurrentAccountGuard)
  async revokeSession(@Param('id') id: string, @Req() req: Request, @Body() body: { reauthTicket?: string }, @TraceId() traceId: string) {
    return this.authService.revokeSession(req, id, body, traceId);
  }

  @Post('sessions/revoke-all')
  @HttpCode(200)
  @UseGuards(AuthGuard, CurrentAccountGuard)
  async revokeAllSessions(@Req() req: Request, @Body() body: { reauthTicket?: string }, @TraceId() traceId: string) {
    return this.authService.revokeAllSessions(req, body, traceId);
  }

  @Get('security/history')
  @UseGuards(AuthGuard, CurrentAccountGuard)
  async getSecurityHistory(@Req() req: Request, @Query('cursor') cursor: string | undefined, @Query('limit') limit: string | undefined, @TraceId() traceId: string) {
    return this.authService.getSecurityHistory(req, { cursor, limit }, traceId);
  }

  @Post('email/verification')
  @UseGuards(AuthGuard, CurrentAccountGuard)
  async startEmailVerification(@Req() req: Request, @Res({ passthrough: true }) res: Response, @TraceId() traceId: string) {
    const response = await this.authService.startEmailVerification(req, traceId);
    res.status(response.code);
    return response;
  }

  @Post('email/verify')
  @HttpCode(200)
  async verifyEmail(@Body() body: any, @Req() req: Request, @TraceId() traceId: string) {
    return this.authService.verifyEmail(body, req, traceId);
  }

  @Post('email/resend')
  @HttpCode(200)
  async resendEmail(@Body() body: any, @Req() req: Request, @TraceId() traceId: string) {
    return this.authService.resendEmail(body, req, traceId);
  }

  @Post('password/setup')
  @HttpCode(200)
  @UseGuards(AuthGuard, CurrentAccountGuard)
  async setupPassword(@Req() req: Request, @TraceId() traceId: string) {
    return this.authService.setupPassword(req, traceId);
  }

  @Post('password/change')
  @HttpCode(200)
  @UseGuards(AuthGuard, CurrentAccountGuard)
  async changePassword(@Req() req: Request, @Body() body: any, @TraceId() traceId: string) {
    return this.authService.changePassword(req, body, traceId);
  }

  @Post('reauthenticate')
  @HttpCode(200)
  @UseGuards(AuthGuard, CurrentAccountGuard)
  async reauthenticate(@Req() req: Request, @Body() body: any, @TraceId() traceId: string) {
    return this.authService.reauthenticate(req, body, traceId);
  }

  @Post('become-educator')
  async becomeEducator(@Req() req: Request, @TraceId() traceId: string) {
    return this.authService.becomeEducator(req, traceId);
  }

  @Patch('profile/avatar')
  @UseGuards(AuthGuard, CurrentAccountGuard)
  async updateAvatar(@Req() req: Request, @Body() body: { avatarUrl?: string | null }, @TraceId() traceId: string) {
    return this.authService.updateAvatar(req, body, traceId);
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

  @Get('google')
  async startGoogleLogin(
    @Query('returnTo') returnTo: string | undefined,
    @Query('origin') origin: unknown,
    @Query('rememberMe') rememberMe: string | undefined,
    @Res() res: Response,
    @TraceId() traceId: string,
  ): Promise<void> {
    const start = await this.authService.startGoogleAuthorization({ intent: 'LOGIN', origin: normalizeGoogleOAuthOrigin(origin), returnTo, rememberMe: rememberMe === 'true', traceId });
    this.setGooglePkceCookie(res, start.pkceCookieName, start.codeVerifier);
    res.redirect(302, start.authorizationUrl);
  }

  @Get('google/capabilities')
  googleCapabilities(@TraceId() traceId: string) {
    return this.authService.googleOAuthCapabilities(traceId);
  }

  @Get('google/link')
  async rejectLegacyGoogleLink(@TraceId() traceId: string) {
    return this.authService.rejectLegacyGoogleLink(traceId);
  }

  @Post('google/link')
  @HttpCode(200)
  @UseGuards(AuthGuard, CurrentAccountGuard)
  async startGoogleLink(@Req() req: Request, @Body() body: any, @TraceId() traceId: string) {
    return this.authService.startGoogleLink(req, body, traceId);
  }

  @Post('google/reauth')
  @HttpCode(200)
  @UseGuards(AuthGuard, CurrentAccountGuard)
  async startGoogleReauthentication(@Req() req: Request, @Body() body: any, @TraceId() traceId: string) {
    return this.authService.startGoogleReauthentication(req, body, traceId);
  }

  @Get('google/callback')
  async completeGoogleCallback(
    @Req() req: Request,
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') error: string | undefined,
    @Res() res: Response,
    @TraceId() traceId: string,
  ): Promise<void> {
    const pkceCookieName = googleOAuthPkceCookieName(state);
    const codeVerifier = pkceCookieName ? this.readCookie(req, pkceCookieName) : null;
    this.clearGooglePkceCookie(res, pkceCookieName);
    if (error || !code || !state || !codeVerifier) {
      res.redirect(302, await this.authService.googleCallbackFailureRedirect(error ? 'cancelled' : 'callback_failed', state, traceId));
      return;
    }

    try {
      const result = await this.authService.completeGoogleCallback({ code, state, codeVerifier, traceId });
      res.redirect(302, result.redirectUrl);
    } catch {
      // Do not forward provider details or tokens through the browser redirect.
      res.redirect(302, await this.authService.googleCallbackFailureRedirect('callback_failed', state, traceId));
    }
  }

  @Post('google/exchange')
  @HttpCode(200)
  async exchangeGoogleHandoff(@Body() body: { handoff?: string }, @Req() req: Request, @TraceId() traceId: string) {
    return this.authService.exchangeGoogleHandoff({ handoff: body?.handoff || '', req, traceId });
  }

  private setGooglePkceCookie(res: Response, name: string, codeVerifier: string): void {
    const sharedDomain = process.env.AUTH_COOKIE_DOMAIN;
    res.cookie(name, codeVerifier, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/auth/google',
      maxAge: 10 * 60 * 1000,
      ...(sharedDomain ? { domain: sharedDomain } : {}),
    });
  }

  private clearGooglePkceCookie(res: Response, name: string | null): void {
    if (!name) return;
    const sharedDomain = process.env.AUTH_COOKIE_DOMAIN;
    const scopes = [undefined, ...(sharedDomain ? [sharedDomain] : [])];
    for (const path of ['/auth/google', '/']) {
      for (const domain of scopes) {
        res.clearCookie(name, {
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'lax',
          path,
          ...(domain ? { domain } : {}),
        });
      }
    }
  }

  private readCookie(req: Request, name: string): string | null {
    const raw = req.headers.cookie;
    if (!raw) return null;
    const value = raw.split(';').map((part) => part.trim()).find((part) => part.startsWith(`${name}=`));
    if (!value) return null;
    try {
      return decodeURIComponent(value.slice(name.length + 1)) || null;
    } catch {
      return null;
    }
  }
}
