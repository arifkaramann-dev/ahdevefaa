import { after, NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { verifiedUser } from '@/lib/server/auth';
import { apiError, json, readJsonMutation } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';
import { dispatchPush } from '@/lib/server/push';

export const dynamic = 'force-dynamic';

const patchSchema = z.object({ readAll: z.boolean().optional(), ids: z.array(z.string().uuid()).max(100).optional() }).strict();
const deleteSchema = z.object({ ids: z.array(z.string().uuid()).min(1).max(100) }).strict();

async function session() {
  const client = await createSupabaseServerClient();
  if (!client) return { error: apiError('Supabase bağlantısı yapılandırılmamış.', 503) } as const;
  const user = await verifiedUser(client);
  if (!user) return { error: apiError('Oturum açmanız gerekiyor.', 401) } as const;
  return { client, user } as const;
}

export async function GET(request: NextRequest) {
  // Polling doubles as a sweep for anything a mutation did not push yet.
  after(() => dispatchPush(20_000));
  const limited = rateLimit(request, 'notifications-read', 120, 60_000);
  if (limited) return limited;
  const auth = await session();
  if ('error' in auth) return auth.error;
  const { client, user } = auth;
  const result = await client.from('notifications').select('id,kind,title,body,link,read_at,created_at').eq('user_id', user.id).order('created_at', { ascending: false }).limit(100);
  if (result.error) return apiError('Bildirimler yüklenemedi.', 503);
  const notifications = result.data ?? [];
  return json({ notifications, unread: notifications.filter((item) => !item.read_at).length });
}

export async function PATCH(request: NextRequest) {
  const body = await readJsonMutation(request, 8192);
  if (!body.ok) return body.response;
  const parsed = patchSchema.safeParse(body.body);
  if (!parsed.success || (!parsed.data.readAll && !parsed.data.ids?.length)) return apiError('Bildirim isteği geçersiz.', 400);
  const auth = await session();
  if ('error' in auth) return auth.error;
  let query = auth.client.from('notifications').update({ read_at: new Date().toISOString() }).eq('user_id', auth.user.id).is('read_at', null);
  if (!parsed.data.readAll && parsed.data.ids?.length) query = query.in('id', parsed.data.ids);
  const result = await query;
  if (result.error) return apiError('Bildirimler güncellenemedi.', 503);
  return json({ ok: true });
}

export async function DELETE(request: NextRequest) {
  const body = await readJsonMutation(request, 8192);
  if (!body.ok) return body.response;
  const parsed = deleteSchema.safeParse(body.body);
  if (!parsed.success) return apiError('Bildirim isteği geçersiz.', 400);
  const auth = await session();
  if ('error' in auth) return auth.error;
  const result = await auth.client.from('notifications').delete().eq('user_id', auth.user.id).in('id', parsed.data.ids);
  if (result.error) return apiError('Bildirimler silinemedi.', 503);
  return json({ ok: true });
}
