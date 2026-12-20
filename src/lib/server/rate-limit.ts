import 'server-only';
import { createHash } from 'node:crypto';
import type { NextRequest } from 'next/server';
import { apiError } from './http';

type WindowState = { count: number; resetAt: number };
const windows = new Map<string, WindowState>();

/**
 * Best-effort client key. Render sits behind Cloudflare, which overwrites
 * CF-Connecting-IP / True-Client-IP; X-Forwarded-For is only a fallback
 * because clients can prepend values to it.
 *
 * When no address is available we must NOT fall back to one shared bucket:
 * that would let a single noisy client lock every user out of sign-in.
 */
export function clientKey(request: NextRequest): string {
  const headers = request.headers;
  const direct = headers.get('cf-connecting-ip') ?? headers.get('true-client-ip') ?? headers.get('x-real-ip');
  if (direct?.trim()) return `ip:${direct.trim().slice(0, 64)}`;
  const forwarded = headers.get('x-forwarded-for')?.split(',').map((part) => part.trim()).filter(Boolean);
  if (forwarded?.length) return `ip:${forwarded[0].slice(0, 64)}`;
  const fingerprint = `${headers.get('user-agent') ?? ''}|${headers.get('accept-language') ?? ''}`;
  return `fp:${createHash('sha256').update(fingerprint).digest('hex').slice(0, 24)}`;
}

/**
 * In-memory fixed window limiter. It protects a single instance; Supabase Auth
 * enforces its own limits for sign-in and sign-up on top of this.
 */
export function rateLimit(request: NextRequest, bucket: string, limit: number, windowMs: number): Response | null {
  const now = Date.now();
  if (windows.size > 4_000) {
    for (const [key, value] of windows) if (value.resetAt <= now) windows.delete(key);
    while (windows.size > 5_000) windows.delete(windows.keys().next().value as string);
  }
  const key = `${bucket}:${clientKey(request)}`;
  const current = windows.get(key);
  if (!current || current.resetAt <= now) {
    windows.set(key, { count: 1, resetAt: now + windowMs });
    return null;
  }
  current.count += 1;
  if (current.count > limit) {
    return apiError('Çok fazla istek gönderildi. Lütfen daha sonra yeniden deneyin.', 429);
  }
  return null;
}
