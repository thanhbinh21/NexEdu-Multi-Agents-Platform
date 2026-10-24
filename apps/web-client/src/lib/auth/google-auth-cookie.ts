export type GoogleSessionCookieOptions = {
  path: string;
  domain?: string;
  httpOnly: true;
  secure: boolean;
  sameSite: 'lax' | 'none';
  maxAge: number;
};

export type GoogleSessionCookieInstruction = {
  name: string;
  value: string;
  options: GoogleSessionCookieOptions;
};

export function buildGoogleSessionCookieInstructions(params: {
  domain?: string;
  secure: boolean;
  cookies: Array<{ name: string; value: string; maxAge: number; path?: string }>;
}): GoogleSessionCookieInstruction[] {
  const sameSite: 'lax' | 'none' = params.secure ? 'none' : 'lax';
  const expire = (name: string, path: string, domain?: string): GoogleSessionCookieInstruction => ({
    name,
    value: '',
    options: {
      path,
      ...(domain ? { domain } : {}),
      httpOnly: true,
      secure: params.secure,
      sameSite,
      maxAge: 0,
    },
  });
  const clearInstructions = params.cookies.flatMap(({ name, path = '/' }) => [
    expire(name, path),
    ...(params.domain ? [expire(name, path, params.domain)] : []),
  ]);
  const writeInstructions = params.cookies
    .filter(({ value, maxAge }) => value.length > 0 && maxAge > 0)
    .map(({ name, value, maxAge, path = '/' }) => ({
      name,
      value,
      options: {
        path,
        ...(params.domain ? { domain: params.domain } : {}),
        httpOnly: true as const,
        secure: params.secure,
        sameSite,
        maxAge,
      },
    }));

  return [...clearInstructions, ...writeInstructions];
}

export function buildGoogleSessionCookieHeaders(params: {
  domain?: string;
  secure: boolean;
  cookies: Array<{ name: string; value: string; maxAge: number; path?: string }>;
}): string[] {
  return buildGoogleSessionCookieInstructions(params).map(({ name, value, options }) => {
    if (!/^[A-Za-z0-9_-]+$/.test(name)) throw new Error('Invalid session cookie name');
    const attributes = [
      `Path=${options.path}`,
      ...(options.domain ? [`Domain=${options.domain}`] : []),
      `Max-Age=${options.maxAge}`,
      ...(options.maxAge === 0 ? ['Expires=Thu, 01 Jan 1970 00:00:00 GMT'] : []),
      'HttpOnly',
      ...(options.secure ? ['Secure'] : []),
      `SameSite=${options.sameSite === 'none' ? 'None' : 'Lax'}`,
    ];
    return `${name}=${encodeURIComponent(value)}; ${attributes.join('; ')}`;
  });
}
