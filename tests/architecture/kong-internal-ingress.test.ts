import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const kong = fs.readFileSync(path.join(process.cwd(), 'kong.yml'), 'utf8').replace(/\r\n/gu, '\n');
const publicPrefixes = ['auth', 'course', 'learning', 'payment', 'media', 'notification'] as const;
const protectedPrefixes = [
  ['auth', 'auth'], ['instructor', 'instructor'], ['course', 'course'], ['learning', 'learning'],
  ['payment', 'payment'], ['media', 'media'], ['notification', 'notification'],
] as const;
const credentialHeaders = ['x-internal-secret', 'x-internal-call', 'x-internal-token', 'x-service-auth', 'x-service-intent'] as const;

function routeBlock(name: string) {
  const marker = `      - name: ${name}\n`;
  const start = kong.indexOf(marker);
  if (start < 0) throw new Error(`Missing Kong route ${name}`);
  const siblings = [kong.indexOf('\n      - name: ', start + marker.length), kong.indexOf('\n  - name: ', start + marker.length), kong.indexOf('\nplugins:', start + marker.length)]
    .filter(index => index >= 0);
  return kong.slice(start, siblings.length ? Math.min(...siblings) : undefined);
}

function serviceBlock(name: string) {
  const marker = `  - name: ${name}\n`;
  const start = kong.indexOf(marker);
  if (start < 0) throw new Error(`Missing Kong service ${name}`);
  const end = kong.indexOf('\n  - name: ', start + marker.length);
  return kong.slice(start, end < 0 ? undefined : end);
}

describe('Kong public ingress trust boundary', () => {
  it.each(publicPrefixes)('strips internal credentials and blocks normalized /%s/internal paths', prefix => {
    const route = routeBlock(`${prefix}-public-route`);

    for (const header of credentialHeaders) expect(route).toContain(`- ${header}`);
    expect(route).toContain('ngx.unescape_uri(ngx.unescape_uri(kong.request.get_path())):gsub("/+", "/")');
    expect(route).toContain(`path == "/${prefix}/internal" or path:match("^/${prefix}/internal/")`);
    expect(route.indexOf(`path == "/${prefix}/internal"`)).toBeLessThan(route.indexOf('if method == "OPTIONS"'));
  });

  it.each(protectedPrefixes)('strips internal credentials and blocks normalized /%s/internal paths on authenticated routes', (routeName, prefix) => {
    const route = routeBlock(`${routeName}-protected-route`);

    expect(route).toContain('authorization:');
    expect(route).toContain('- name: jwt');
    for (const header of credentialHeaders) expect(route).toContain(`- ${header}`);
    expect(route).toContain('ngx.unescape_uri(ngx.unescape_uri(kong.request.get_path())):gsub("/+", "/")');
    expect(route).toContain(`path == "/${prefix}/internal" or path:match("^/${prefix}/internal/")`);
  });

  it('strips internal credentials from the exact auth session and upload-completion routes', () => {
    const authSession = serviceBlock('auth-session-service');
    for (const header of credentialHeaders) expect(authSession).toContain(header);
    expect(routeBlock('media-upload-completion-route')).toContain('plugins: *media-protected-plugins');
  });
});
