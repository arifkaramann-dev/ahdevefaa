import { NextRequest } from 'next/server';
import { apiError, json } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';
import { dispatchPush, pushConfigured } from '@/lib/server/push';

export const dynamic = 'force-dynamic';

// Called by the scheduled GitHub workflow so blessed-day greetings go out on
// time even when nobody is using the app. It needs no secret: it only sends
// notifications that are already due, once, and is rate limited.
export async function POST(request: NextRequest) {
  const limited = rateLimit(request, 'push-dispatch', 6, 60_000);
  if (limited) return limited;
  if (!pushConfigured()) return apiError('Telefon bildirimleri yapılandırılmamış.', 503);
  const sent = await dispatchPush(30_000);
  return json({ ok: true, sent });
}
