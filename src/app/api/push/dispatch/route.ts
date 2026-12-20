import { timingSafeEqual } from 'node:crypto';
import { NextRequest } from 'next/server';
import { apiError, json } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';
import { dispatchPush, pushConfigured } from '@/lib/server/push';

export const dynamic = 'force-dynamic';

// Called by the scheduled GitHub workflow (blessed-day greetings) with the
// dispatch secret in the X-Push-Secret header.
export async function POST(request: NextRequest) {
  const limited = rateLimit(request, 'push-dispatch', 10, 60_000);
  if (limited) return limited;
  if (!pushConfigured()) return apiError('Telefon bildirimleri yapılandırılmamış.', 503);
  const given = Buffer.from(request.headers.get('x-push-secret') ?? '');
  const expected = Buffer.from(process.env.PUSH_DISPATCH_SECRET?.trim() ?? '');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return apiError('Yetkisiz istek.', 401);
  const sent = await dispatchPush();
  return json({ ok: true, sent });
}
