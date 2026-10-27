export type GoogleSessionCookieOptions = {
  path: string;
  domain?: string;
  httpOnly: true;
  secure: boolean;
  sameSite: 'lax';
  maxAge?: number;
};

export type GoogleSessionCookieInstruction = {
  name: string;
  value: string;
  options: GoogleSessionCookieOptions;
};

export function buildGoogleSessionCookieInstructions(params: {
  /** Legacy Domain scope to expire; newly issued auth cookies remain host-only. */
  domain?: string;
  secure: boolean;
  cookies: Array<{ name: string; value: string; maxAge?: number; path?: string }>;
}): GoogleSessionCookieInstruction[] {
  const sameSite = 'lax' as const;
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
    .filter(({ value, maxAge }) => value.length > 0 && (maxAge === undefined || maxAge > 0))
    .map(({ name, value, maxAge, path = '/' }) => ({
      name,
      value,
      options: {
        path,
        httpOnly: true as const,
        secure: params.secure,
        sameSite,
        ...(maxAge === undefined ? {} : { maxAge }),
      },
    }));

  return [...clearInstructions, ...writeInstructions];
}

export function buildGoogleSessionCookieHeaders(params: {
  domain?: string;
  secure: boolean;
  cookies: Array<{ name: string; value: string; maxAge?: number; path?: string }>;
}): string[] {
  return buildGoogleSessionCookieInstructions(params).map(({ name, value, options }) => {
    if (!/^[A-Za-z0-9_-]+$/.test(name)) throw new Error('Invalid session cookie name');
    const attributes = [
      `Path=${options.path}`,
      ...(options.domain ? [`Domain=${options.domain}`] : []),
      ...(options.maxAge === undefined ? [] : [`Max-Age=${options.maxAge}`]),
      ...(options.maxAge === 0 ? ['Expires=Thu, 01 Jan 1970 00:00:00 GMT'] : []),
      'HttpOnly',
      ...(options.secure ? ['Secure'] : []),
      'SameSite=Lax',
    ];
    return `${name}=${encodeURIComponent(value)}; ${attributes.join('; ')}`;
  });
}
