import { describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { clientKey, rateLimit } from '@/lib/server/rate-limit';
import { isMissingSchemaError } from '@/lib/server/http';

const request = (headers: Record<string, string>) => new NextRequest('https://ahdevefa.test/api/x', { headers });

describe('clientKey', () => {
  it('prefers the CDN-provided client address', () => {
    expect(clientKey(request({ 'cf-connecting-ip': '1.1.1.1', 'x-forwarded-for': '9.9.9.9' }))).toBe('ip:1.1.1.1');
  });
  it('falls back to the first forwarded address', () => {
    expect(clientKey(request({ 'x-forwarded-for': '2.2.2.2, 10.0.0.1' }))).toBe('ip:2.2.2.2');
  });
  it('never puts address-less clients into one shared bucket', () => {
    const a = clientKey(request({ 'user-agent': 'Browser A' }));
    const b = clientKey(request({ 'user-agent': 'Browser B' }));
    expect(a).toMatch(/^fp:/);
    expect(a).not.toBe(b);
  });
});

describe('rateLimit', () => {
  it('blocks only the client that exceeded the limit', () => {
    const noisy = request({ 'cf-connecting-ip': '3.3.3.3' });
    const quiet = request({ 'cf-connecting-ip': '4.4.4.4' });
    for (let i = 0; i < 3; i++) expect(rateLimit(noisy, 'test', 3, 60_000)).toBeNull();
    expect(rateLimit(noisy, 'test', 3, 60_000)?.status).toBe(429);
    expect(rateLimit(quiet, 'test', 3, 60_000)).toBeNull();
  });
});

describe('isMissingSchemaError', () => {
  it('treats permission errors as an existing schema', () => {
    expect(isMissingSchemaError({ code: '42501' })).toBe(false);
    expect(isMissingSchemaError(null)).toBe(false);
  });
  it('detects missing relations', () => {
    expect(isMissingSchemaError({ code: 'PGRST205' })).toBe(true);
    expect(isMissingSchemaError({ code: '42P01' })).toBe(true);
  });
});
