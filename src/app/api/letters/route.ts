import { NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { verifiedUser } from '@/lib/server/auth';
import { apiError, json, readJsonMutation } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';

export const dynamic = 'force-dynamic';

const createSchema = z.object({
  // null or omitted = a letter to yourself.
  recipient_id: z.string().uuid().nullable().optional(),
  subject: z.string().trim().max(200).default(''),
  body: z.string().trim().min(1).max(20000),
  deliver_at: z.string().datetime({ offset: true }).nullable().optional(),
  send: z.boolean().default(false),
}).strict();
const patchSchema = z.object({ id: z.string().uuid(), archived: z.boolean() }).strict();
const deleteSchema = z.object({ id: z.string().uuid() }).strict();

type LetterRow = {
  id: string; sender_id: string; recipient_id: string | null; status: string; subject: string; title: string; body: string;
  deliver_at: string | null; delivered_at: string | null; archived_at: string | null; created_at: string;
};

async function session() {
  const client = await createSupabaseServerClient();
  if (!client) return { error: apiError('Supabase bağlantısı yapılandırılmamış.', 503) } as const;
  const user = await verifiedUser(client);
  if (!user) return { error: apiError('Oturum açmanız gerekiyor.', 401) } as const;
  return { client, user } as const;
}

export async function GET() {
  const auth = await session();
  if ('error' in auth) return auth.error;
  const { client, user } = auth;
  await client.rpc('process_my_due_items');
  const [letters, archives, links] = await Promise.all([
    client.from('letters').select('id,sender_id,recipient_id,status,subject,title,body,deliver_at,delivered_at,archived_at,created_at').or(`sender_id.eq.${user.id},recipient_id.eq.${user.id}`).order('created_at', { ascending: false }).limit(200),
    client.from('letter_archives').select('letter_id').eq('user_id', user.id),
    client.from('teacher_students').select('teacher_id,student_id').eq('active', true).or(`teacher_id.eq.${user.id},student_id.eq.${user.id}`),
  ]);
  if (letters.error) return apiError('Mektuplar yüklenemedi.', 503);
  const now = Date.now();
  const archivedByMe = new Set((archives.data ?? []).map((row) => row.letter_id));
  const rows = (letters.data ?? []) as LetterRow[];
  const otherIds = [...new Set([
    ...rows.flatMap((row) => [row.sender_id, row.recipient_id]).filter((id): id is string => Boolean(id) && id !== user.id),
    ...(links.data ?? []).map((link) => (link.teacher_id === user.id ? link.student_id : link.teacher_id)),
  ])];
  const profiles = otherIds.length ? await client.rpc('public_profiles', { _ids: otherIds }) : { data: [] };
  const names = new Map(((profiles.data ?? []) as Array<{ id: string; full_name: string }>).map((profile) => [profile.id, profile.full_name]));

  const result = rows.map((row) => {
    const toSelf = !row.recipient_id || row.recipient_id === user.id && row.sender_id === user.id;
    const sealed = row.status === 'sent' && Boolean(row.deliver_at) && new Date(row.deliver_at as string).getTime() > now;
    const incoming = row.recipient_id === user.id && row.sender_id !== user.id;
    return {
      id: row.id,
      direction: toSelf ? 'self' : incoming ? 'received' : 'sent',
      status: row.status,
      subject: row.subject || row.title,
      // A letter to your future self stays sealed until its delivery time.
      body: toSelf && sealed ? '' : row.body,
      sealed: toSelf && sealed,
      deliver_at: row.deliver_at,
      created_at: row.created_at,
      archived: incoming ? archivedByMe.has(row.id) : Boolean(row.archived_at),
      counterpart: toSelf ? null : names.get(incoming ? row.sender_id : (row.recipient_id as string)) ?? 'Yol arkadaşı',
    };
  });
  const recipients = (links.data ?? []).map((link) => {
    const id = link.teacher_id === user.id ? link.student_id : link.teacher_id;
    return { id, name: names.get(id) ?? 'Yol arkadaşı', relation: link.teacher_id === user.id ? 'talebe' : 'hoca' };
  });
  return json({ letters: result, recipients });
}

export async function POST(request: NextRequest) {
  const limited = rateLimit(request, 'letters', 20, 60_000);
  if (limited) return limited;
  const body = await readJsonMutation(request, 24_000);
  if (!body.ok) return body.response;
  const parsed = createSchema.safeParse(body.body);
  if (!parsed.success) return apiError('Mektup alanları geçersiz.', 400);
  const auth = await session();
  if ('error' in auth) return auth.error;
  const { client, user } = auth;
  const data = parsed.data;
  const recipient = data.recipient_id || user.id;
  const result = await client.from('letters').insert({
    sender_id: user.id,
    recipient_id: recipient,
    title: data.subject,
    subject: data.subject,
    body: data.body,
    deliver_at: data.deliver_at || new Date().toISOString(),
    status: data.send ? 'sent' : 'draft',
  }).select('id').single();
  if (result.error) {
    return apiError(result.error.code === '42501' ? 'Bu kişiye mektup gönderemezsiniz; yalnızca kendinize veya aktif hoca/talebe bağlantınıza yazabilirsiniz.' : 'Mektup kaydedilemedi.', result.error.code === '42501' ? 403 : 400);
  }
  return json({ letter: result.data }, 201);
}

export async function PATCH(request: NextRequest) {
  const body = await readJsonMutation(request, 4096);
  if (!body.ok) return body.response;
  const parsed = patchSchema.safeParse(body.body);
  if (!parsed.success) return apiError('Mektup güncellemesi geçersiz.', 400);
  const auth = await session();
  if ('error' in auth) return auth.error;
  const { client, user } = auth;
  const letter = await client.from('letters').select('id,sender_id,recipient_id').eq('id', parsed.data.id).maybeSingle();
  if (letter.error || !letter.data) return apiError('Mektup bulunamadı.', 404);
  if (letter.data.sender_id === user.id) {
    const result = await client.from('letters').update({ archived_at: parsed.data.archived ? new Date().toISOString() : null }).eq('id', parsed.data.id).eq('sender_id', user.id);
    if (result.error) return apiError('Mektup arşivlenemedi.', 400);
  } else {
    // Recipients archive through their own archive table.
    const result = parsed.data.archived
      ? await client.from('letter_archives').upsert({ letter_id: parsed.data.id, user_id: user.id }, { onConflict: 'letter_id,user_id', ignoreDuplicates: true })
      : await client.from('letter_archives').delete().eq('letter_id', parsed.data.id).eq('user_id', user.id);
    if (result.error) return apiError('Mektup arşivlenemedi.', 400);
  }
  return json({ ok: true });
}

export async function DELETE(request: NextRequest) {
  const body = await readJsonMutation(request, 4096);
  if (!body.ok) return body.response;
  const parsed = deleteSchema.safeParse(body.body);
  if (!parsed.success) return apiError('Mektup bulunamadı.', 400);
  const auth = await session();
  if ('error' in auth) return auth.error;
  const result = await auth.client.from('letters').delete().eq('id', parsed.data.id).eq('sender_id', auth.user.id).eq('status', 'draft').select('id').maybeSingle();
  if (result.error) return apiError('Taslak silinemedi.', 400);
  if (!result.data) return apiError('Yalnızca taslaklar silinebilir.', 404);
  return json({ ok: true });
}
