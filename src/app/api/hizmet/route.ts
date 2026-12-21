import { NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { verifiedUser } from '@/lib/server/auth';
import { apiError, json, readJsonMutation } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

// Hizmet panosu: küçük yardım istekleri ve teklifleri. Aynı taraftaki üyeler görür.
const schema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('create'), kind: z.enum(['istek', 'teklif']), title: z.string().trim().min(3).max(140), body: z.string().trim().max(1500).default('') }).strict(),
  z.object({ action: z.literal('respond'), id: z.string().uuid() }).strict(),
  z.object({ action: z.literal('close'), id: z.string().uuid() }).strict(),
  z.object({ action: z.literal('delete'), id: z.string().uuid() }).strict(),
]);

type Row = { id: string; author_id: string; kind: 'istek' | 'teklif'; title: string; body: string; status: string; created_at: string };

export async function GET(request: NextRequest) {
  const limited = rateLimit(request, 'hizmet-read', 60, 60_000);
  if (limited) return limited;
  const client = await createSupabaseServerClient();
  if (!client) return json({ items: [] });
  const user = await verifiedUser(client);
  if (!user) return apiError('Önce giriş yap.', 401);
  const [posts, responses] = await Promise.all([
    client.from('service_posts').select('id,author_id,kind,title,body,status,created_at').order('created_at', { ascending: false }).limit(100),
    client.from('service_responses').select('post_id,user_id,created_at'),
  ]);
  if (posts.error || responses.error) return apiError('Pano yüklenemedi.', 503);
  const rows = (posts.data ?? []) as Row[];
  const answers = (responses.data ?? []) as Array<{ post_id: string; user_id: string }>;
  const ids = [...new Set([...rows.map((row) => row.author_id), ...answers.map((answer) => answer.user_id)])];
  const people = ids.length ? await client.rpc('public_profiles', { _ids: ids }) : { data: [] };
  const byId = new Map(((people.data ?? []) as Array<{ id: string; full_name: string; username: string }>).map((person) => [person.id, person]));
  return json({
    items: rows.map((row) => ({
      ...row,
      own: row.author_id === user.id,
      author: byId.get(row.author_id) ?? null,
      responded: answers.some((answer) => answer.post_id === row.id && answer.user_id === user.id),
      helpers: row.author_id === user.id ? answers.filter((answer) => answer.post_id === row.id).map((answer) => byId.get(answer.user_id)).filter(Boolean) : [],
    })),
  });
}

export async function POST(request: NextRequest) {
  const limited = rateLimit(request, 'hizmet', 30, 10 * 60_000);
  if (limited) return limited;
  const body = await readJsonMutation(request, 4_000);
  if (!body.ok) return body.response;
  const parsed = schema.safeParse(body.body);
  if (!parsed.success) return apiError('Bilgiler geçersiz.', 400);
  const client = await createSupabaseServerClient();
  if (!client) return apiError('Supabase bağlantısı yapılandırılmamış.', 503);
  const user = await verifiedUser(client);
  if (!user) return apiError('Önce giriş yap.', 401);
  const input = parsed.data;
  if (input.action === 'create') {
    const result = await client.rpc('create_service_post', { _kind: input.kind, _title: input.title, _body: input.body });
    if (result.error) {
      if (result.error.code === '54000') return apiError('Açık kaydın çok; önce birini kapat.', 429);
      if (result.error.message.includes('gender')) return apiError('Önce Hanım/Bey seçimini yap.', 403);
      return apiError('Kaydedilemedi.', 400);
    }
    return json({ id: result.data }, 201);
  }
  if (input.action === 'respond') {
    const result = await client.rpc('respond_service_post', { _post: input.id });
    if (result.error) return apiError('Şu an olmadı.', 400);
    return json({ ok: true });
  }
  if (input.action === 'close') {
    const result = await client.from('service_posts').update({ status: 'closed' }).eq('id', input.id).eq('author_id', user.id).select('id').maybeSingle();
    if (result.error || !result.data) return apiError('Kapatılamadı.', 400);
    return json({ ok: true });
  }
  const result = await client.from('service_posts').delete().eq('id', input.id).select('id').maybeSingle();
  if (result.error || !result.data) return apiError('Silinemedi.', 400);
  return json({ ok: true });
}
