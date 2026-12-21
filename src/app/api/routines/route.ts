import { NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { verifiedUser } from '@/lib/server/auth';
import { apiError, json, readJsonMutation } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Tarih geçersiz.');
function addDays(date: string, amount: number) { const value = new Date(`${date}T12:00:00Z`); value.setUTCDate(value.getUTCDate() + amount); return value.toISOString().slice(0, 10); }
const frequency = z.enum(['once', 'daily', 'weekdays', 'weekly', 'monthly']);
const color = z.enum(['forest', 'gold', 'stone', 'plum', 'blue']);
const anchorPrayer = z.enum(['none', 'Sabah', 'Öğle', 'İkindi', 'Akşam', 'Yatsı']);
const FIVE_PRAYERS = ['Sabah', 'Öğle', 'İkindi', 'Akşam', 'Yatsı'] as const;
// 'Beş vakit' yalnızca eklerken geçerlidir: her vakte ayrı bir iş açılır.
const anchorOrAll = z.enum(['none', ...FIVE_PRAYERS, 'Beş vakit']);
const scheduledTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable().default(null);
const energy = z.enum(['low', 'gentle', 'steady', 'good']);
const routineFields = {
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().max(2000).default(''),
  kind: z.enum(['task', 'habit']).default('task'),
  frequency: frequency.default('once'),
  days_of_week: z.array(z.number().int().min(0).max(6)).max(7).default([]),
  start_date: dateKey,
  due_date: dateKey.nullable().default(null),
  target_count: z.number().int().min(1).max(100).default(1),
  color: color.default('forest'),
  next_action: z.string().trim().max(500).default(''),
  minimum_step: z.string().trim().max(500).default(''),
  ideal_step: z.string().trim().max(500).default(''),
  anchor_prayer: anchorPrayer.default('none'),
  scheduled_time: scheduledTime,
  remind_minutes: z.number().int().min(-180).max(180).nullable().default(null),
  priority: z.number().int().min(1).max(3).default(2),
  category_id: z.string().uuid().nullable().default(null),
};
const tone = z.enum(['forest', 'gold', 'stone', 'plum', 'blue']);
const categoryName = z.string().trim().min(1).max(40);
const createSchema = z.object({ action: z.literal('create'), ...routineFields, anchor_prayer: anchorOrAll.default('none') }).strict();
const updateSchema = z.object({ action: z.literal('update'), id: z.string().uuid(), ...Object.fromEntries(Object.entries(routineFields).map(([key, schema]) => [key, (schema as z.ZodTypeAny).optional()])) }).strict();
const deleteSchema = z.object({ action: z.literal('delete'), id: z.string().uuid() }).strict();
const toggleSchema = z.object({ action: z.literal('toggle'), routine_id: z.string().uuid(), date: dateKey, completed: z.boolean(), note: z.string().trim().max(500).default('') }).strict();
const startDaySchema = z.object({ action: z.literal('start_day'), date: dateKey, energy, capacity: z.number().int().min(1).max(3), note: z.string().trim().max(500).default('') }).strict();
const prayerSchema = z.object({ action: z.literal('prayer'), date: dateKey, prayer: z.enum(['Sabah', 'Öğle', 'İkindi', 'Akşam', 'Yatsı']), completed: z.boolean() }).strict();
const startSchema = z.object({ action: z.literal('start'), routine_id: z.string().uuid(), date: dateKey, step: z.string().trim().max(500).default('') }).strict();
const intentionSchema = z.object({ action: z.literal('intention'), date: dateKey, note: z.string().trim().max(500) }).strict();
const categoryCreateSchema = z.object({ action: z.literal('category_create'), name: categoryName, tone }).strict();
const categoryUpdateSchema = z.object({ action: z.literal('category_update'), id: z.string().uuid(), name: categoryName.optional(), tone: tone.optional(), position: z.number().int().min(0).max(100).optional() }).strict();
const categoryDeleteSchema = z.object({ action: z.literal('category_delete'), id: z.string().uuid() }).strict();
const templateFields = {
  kind: z.enum(['evrad', 'gundelik']),
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().max(500),
  frequency,
  days_of_week: z.array(z.number().int().min(0).max(6)).max(7),
  anchor_prayer: anchorOrAll,
  category: z.string().trim().max(40),
};
const templateCreateSchema = z.object({ action: z.literal('template_create'), shared: z.boolean(), ...templateFields }).strict();
const templateUpdateSchema = z.object({ action: z.literal('template_update'), id: z.string().uuid(), shared: z.boolean(), ...templateFields }).strict();
const templateDeleteSchema = z.object({ action: z.literal('template_delete'), id: z.string().uuid(), shared: z.boolean() }).strict();
const reviewSchema = z.object({ action: z.literal('review'), date: dateKey, week_start: dateKey, week_end: dateKey, worked: z.string().trim().max(2000).default(''), friction: z.string().trim().max(2000).default('') , next_adjustment: z.string().trim().max(2000).default('') }).strict();

async function auth() {
  const client = await createSupabaseServerClient();
  if (!client) return { client: null, user: null };
  return { client, user: await verifiedUser(client) };
}

function routinesSchemaError(error: { code?: string; message?: string } | null | undefined) {
  const message = error?.message?.toLowerCase() ?? '';
  return error?.code === 'PGRST205' || error?.code === '42P01' || message.includes('relation') && message.includes('routines');
}

export async function GET(request: NextRequest) {
  const limited = rateLimit(request, 'routines-read', 60, 60_000);
  if (limited) return limited;
  const { client, user } = await auth();
  if (!client) return apiError('Supabase bağlantısı yapılandırılmamış.', 503);
  if (!user) return apiError('Önce giriş yap.', 401);
  const start = request.nextUrl.searchParams.get('start');
  const end = request.nextUrl.searchParams.get('end');
  let logs = client.from('routine_logs').select('id,user_id,routine_id,date,completed,note').eq('user_id', user.id).order('date', { ascending: false }).limit(1200);
  if (start && dateKey.safeParse(start).success) logs = logs.gte('date', start);
  if (end && dateKey.safeParse(end).success) logs = logs.lte('date', end);
  const [routines, routineLogs, dailyPlans, prayers, starts, reviews, categories, templates] = await Promise.all([
    client.from('routines').select('id,user_id,title,description,kind,frequency,days_of_week,start_date,due_date,target_count,color,is_archived,next_action,minimum_step,ideal_step,anchor_prayer,scheduled_time,priority,category_id,created_at,updated_at,remind_minutes').eq('user_id', user.id).eq('is_archived', false).order('priority', { ascending: true }).order('created_at', { ascending: false }),
    logs,
    client.from('daily_plans').select('id,user_id,date,energy,capacity,note,started_at,updated_at').eq('user_id', user.id).order('date', { ascending: false }).limit(60),
    (() => { let query = client.from('prayer_entries').select('id,user_id,date,prayer,completed').eq('user_id', user.id); if (start && dateKey.safeParse(start).success) query = query.gte('date', start); if (end && dateKey.safeParse(end).success) query = query.lte('date', end); return query; })(),
    client.from('routine_starts').select('id,user_id,routine_id,date,started_at,step').eq('user_id', user.id).order('started_at', { ascending: false }).limit(300),
    client.from('daily_plan_reviews').select('id,user_id,date,week_start,week_end,worked,friction,next_adjustment,created_at,updated_at').eq('user_id', user.id).order('week_start', { ascending: false }).limit(60),
    client.from('routine_categories').select('id,name,tone,position').eq('user_id', user.id).order('position', { ascending: true }).order('created_at', { ascending: true }),
    client.from('routine_templates').select('id,owner_id,kind,title,description,frequency,days_of_week,anchor_prayer,category,position').order('position', { ascending: true }).order('created_at', { ascending: true }),
  ]);
  if (routines.error || routineLogs.error || dailyPlans.error || prayers.error || starts.error || reviews.error) {
    if (routinesSchemaError(routines.error) || routinesSchemaError(routineLogs.error)) return apiError('Rutin modülü henüz kurulmamış. Birazdan tekrar dene.', 503);
    if (dailyPlans.error && (dailyPlans.error.code === 'PGRST205' || dailyPlans.error.code === '42P01')) return apiError('Destek programı henüz kurulmamış. Birazdan tekrar dene.', 503);
    if (starts.error?.code === 'PGRST205' || reviews.error?.code === 'PGRST205') return apiError('Uyarlanabilir destek bölümü henüz kurulmamış. Birazdan tekrar dene.', 503);
    return apiError('Rutinler yüklenemedi.', 503);
  }
  return json({ routines: routines.data ?? [], logs: routineLogs.data ?? [], dailyPlans: dailyPlans.data ?? [], prayers: prayers.data ?? [], starts: starts.data ?? [], reviews: reviews.data ?? [], categories: categories.error ? [] : categories.data ?? [], templates: templates.error ? [] : templates.data ?? [] });
}

export async function POST(request: NextRequest) {
  const limited = rateLimit(request, 'routines-write', 60, 60_000);
  if (limited) return limited;
  const body = await readJsonMutation(request, 20_000);
  if (!body.ok) return body.response;
  const parsed = z.discriminatedUnion('action', [createSchema, deleteSchema, toggleSchema, startDaySchema, prayerSchema, startSchema, reviewSchema, intentionSchema, categoryCreateSchema, categoryUpdateSchema, categoryDeleteSchema, templateCreateSchema, templateUpdateSchema, templateDeleteSchema]).safeParse(body.body);
  if (!parsed.success) return apiError('Rutin işlemi veya alanları geçersiz.', 400);
  const { client, user } = await auth();
  if (!client) return apiError('Supabase bağlantısı yapılandırılmamış.', 503);
  if (!user) return apiError('Önce giriş yap.', 401);

  if (parsed.data.action === 'start_day') {
    const { action: _action, ...data } = parsed.data;
    const result = await client.from('daily_plans').upsert({ ...data, user_id: user.id, updated_at: new Date().toISOString() }, { onConflict: 'user_id,date' }).select().single();
    if (result.error) return apiError(result.error.code === 'PGRST205' || result.error.code === '42P01' ? 'Destek programı henüz kurulmamış. Birazdan tekrar dene.' : 'Günün planı başlatılamadı.', 503);
    return json({ dailyPlan: result.data });
  }
  if (parsed.data.action === 'template_create' || parsed.data.action === 'template_update') {
    const input = parsed.data;
    const days = input.frequency === 'weekly' ? input.days_of_week : [];
    if (input.frequency === 'weekly' && !days.length) return apiError('En az bir gün seç.', 400);
    const id = input.action === 'template_update' ? input.id : null;
    if (input.shared) {
      const result = await client.rpc('admin_save_routine_template', { _id: id, _kind: input.kind, _title: input.title, _description: input.description, _frequency: input.frequency, _days: days, _anchor: input.anchor_prayer, _category: input.category });
      if (result.error) return apiError(result.error.code === '42501' ? 'Ortak şablonları yalnızca yöneticiler değiştirebilir.' : 'Şablon saklanamadı.', result.error.code === '42501' ? 403 : 503);
      return json({ template: result.data });
    }
    const row = { kind: input.kind, title: input.title, description: input.description, frequency: input.frequency, days_of_week: days, anchor_prayer: input.anchor_prayer, category: input.category };
    const result = id
      ? await client.from('routine_templates').update({ ...row, updated_at: new Date().toISOString() }).eq('id', id).eq('owner_id', user.id).select().maybeSingle()
      : await client.from('routine_templates').insert({ ...row, owner_id: user.id }).select().single();
    if (result.error) return apiError('Şablon saklanamadı.', 503);
    if (!result.data) return apiError('Şablon bulunamadı.', 404);
    return json({ template: result.data }, id ? 200 : 201);
  }
  if (parsed.data.action === 'template_delete') {
    const { id, shared } = parsed.data;
    if (shared) {
      const result = await client.rpc('admin_delete_routine_template', { _id: id });
      if (result.error) return apiError(result.error.code === '42501' ? 'Ortak şablonları yalnızca yöneticiler değiştirebilir.' : 'Şablon silinemedi.', result.error.code === '42501' ? 403 : 503);
      return json({ ok: true });
    }
    const result = await client.from('routine_templates').delete().eq('id', id).eq('owner_id', user.id).select('id').maybeSingle();
    if (result.error) return apiError('Şablon silinemedi.', 503);
    if (!result.data) return apiError('Şablon bulunamadı.', 404);
    return json({ ok: true });
  }
  if (parsed.data.action === 'intention') {
    const { date, note } = parsed.data;
    // Niyet, günlük plan kaydının notunda tutulur; eski enerji alanları sabit değer alır.
    const existing = await client.from('daily_plans').select('id').eq('user_id', user.id).eq('date', date).maybeSingle();
    const result = existing.data
      ? await client.from('daily_plans').update({ note, updated_at: new Date().toISOString() }).eq('id', existing.data.id).eq('user_id', user.id).select().single()
      : await client.from('daily_plans').insert({ user_id: user.id, date, note, energy: 'steady', capacity: 1 }).select().single();
    if (result.error) return apiError('Niyet saklanamadı.', 503);
    return json({ dailyPlan: result.data });
  }
  if (parsed.data.action === 'category_create') {
    const count = await client.from('routine_categories').select('id', { count: 'exact', head: true }).eq('user_id', user.id);
    if ((count.count ?? 0) >= 20) return apiError('En fazla 20 kategori olabilir.', 400);
    const result = await client.from('routine_categories').insert({ user_id: user.id, name: parsed.data.name, tone: parsed.data.tone, position: Math.min(100, count.count ?? 0) }).select('id,name,tone,position').single();
    if (result.error) return apiError(result.error.code === '23505' ? 'Bu adda bir kategori zaten var.' : 'Kategori eklenemedi.', result.error.code === '23505' ? 409 : 503);
    return json({ category: result.data }, 201);
  }
  if (parsed.data.action === 'category_update') {
    const { action: _action, id, ...fields } = parsed.data;
    const data = Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined));
    if (!Object.keys(data).length) return apiError('Güncellenecek alan yok.', 400);
    const result = await client.from('routine_categories').update(data).eq('id', id).eq('user_id', user.id).select('id,name,tone,position').maybeSingle();
    if (result.error) return apiError(result.error.code === '23505' ? 'Bu adda bir kategori zaten var.' : 'Kategori güncellenemedi.', result.error.code === '23505' ? 409 : 503);
    if (!result.data) return apiError('Kategori bulunamadı.', 404);
    return json({ category: result.data });
  }
  if (parsed.data.action === 'category_delete') {
    const result = await client.from('routine_categories').delete().eq('id', parsed.data.id).eq('user_id', user.id).select('id').maybeSingle();
    if (result.error) return apiError('Kategori silinemedi.', 503);
    if (!result.data) return apiError('Kategori bulunamadı.', 404);
    return json({ ok: true });
  }
  if (parsed.data.action === 'prayer') {
    const { action: _action, ...data } = parsed.data;
    const result = data.completed
      ? await client.from('prayer_entries').upsert({ ...data, user_id: user.id }, { onConflict: 'user_id,date,prayer' }).select().single()
      : await client.from('prayer_entries').delete().eq('user_id', user.id).eq('date', data.date).eq('prayer', data.prayer).select('id').maybeSingle();
    if (result.error) return apiError('Namaz durumu saklanamadı.', 503);
    return json({ ok: true, prayer: data.completed ? result.data : null });
  }
  if (parsed.data.action === 'start') {
    const { action: _action, ...data } = parsed.data;
    const routine = await client.from('routines').select('id').eq('id', data.routine_id).eq('user_id', user.id).maybeSingle();
    if (routine.error || !routine.data) return apiError('Bu rutin senin değil.', 403);
    const result = await client.from('routine_starts').insert({ ...data, user_id: user.id }).select().single();
    if (result.error) return apiError(result.error.code === 'PGRST205' ? 'Uyarlanabilir destek bölümü henüz kurulmamış. Birazdan tekrar dene.' : 'Başlama kaydı saklanamadı.', 503);
    return json({ start: result.data }, 201);
  }
  if (parsed.data.action === 'review') {
    const { action: _action, ...data } = parsed.data;
    if (data.week_end < data.week_start || addDays(data.week_start, 6) !== data.week_end) return apiError('Hafta aralığı geçersiz.', 400);
    const result = await client.from('daily_plan_reviews').upsert({ ...data, user_id: user.id, updated_at: new Date().toISOString() }, { onConflict: 'user_id,week_start' }).select().single();
    if (result.error) return apiError(result.error.code === 'PGRST205' ? 'Uyarlanabilir destek bölümü henüz kurulmamış. Birazdan tekrar dene.' : 'Değerlendirme saklanamadı.', 503);
    return json({ review: result.data });
  }
  if (parsed.data.action === 'create') {
    const { action: _action, ...data } = parsed.data;
    if (data.anchor_prayer === 'Beş vakit') {
      const rows = FIVE_PRAYERS.map((prayer) => ({ ...data, anchor_prayer: prayer, scheduled_time: null, user_id: user.id }));
      const added = await client.from('routines').insert(rows).select();
      if (added.error) return apiError('Rutin oluşturulamadı.', 503);
      return json({ routines: added.data }, 201);
    }
    const result = await client.from('routines').insert({ ...data, user_id: user.id }).select().single();
    if (result.error) return apiError(routinesSchemaError(result.error) ? 'Rutin modülü henüz kurulmamış. Birazdan tekrar dene.' : 'Rutin oluşturulamadı.', 503);
    return json({ routine: result.data }, 201);
  }
  if (parsed.data.action === 'delete') {
    const result = await client.from('routines').update({ is_archived: true, updated_at: new Date().toISOString() }).eq('id', parsed.data.id).eq('user_id', user.id).select('id').maybeSingle();
    if (result.error) return apiError(routinesSchemaError(result.error) ? 'Rutin modülü henüz kurulmamış. Birazdan tekrar dene.' : 'Rutin arşivlenemedi.', 503);
    if (!result.data) return apiError('Rutin bulunamadı.', 404);
    return json({ ok: true });
  }
  const { action: _action, ...data } = parsed.data;
  const result = data.completed
    ? await client.from('routine_logs').upsert({ user_id: user.id, routine_id: data.routine_id, date: data.date, completed: true, note: data.note, updated_at: new Date().toISOString() }, { onConflict: 'user_id,routine_id,date' }).select().single()
    : await client.from('routine_logs').delete().eq('user_id', user.id).eq('routine_id', data.routine_id).eq('date', data.date).select('id').maybeSingle();
  if (result.error) return apiError(routinesSchemaError(result.error) ? 'Rutin modülü henüz kurulmamış. Birazdan tekrar dene.' : 'Tamamlanma kaydı saklanamadı.', 503);
  return json({ ok: true, log: data.completed ? result.data : null });
}

export async function PATCH(request: NextRequest) {
  const limited = rateLimit(request, 'routines-write', 60, 60_000);
  if (limited) return limited;
  const body = await readJsonMutation(request, 20_000);
  if (!body.ok) return body.response;
  const parsed = updateSchema.safeParse(body.body);
  if (!parsed.success) return apiError('Rutin güncelleme alanları geçersiz.', 400);
  const { client, user } = await auth();
  if (!client) return apiError('Supabase bağlantısı yapılandırılmamış.', 503);
  if (!user) return apiError('Önce giriş yap.', 401);
  const { action: _action, id, ...parsedData } = parsed.data;
  // zod fills defaults for absent keys; only persist fields the client sent.
  const sentKeys = new Set(Object.keys(body.body as Record<string, unknown>));
  const data = Object.fromEntries(Object.entries(parsedData).filter(([key]) => sentKeys.has(key)));
  if (!Object.keys(data).length) return apiError('Güncellenecek alan yok.', 400);
  const result = await client.from('routines').update({ ...data, updated_at: new Date().toISOString() }).eq('id', id).eq('user_id', user.id).select().maybeSingle();
  if (result.error) return apiError(routinesSchemaError(result.error) ? 'Rutin modülü henüz kurulmamış. Birazdan tekrar dene.' : 'Rutin güncellenemedi.', 503);
  if (!result.data) return apiError('Rutin bulunamadı.', 404);
  return json({ routine: result.data });
}
