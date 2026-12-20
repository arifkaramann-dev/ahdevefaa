import { NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { verifiedUser } from '@/lib/server/auth';
import { apiError, json, readJsonMutation } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';

export const dynamic = 'force-dynamic';

const schema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('ping') }).strict(),
  z.object({ action: z.literal('visibility'), show: z.boolean() }).strict(),
]);

async function session() {
  const client = await createSupabaseServerClient();
  if (!client) return { error: apiError('Supabase bağlantısı yapılandırılmamış.', 503) } as const;
  const user = await verifiedUser(client);
  if (!user) return { error: apiError('Oturum açmanız gerekiyor.', 401) } as const;
  return { client, user } as const;
}

// Yalnızca yazışabildiğiniz kişilerin çevrim içi durumu döner; bilgi yoksa boş liste.
export async function GET(request: NextRequest) {
  const limited = rateLimit(request, 'presence-read', 60, 60_000);
  if (limited) return limited;
  const auth = await session();
  if ('error' in auth) return auth.error;
  const { client, user } = auth;
  const [online, mine] = await Promise.all([
    client.rpc('online_contacts'),
    client.from('member_presence').select('show_online').eq('user_id', user.id).maybeSingle(),
  ]);
  return json({
    online: online.error ? [] : ((online.data ?? []) as Array<{ id: string }>).map((row) => row.id),
    visible: mine.data?.show_online ?? true,
  });
}

export async function POST(request: NextRequest) {
  const limited = rateLimit(request, 'presence', 30, 60_000);
  if (limited) return limited;
  const body = await readJsonMutation(request, 512);
  if (!body.ok) return body.response;
  const parsed = schema.safeParse(body.body);
  if (!parsed.success) return apiError('İstek geçersiz.', 400);
  const auth = await session();
  if ('error' in auth) return auth.error;
  const { client } = auth;
  const result = parsed.data.action === 'ping'
    ? await client.rpc('touch_presence')
    : await client.rpc('set_presence_visibility', { _show: parsed.data.show });
  if (result.error) return apiError('Durumunuz güncellenemedi.', 503);
  return json({ ok: true });
}
