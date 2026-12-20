import { after, NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { databaseRole, verifiedUser } from '@/lib/server/auth';
import { apiError, json, readJsonMutation } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';
import { dispatchPush } from '@/lib/server/push';

export const dynamic = 'force-dynamic';

type Kind = 'lessons' | 'library' | 'events';
const TABLE: Record<Kind, 'lessons' | 'library_items' | 'events'> = { lessons: 'lessons', library: 'library_items', events: 'events' };
const COLUMNS: Record<Kind, string> = {
  lessons: 'id,teacher_id,title,body,category,source,kind,work_title,is_published,created_at',
  library: 'id,owner_id,title,description,category,source,is_published,created_at',
  events: 'id,created_by,host_teacher_id,title,description,starts_at,ends_at,location,is_published,created_at',
};
const ownerColumn: Record<Kind, string> = { lessons: 'teacher_id', library: 'owner_id', events: 'created_by' };
const kindSchema = z.enum(['lessons', 'library', 'events']);
const optionalDate = z.string().datetime({ offset: true }).nullable().optional();

const actionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('create'),
    kind: kindSchema,
    title: z.string().trim().min(1).max(200),
    body: z.string().trim().max(20000).default(''),
    category: z.string().trim().max(100).default(''),
    source: z.string().trim().max(500).default(''),
    location: z.string().trim().max(300).default(''),
    starts_at: optionalDate,
    ends_at: optionalDate,
    is_published: z.boolean().default(true),
  }).strict(),
  z.object({ action: z.literal('publish'), kind: kindSchema, id: z.string().uuid(), is_published: z.boolean() }).strict(),
  z.object({ action: z.literal('delete'), kind: kindSchema, id: z.string().uuid() }).strict(),
  z.object({ action: z.literal('rsvp'), event_id: z.string().uuid(), enabled: z.boolean() }).strict(),
]);

async function canPublish(client: NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>, userId: string) {
  const [role, teacher] = await Promise.all([
    databaseRole(client, userId),
    client.from('teachers').select('approved').eq('id', userId).maybeSingle(),
  ]);
  return { admin: role === 'admin', teacher: Boolean(teacher.data?.approved) };
}

export async function GET(request: NextRequest) {
  const limited = rateLimit(request, 'content-read', 120, 60_000);
  if (limited) return limited;
  const client = await createSupabaseServerClient();
  if (!client) return json({ items: [], configured: false });
  const parsedKind = kindSchema.safeParse(request.nextUrl.searchParams.get('kind'));
  const kind: Kind = parsedKind.success ? parsedKind.data : 'lessons';
  const user = await verifiedUser(client);
  // Published rows are public; authors (and admins) additionally see their drafts via RLS.
  let query = client.from(TABLE[kind]).select(COLUMNS[kind]);
  query = kind === 'events' ? query.order('starts_at', { ascending: true }) : query.order('created_at', { ascending: false });
  const result = await query.limit(100);
  if (result.error) return apiError('İçerik yüklenemedi.', 503);
  const items = (result.data ?? []) as unknown as Array<Record<string, unknown> & { id: string }>;
  const permissions = user ? await canPublish(client, user.id) : { admin: false, teacher: false };

  let registrations: Record<string, number> = {};
  let myRegistrations: string[] = [];
  if (kind === 'events' && items.length) {
    const ids = items.map((item) => item.id);
    const [counts, mine] = await Promise.all([
      client.rpc('event_registration_counts', { _ids: ids }),
      user ? client.from('event_registrations').select('event_id').eq('user_id', user.id).in('event_id', ids) : Promise.resolve({ data: [] }),
    ]);
    registrations = Object.fromEntries(((counts.data ?? []) as Array<{ event_id: string; registrations: number }>).map((row) => [row.event_id, Number(row.registrations)]));
    myRegistrations = ((mine.data ?? []) as Array<{ event_id: string }>).map((row) => row.event_id);
  }
  return json({
    items: items.map((item) => ({
      ...item,
      own: Boolean(user && item[ownerColumn[kind]] === user.id),
      registrations: registrations[item.id] ?? 0,
      registered: myRegistrations.includes(item.id),
    })),
    canPublish: kind === 'lessons' ? permissions.teacher : permissions.teacher || permissions.admin,
    isAdmin: permissions.admin,
    signedIn: Boolean(user),
  });
}

export async function POST(request: NextRequest) {
  after(() => dispatchPush());
  const limited = rateLimit(request, 'content', 20, 60_000);
  if (limited) return limited;
  const body = await readJsonMutation(request, 32_000);
  if (!body.ok) return body.response;
  const parsed = actionSchema.safeParse(body.body);
  if (!parsed.success) return apiError('İçerik alanları geçersiz.', 400);
  const client = await createSupabaseServerClient();
  if (!client) return apiError('Supabase bağlantısı yapılandırılmamış.', 503);
  const user = await verifiedUser(client);
  if (!user) return apiError('Oturum açmanız gerekiyor.', 401);
  const input = parsed.data;

  if (input.action === 'rsvp') {
    const result = input.enabled
      ? await client.from('event_registrations').upsert({ event_id: input.event_id, user_id: user.id }, { onConflict: 'event_id,user_id', ignoreDuplicates: true })
      : await client.from('event_registrations').delete().eq('event_id', input.event_id).eq('user_id', user.id);
    if (result.error) return apiError('Katılım bilgisi güncellenemedi.', 400);
    return json({ ok: true });
  }
  if (input.action === 'publish') {
    const result = await client.from(TABLE[input.kind]).update({ is_published: input.is_published }).eq('id', input.id).select('id').maybeSingle();
    if (result.error || !result.data) return apiError('Yayın durumu değiştirilemedi.', 403);
    return json({ ok: true });
  }
  if (input.action === 'delete') {
    const result = await client.from(TABLE[input.kind]).delete().eq('id', input.id).select('id').maybeSingle();
    if (result.error || !result.data) return apiError('İçerik silinemedi.', 403);
    return json({ ok: true });
  }

  const permissions = await canPublish(client, user.id);
  if (input.kind === 'lessons' ? !permissions.teacher : !(permissions.teacher || permissions.admin)) {
    return apiError(input.kind === 'lessons' ? 'Sohbet yayınlamak için onaylı hoca olmanız gerekir.' : 'Yayınlama yetkisi gerekiyor.', 403);
  }
  let row: Record<string, unknown>;
  if (input.kind === 'lessons') {
    row = { teacher_id: user.id, title: input.title, body: input.body, category: input.category, source: input.source, is_published: input.is_published };
  } else if (input.kind === 'library') {
    row = { owner_id: user.id, teacher_id: permissions.teacher ? user.id : null, title: input.title, description: input.body, category: input.category, source: input.source, is_published: input.is_published };
  } else {
    if (!input.starts_at) return apiError('Buluşmanın başlangıç zamanı gerekli.', 400);
    if (input.ends_at && input.ends_at < input.starts_at) return apiError('Bitiş zamanı başlangıçtan önce olamaz.', 400);
    row = { created_by: user.id, host_teacher_id: permissions.teacher ? user.id : null, title: input.title, description: input.body, location: input.location, starts_at: input.starts_at, ends_at: input.ends_at ?? null, is_published: input.is_published };
  }
  const result = await client.from(TABLE[input.kind]).insert(row).select('id').single();
  if (result.error) return apiError('İçerik kaydedilemedi.', result.error.code === '42501' ? 403 : 400);
  return json({ item: result.data }, 201);
}
