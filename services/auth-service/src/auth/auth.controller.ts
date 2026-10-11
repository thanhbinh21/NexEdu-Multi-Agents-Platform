import { Body, Controller, Get, HttpCode, Patch, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuthGuard, TraceId } from '@lms/nestjs-common';
import { googleOAuthPkceCookieName, normalizeGoogleOAuthOrigin } from '@lms/types';
import { AuthService } from './auth.service';
import { CurrentAccountGuard } from './current-account.guard';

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
    @Res() res: Response,
    @TraceId() traceId: string,
  ): Promise<void> {
    const start = await this.authService.startGoogleAuthorization({ intent: 'LOGIN', origin: normalizeGoogleOAuthOrigin(origin), returnTo, traceId });
    this.setGooglePkceCookie(res, start.pkceCookieName, start.codeVerifier);
    res.redirect(302, start.authorizationUrl);
  }

  @Get('google/capabilities')
  googleCapabilities(@TraceId() traceId: string) {
    return this.authService.googleOAuthCapabilities(traceId);
  }

  @Get('google/link')
  @UseGuards(AuthGuard, CurrentAccountGuard)
  async startGoogleLink(
    @Req() req: Request,
    @Query('returnTo') returnTo: string | undefined,
    @Res() res: Response,
    @TraceId() traceId: string,
  ): Promise<void> {
    const userId = (req as Request & { userId?: string }).userId;
    const start = await this.authService.startGoogleAuthorization({ intent: 'LINK', userId, returnTo, traceId });
    this.setGooglePkceCookie(res, start.pkceCookieName, start.codeVerifier);
    res.redirect(302, start.authorizationUrl);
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
      res.redirect(302, await this.authService.googleCallbackFailureRedirect(error ? 'cancelled' : 'callback_failed', state));
      return;
    }

    try {
      const result = await this.authService.completeGoogleCallback({ code, state, codeVerifier, traceId });
      res.redirect(302, result.redirectUrl);
    } catch {
      // Do not forward provider details or tokens through the browser redirect.
      res.redirect(302, await this.authService.googleCallbackFailureRedirect('callback_failed', state));
    }
  }

  @Post('google/exchange')
  @HttpCode(200)
  async exchangeGoogleHandoff(@Body() body: { handoff?: string }, @TraceId() traceId: string) {
    return this.authService.exchangeGoogleHandoff({ handoff: body?.handoff || '', traceId });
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
