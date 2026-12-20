import { after, NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { verifiedUser } from '@/lib/server/auth';
import { apiError, json, readJsonMutation } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';
import { dispatchPush, pushConfigured, pushPublicKey } from '@/lib/server/push';

export const dynamic = 'force-dynamic';

const schema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('subscribe'),
    endpoint: z.string().url().startsWith('https://').max(1000),
    keys: z.object({ p256dh: z.string().min(20).max(200), auth: z.string().min(8).max(100) }).strict(),
  }).strict(),
  z.object({ action: z.literal('unsubscribe'), endpoint: z.string().url().max(1000) }).strict(),
  z.object({ action: z.literal('test') }).strict(),
]);

export async function GET(request: NextRequest) {
  const limited = rateLimit(request, 'push-read', 60, 60_000);
  if (limited) return limited;
  return json({ enabled: pushConfigured(), publicKey: pushConfigured() ? pushPublicKey() : '' });
}

export async function POST(request: NextRequest) {
  const limited = rateLimit(request, 'push', 20, 60_000);
  if (limited) return limited;
  const body = await readJsonMutation(request, 4096);
  if (!body.ok) return body.response;
  const parsed = schema.safeParse(body.body);
  if (!parsed.success) return apiError('Bildirim isteği geçersiz.', 400);
  const client = await createSupabaseServerClient();
  if (!client) return apiError('Supabase bağlantısı yapılandırılmamış.', 503);
  const user = await verifiedUser(client);
  if (!user) return apiError('Oturum açmanız gerekiyor.', 401);
  const input = parsed.data;
  if (input.action === 'subscribe') {
    if (!pushConfigured()) return apiError('Telefon bildirimleri sunucuda henüz etkin değil.', 503);
    const { error } = await client.rpc('push_subscribe', { _endpoint: input.endpoint, _p256dh: input.keys.p256dh, _auth: input.keys.auth });
    if (error) return apiError('Bu cihaz bildirimlere kaydedilemedi.', 503);
    return json({ ok: true });
  }
  if (input.action === 'unsubscribe') {
    const { error } = await client.rpc('push_unsubscribe', { _endpoint: input.endpoint });
    if (error) return apiError('Bu cihazın bildirim kaydı kaldırılamadı.', 503);
    return json({ ok: true });
  }
  // A test notification only to the member themself, through the normal pipeline.
  const { error } = await client.rpc('push_test');
  if (error) return apiError('Deneme bildirimi gönderilemedi.', 503);
  after(() => dispatchPush());
  return json({ ok: true });
}
