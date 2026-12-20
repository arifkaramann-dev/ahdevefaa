import { NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { verifiedUser } from '@/lib/server/auth';
import { apiError, json, readJsonMutation } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';

export const dynamic = 'force-dynamic';

const uuid = z.string().uuid();
const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const bookStatus = z.enum(['planned', 'reading', 'completed']);

// Update schemas deliberately have no defaults: zod fills defaults for absent
// keys, which previously wiped the author whenever only the status changed.
const bookUpdate = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  author: z.string().trim().max(160).optional(),
  status: bookStatus.optional(),
  started_at: dateKey.nullable().optional(),
  completed_at: dateKey.nullable().optional(),
});
const bookCreate = z.object({
  title: z.string().trim().min(1).max(200),
  author: z.string().trim().max(160).default(''),
  status: bookStatus.default('planned'),
  started_at: dateKey.nullable().default(null),
  completed_at: dateKey.nullable().default(null),
});
const lessonUpdate = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  category: z.string().trim().min(1).max(100).optional(),
  description: z.string().trim().max(3000).optional(),
});
const lessonCreate = z.object({
  title: z.string().trim().min(1).max(200),
  category: z.string().trim().min(1).max(100).default('Genel ders'),
  description: z.string().trim().max(3000).default(''),
});

const createSchema = z.discriminatedUnion('action', [
  bookCreate.extend({ action: z.literal('book') }),
  lessonCreate.extend({ action: z.literal('lesson') }),
  z.object({ action: z.literal('book_note'), book_id: uuid, note: z.string().trim().min(1).max(10000) }),
  z.object({ action: z.literal('lesson_task'), lesson_id: uuid, title: z.string().trim().min(1).max(300) }),
]);
const updateSchema = z.discriminatedUnion('action', [
  bookUpdate.extend({ action: z.literal('book'), id: uuid }),
  lessonUpdate.extend({ action: z.literal('lesson'), id: uuid }),
  z.object({ action: z.literal('task'), id: uuid, completed: z.boolean().optional(), title: z.string().trim().min(1).max(300).optional() }),
  z.object({ action: z.literal('note'), id: uuid, note: z.string().trim().min(1).max(10000) }),
]);
const deleteSchema = z.object({ kind: z.enum(['book', 'lesson', 'task', 'note']), id: uuid });

const TABLES = { book: 'personal_books', lesson: 'personal_lessons', task: 'personal_lesson_tasks', note: 'personal_book_notes' } as const;

function errorText(error: { code?: string } | null | undefined, fallback: string) {
  if (error?.code === 'PGRST205' || error?.code === '42P01') return 'Kitap ve ders alanı henüz kurulmamış. GitHub migration otomasyonunun tamamlanmasını bekleyin.';
  if (error?.code === '42501') return 'Bu kişisel kayda erişim yetkiniz yok.';
  return fallback;
}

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
  const [books, notes, lessons, tasks] = await Promise.all([
    client.from('personal_books').select('id,user_id,title,author,status,started_at,completed_at,created_at,updated_at').eq('user_id', user.id).order('created_at', { ascending: false }),
    client.from('personal_book_notes').select('id,user_id,book_id,note,created_at,updated_at').eq('user_id', user.id).order('created_at', { ascending: false }),
    client.from('personal_lessons').select('id,user_id,title,category,description,created_at,updated_at').eq('user_id', user.id).order('created_at', { ascending: false }),
    client.from('personal_lesson_tasks').select('id,user_id,lesson_id,title,completed,position,created_at,updated_at').eq('user_id', user.id).order('position', { ascending: true }).order('created_at', { ascending: true }),
  ]);
  const failed = [books, notes, lessons, tasks].find((result) => result.error);
  if (failed?.error) return apiError(errorText(failed.error, 'Kitap ve ders kayıtları yüklenemedi.'), 503);
  return json({ books: books.data ?? [], notes: notes.data ?? [], lessons: lessons.data ?? [], tasks: tasks.data ?? [] });
}

export async function POST(request: NextRequest) {
  const limited = rateLimit(request, 'study', 60, 60_000);
  if (limited) return limited;
  const body = await readJsonMutation(request, 20_000);
  if (!body.ok) return body.response;
  const parsed = createSchema.safeParse(body.body);
  if (!parsed.success) return apiError('Çalışma alanı bilgileri geçersiz.', 400);
  const auth = await session();
  if ('error' in auth) return auth.error;
  const { client, user } = auth;
  const input = parsed.data;
  const { action, ...data } = input;
  if (input.action === 'book') {
    // Keep reading dates consistent with the chosen status.
    const today = new Date().toISOString().slice(0, 10);
    const row = { ...data, user_id: user.id } as Record<string, unknown>;
    if (input.status === 'reading' && !row.started_at) row.started_at = today;
    if (input.status === 'completed' && !row.completed_at) row.completed_at = today;
    const result = await client.from('personal_books').insert(row).select().single();
    if (result.error) return apiError(errorText(result.error, 'Kitap kaydedilemedi.'), 400);
    return json({ book: result.data }, 201);
  }
  const table = action === 'lesson' ? 'personal_lessons' : action === 'book_note' ? 'personal_book_notes' : 'personal_lesson_tasks';
  const result = await client.from(table).insert({ ...data, user_id: user.id }).select().single();
  if (result.error) return apiError(errorText(result.error, 'Kayıt eklenemedi.'), 400);
  return json({ record: result.data }, 201);
}

export async function PATCH(request: NextRequest) {
  const limited = rateLimit(request, 'study', 60, 60_000);
  if (limited) return limited;
  const body = await readJsonMutation(request, 20_000);
  if (!body.ok) return body.response;
  const parsed = updateSchema.safeParse(body.body);
  if (!parsed.success) return apiError('Güncellenecek alanlar geçersiz.', 400);
  const auth = await session();
  if ('error' in auth) return auth.error;
  const { client, user } = auth;
  const { action, id, ...data } = parsed.data;
  const changes: Record<string, unknown> = Object.fromEntries(Object.entries(data).filter(([, value]) => value !== undefined));
  if (!Object.keys(changes).length) return apiError('Güncellenecek alan yok.', 400);
  if (action === 'book' && changes.status) {
    const today = new Date().toISOString().slice(0, 10);
    const current = await client.from('personal_books').select('started_at,completed_at').eq('id', id).eq('user_id', user.id).maybeSingle();
    if (changes.status === 'reading' && !current.data?.started_at && changes.started_at === undefined) changes.started_at = today;
    if (changes.status === 'completed' && !current.data?.completed_at && changes.completed_at === undefined) changes.completed_at = today;
    if (changes.status !== 'completed' && changes.completed_at === undefined) changes.completed_at = null;
  }
  const table = TABLES[action];
  const result = await client.from(table).update({ ...changes, updated_at: new Date().toISOString() }).eq('id', id).eq('user_id', user.id).select().maybeSingle();
  if (result.error) return apiError(errorText(result.error, 'Kayıt güncellenemedi.'), 400);
  if (!result.data) return apiError('Kayıt bulunamadı.', 404);
  return json({ record: result.data });
}

export async function DELETE(request: NextRequest) {
  const limited = rateLimit(request, 'study', 60, 60_000);
  if (limited) return limited;
  const body = await readJsonMutation(request, 4_096);
  if (!body.ok) return body.response;
  const parsed = deleteSchema.safeParse(body.body);
  if (!parsed.success) return apiError('Kayıt bulunamadı.', 400);
  const auth = await session();
  if ('error' in auth) return auth.error;
  const { client, user } = auth;
  const result = await client.from(TABLES[parsed.data.kind]).delete().eq('id', parsed.data.id).eq('user_id', user.id).select('id').maybeSingle();
  if (result.error) return apiError(errorText(result.error, 'Kayıt silinemedi.'), 400);
  if (!result.data) return apiError('Kayıt bulunamadı.', 404);
  return json({ ok: true });
}
