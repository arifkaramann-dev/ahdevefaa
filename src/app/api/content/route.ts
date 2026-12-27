import { after, NextRequest } from 'next/server';
import { z } from 'zod';
import { contentCreateRow, contentCreateSchema } from '@/lib/content-create';
import { contentUpdateRow, contentUpdateSchema } from '@/lib/content-update';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { databaseRole, verifiedUser } from '@/lib/server/auth';
import { apiError, json, readJsonMutation } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';
import { dispatchPush } from '@/lib/server/push';

export const dynamic = 'force-dynamic';

type Kind = 'lessons' | 'library' | 'events' | 'hymns';
const TABLE: Record<Kind, 'lessons' | 'library_items' | 'events' | 'hymns'> = { lessons: 'lessons', library: 'library_items', events: 'events', hymns: 'hymns' };
const COLUMNS: Record<Kind, string> = {
  lessons: 'id,teacher_id,title,body,category,source,kind,work_title,is_published,created_at,video_id,featured_on,principle',
  library: 'id,owner_id,title,description,category,source,is_published,created_at,principle',
  events: 'id,created_by,host_teacher_id,title,description,starts_at,ends_at,location,is_published,created_at,audience,principle',
  hymns: 'id,owner_id,title,lyrics,poet,performer,video_id,is_published,created_at',
};
const ownerColumn: Record<Kind, string> = { lessons: 'teacher_id', library: 'owner_id', events: 'created_by', hymns: 'owner_id' };
const kindSchema = z.enum(['lessons', 'library', 'events', 'hymns']);

const actionSchema = z.discriminatedUnion('action', [
  contentCreateSchema,
  contentUpdateSchema,
  z.object({ action: z.literal('publish'), kind: kindSchema, id: z.string().uuid(), is_published: z.boolean() }).strict(),
  z.object({ action: z.literal('delete'), kind: kindSchema, id: z.string().uuid() }).strict(),
  // Sohbet ↔ Güne başlarken: featured_on null ise sohbettir.
  z.object({ action: z.literal('series'), id: z.string().uuid(), featured_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable() }).strict(),
  z.object({ action: z.literal('rsvp'), event_id: z.string().uuid(), enabled: z.boolean() }).strict(),
]);

async function canPublish(client: NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>, userId: string) {
  const [role, teacher] = await Promise.all([
    databaseRole(client, userId),
    client.from('teachers').select('approved').eq('id', userId).maybeSingle(),
  ]);
  return { admin: role === 'admin', teacher: Boolean(teacher.data?.approved) };
}

// "Güne başlarken": o güne (ya da en yakın geçmiş güne) ayrılmış video. Güne ayrılmamış sohbetler buraya düşmez.
async function todayVideo(client: NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>, rawDate: string | null) {
  const date = rawDate && /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : new Date().toISOString().slice(0, 10);
  const columns = 'id,title,category,source,video_id,featured_on,created_at';
  const dated = await client.from('lessons').select(columns).eq('is_published', true).not('video_id', 'is', null).lte('featured_on', date)
    .order('featured_on', { ascending: false }).order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (dated.error) return apiError('Video yüklenemedi.', 503);
  return json({ item: dated.data ?? null });
}

export async function GET(request: NextRequest) {
  const limited = rateLimit(request, 'content-read', 120, 60_000);
  if (limited) return limited;
  const client = await createSupabaseServerClient();
  if (!client) return json({ items: [], configured: false });
  if (request.nextUrl.searchParams.get('kind') === 'today') return todayVideo(client, request.nextUrl.searchParams.get('date'));
  const parsedKind = kindSchema.safeParse(request.nextUrl.searchParams.get('kind'));
  const kind: Kind = parsedKind.success ? parsedKind.data : 'lessons';
  const user = await verifiedUser(client);
  // Published rows are public; authors (and admins) additionally see their drafts via RLS.
  let query = client.from(TABLE[kind]).select(COLUMNS[kind]);
  const principle = request.nextUrl.searchParams.get('principle');
  if (principle && kind !== 'hymns' && /^[a-z]{3,10}$/.test(principle)) query = query.eq('principle', principle).eq('is_published', true);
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
  if (!user) return apiError('Önce giriş yap.', 401);
  const input = parsed.data;

  if (input.action === 'rsvp') {
    const result = input.enabled
      ? await client.from('event_registrations').upsert({ event_id: input.event_id, user_id: user.id }, { onConflict: 'event_id,user_id', ignoreDuplicates: true })
      : await client.from('event_registrations').delete().eq('event_id', input.event_id).eq('user_id', user.id);
    if (result.error) return apiError('Katılım bilgisi güncellenemedi.', 400);
    return json({ ok: true });
  }
  if (input.action === 'update') {
    const change = contentUpdateRow(input);
    if ('error' in change) return apiError(change.error, 400);
    // Yalnızca ekleyen ve yöneticiler değiştirebilir (RLS).
    const result = await client.from(TABLE[input.kind]).update(change.row).eq('id', input.id).select('id').maybeSingle();
    if (result.error || !result.data) return apiError('Değişiklik kaydedilemedi.', result.error && result.error.code !== '42501' ? 400 : 403);
    return json({ ok: true });
  }
  if (input.action === 'publish') {
    const result = await client.from(TABLE[input.kind]).update({ is_published: input.is_published }).eq('id', input.id).select('id').maybeSingle();
    if (result.error || !result.data) return apiError('Yayın durumu değiştirilemedi.', 403);
    return json({ ok: true });
  }
  if (input.action === 'series') {
    let update = client.from('lessons').update({ featured_on: input.featured_on }).eq('id', input.id);
    if (input.featured_on) update = update.not('video_id', 'is', null);
    const result = await update.select('id').maybeSingle();
    if (result.error || !result.data) return apiError(input.featured_on ? 'Güne başlarken için videolu bir sohbet gerekli.' : 'Sohbet taşınamadı.', 403);
    return json({ ok: true });
  }
  if (input.action === 'delete') {
    const result = await client.from(TABLE[input.kind]).delete().eq('id', input.id).select('id').maybeSingle();
    if (result.error || !result.data) return apiError('İçerik silinemedi.', 403);
    return json({ ok: true });
  }

  const permissions = await canPublish(client, user.id);
  if (input.kind === 'lessons' ? !permissions.teacher : !(permissions.teacher || permissions.admin)) {
    return apiError(input.kind === 'lessons' ? 'Sohbeti onaylı hocalar yayınlar.' : 'Yayınlama yetkisi gerekiyor.', 403);
  }
  const created = contentCreateRow(input, user.id, permissions.teacher);
  if ('error' in created) return apiError(created.error, 400);
  const result = await client.from(TABLE[input.kind]).insert(created.row).select('id').single();
  if (result.error) return apiError('İçerik kaydedilemedi.', result.error.code === '42501' ? 403 : 400);
  return json({ item: result.data }, 201);
}
