import { Body, Controller, Get, HttpCode, Patch, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuthGuard, TraceId } from '@lms/nestjs-common';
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

  @Patch('profile/avatar')
  @UseGuards(AuthGuard)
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
    @Res() res: Response,
    @TraceId() traceId: string,
  ): Promise<void> {
    const start = await this.authService.startGoogleAuthorization({ intent: 'LOGIN', returnTo, traceId });
    this.setGooglePkceCookie(res, start.codeVerifier);
    res.redirect(302, start.authorizationUrl);
  }

  @Get('google/link')
  @UseGuards(AuthGuard)
  async startGoogleLink(
    @Req() req: Request,
    @Query('returnTo') returnTo: string | undefined,
    @Res() res: Response,
    @TraceId() traceId: string,
  ): Promise<void> {
    const userId = (req as Request & { userId?: string }).userId;
    const start = await this.authService.startGoogleAuthorization({ intent: 'LINK', userId, returnTo, traceId });
    this.setGooglePkceCookie(res, start.codeVerifier);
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
    const codeVerifier = this.readCookie(req, 'oauth_google_pkce');
    this.clearGooglePkceCookie(res);
    if (error || !code || !state || !codeVerifier) {
      res.redirect(302, this.authService.googleFailureRedirect(error ? 'cancelled' : 'callback_failed'));
      return;
    }

    try {
      const result = await this.authService.completeGoogleCallback({ code, state, codeVerifier, traceId });
      res.redirect(302, result.redirectUrl);
    } catch {
      // Do not forward provider details or tokens through the browser redirect.
      res.redirect(302, this.authService.googleFailureRedirect('callback_failed'));
    }
  }

  @Post('google/exchange')
  @HttpCode(200)
  async exchangeGoogleHandoff(@Body() body: { handoff?: string }, @TraceId() traceId: string) {
    return this.authService.exchangeGoogleHandoff({ handoff: body?.handoff || '', traceId });
  }

  private setGooglePkceCookie(res: Response, codeVerifier: string): void {
    res.cookie('oauth_google_pkce', codeVerifier, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/auth/google',
      maxAge: 10 * 60 * 1000,
    });
  }

  private clearGooglePkceCookie(res: Response): void {
    res.clearCookie('oauth_google_pkce', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/auth/google',
    });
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
