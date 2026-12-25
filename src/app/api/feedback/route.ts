import { after, NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { databaseRole, verifiedUser } from '@/lib/server/auth';
import { apiError, json, readJsonMutation } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';
import { dispatchPush } from '@/lib/server/push';

export const dynamic = 'force-dynamic';

const kinds = ['oneri', 'sikayet', 'hata', 'gelistirme'] as const;
const submitSchema = z.object({
  kind: z.enum(kinds),
  message: z.string().trim().min(3).max(2000),
  page: z.string().trim().max(200).optional(),
  contact: z.string().trim().max(200).optional(),
}).strict();
const statusSchema = z.object({ id: z.string().uuid(), status: z.enum(['new', 'read', 'done']) }).strict();

async function admin() {
  const client = await createSupabaseServerClient();
  if (!client) return { error: apiError('Supabase bağlantısı yapılandırılmamış.', 503) } as const;
  const user = await verifiedUser(client);
  if (!user || (await databaseRole(client, user.id)) !== 'admin') return { error: apiError('Yönetici yetkisi gerekiyor.', 403) } as const;
  return { client } as const;
}

// Herkes yazabilir; giriş yapmamış ziyaretçi de.
export async function POST(request: NextRequest) {
  after(() => dispatchPush());
  const limited = rateLimit(request, 'feedback', 5, 10 * 60_000);
  if (limited) return limited;
  const body = await readJsonMutation(request, 8_000);
  if (!body.ok) return body.response;
  const parsed = submitSchema.safeParse(body.body);
  if (!parsed.success) return apiError('Mesajını biraz daha açık yaz.', 400);
  const client = await createSupabaseServerClient();
  if (!client) return apiError('Şu an gönderilemiyor.', 503);
  const input = parsed.data;
  const result = await client.rpc('submit_feedback', { _kind: input.kind, _message: input.message, _page: input.page ?? '', _contact: input.contact ?? '' });
  if (result.error) return apiError(result.error.code === '54000' ? 'Biraz sonra yeniden dene.' : 'Mesajın gönderilemedi.', result.error.code === '54000' ? 429 : 400);
  return json({ ok: true }, 201);
}

export async function GET(request: NextRequest) {
  const limited = rateLimit(request, 'feedback-read', 60, 60_000);
  if (limited) return limited;
  const auth = await admin();
  if ('error' in auth) return auth.error;
  const rows = await auth.client.from('feedback').select('id,user_id,kind,message,page,contact,status,created_at').order('created_at', { ascending: false }).limit(200);
  if (rows.error) return apiError('Mesajlar yüklenemedi.', 503);
  const ids = [...new Set((rows.data ?? []).map((row) => row.user_id).filter(Boolean))] as string[];
  const side = ids.length ? await auth.client.rpc('same_side_ids', { _ids: ids }) : { data: [] };
  const visible = ((side.data ?? []) as Array<string | { same_side_ids: string }>).map((row) => (typeof row === 'string' ? row : row.same_side_ids));
  const profiles = visible.length ? await auth.client.rpc('public_profiles', { _ids: visible }) : { data: [] };
  const names = new Map(((profiles.data ?? []) as Array<{ id: string; full_name: string; username: string }>).map((profile) => [profile.id, profile]));
  return json({ items: (rows.data ?? []).map((row) => ({ ...row, name: row.user_id ? names.get(row.user_id)?.full_name ?? 'Üye' : null, username: row.user_id ? names.get(row.user_id)?.username ?? '' : '' })) });
}

export async function PATCH(request: NextRequest) {
  const limited = rateLimit(request, 'feedback-admin', 60, 60_000);
  if (limited) return limited;
  const body = await readJsonMutation(request, 2_000);
  if (!body.ok) return body.response;
  const parsed = statusSchema.safeParse(body.body);
  if (!parsed.success) return apiError('Geçersiz istek.', 400);
  const auth = await admin();
  if ('error' in auth) return auth.error;
  const result = await auth.client.from('feedback').update({ status: parsed.data.status }).eq('id', parsed.data.id).select('id').maybeSingle();
  if (result.error || !result.data) return apiError('Güncellenemedi.', 400);
  return json({ ok: true });
}
