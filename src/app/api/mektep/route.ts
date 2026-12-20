import { NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { verifiedUser } from '@/lib/server/auth';
import { apiError, isMissingSchemaError, json, readJsonMutation } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';
import { loadCurriculum, type Lesson } from '@/lib/server/mektep';

export const dynamic = 'force-dynamic';

type Review = { lesson_slug: string; content_hash: string; status: 'published' | 'withdrawn'; note: string; reviewed_by: string | null; reviewed_at: string };
type Progress = { lesson_slug: string; read_at: string | null; assessed_at: string | null; practiced_at: string | null };
type LessonState = 'published' | 'changed' | 'withdrawn' | 'draft';

const slug = z.string().regex(/^ders-\d{2}$/);
const schema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('mark'), slug, step: z.enum(['read', 'assessed', 'practiced']), done: z.boolean() }).strict(),
  z.object({ action: z.literal('answer'), slug, key: z.string().regex(/^[dmu]\d{1,2}$/), body: z.string().max(5000) }).strict(),
  z.object({ action: z.literal('review'), slug, hash: z.string().regex(/^[0-9a-f]{64}$/), publish: z.boolean(), note: z.string().trim().max(1000) }).strict(),
]);

function stateOf(lesson: Lesson, review: Review | undefined): LessonState {
  if (!review) return 'draft';
  if (review.status === 'withdrawn') return 'withdrawn';
  return review.content_hash === lesson.hash ? 'published' : 'changed';
}

function questionCount(lesson: Lesson, prefix: 'd' | 'm' | 'u') {
  if (prefix === 'u') return 1;
  return lesson.sections.find((section) => section.key === (prefix === 'd' ? 'degerlendirme' : 'muhasebe'))?.items.length ?? 0;
}

export async function GET(request: NextRequest) {
  const limited = rateLimit(request, 'mektep-read', 120, 60_000);
  if (limited) return limited;
  const curriculum = loadCurriculum();
  const client = await createSupabaseServerClient();
  const user = client ? await verifiedUser(client) : null;

  const [reviewsResult, reviewerResult, progressResult] = await Promise.all([
    client ? client.from('mektep_reviews').select('lesson_slug,content_hash,status,note,reviewed_by,reviewed_at') : Promise.resolve({ data: [], error: null }),
    client && user ? client.rpc('is_mektep_reviewer') : Promise.resolve({ data: false, error: null }),
    client && user ? client.from('mektep_progress').select('lesson_slug,read_at,assessed_at,practiced_at').eq('user_id', user.id) : Promise.resolve({ data: [], error: null }),
  ]);
  if (reviewsResult.error && !isMissingSchemaError(reviewsResult.error)) return apiError('Mektep yüklenemedi.', 503);
  const schemaReady = !reviewsResult.error;
  const reviews = new Map(((reviewsResult.data ?? []) as Review[]).map((review) => [review.lesson_slug, review]));
  const reviewer = Boolean(reviewerResult.data);
  const progress = new Map(((progressResult.data ?? []) as Progress[]).map((row) => [row.lesson_slug, row]));

  const requested = request.nextUrl.searchParams.get('ders');
  if (requested) {
    const lesson = curriculum.lessons.find((item) => item.slug === requested);
    if (!lesson) return apiError('Ders bulunamadı.', 404);
    const review = reviews.get(lesson.slug);
    const state = stateOf(lesson, review);
    if (state !== 'published' && !reviewer) return apiError('Bu ders henüz incelemede; onaylandığında burada açılacak.', 403);
    const [answers, reviewerProfile] = await Promise.all([
      client && user ? client.from('mektep_answers').select('question_key,body,updated_at').eq('user_id', user.id).eq('lesson_slug', lesson.slug) : Promise.resolve({ data: [] }),
      client && user && review?.reviewed_by ? client.rpc('public_profiles', { _ids: [review.reviewed_by] }) : Promise.resolve({ data: [] }),
    ]);
    const index = curriculum.lessons.indexOf(lesson);
    const neighbour = (offset: number) => {
      const other = curriculum.lessons[index + offset];
      return other && (reviewer || stateOf(other, reviews.get(other.slug)) === 'published') ? { slug: other.slug, number: other.number, title: other.title } : null;
    };
    return json({
      signedIn: Boolean(user),
      reviewer,
      lesson,
      state,
      review: review ? { status: review.status, note: review.note, reviewed_at: review.reviewed_at, reviewer: ((reviewerProfile.data ?? []) as Array<{ full_name: string }>)[0]?.full_name ?? null } : null,
      reviewChecklist: reviewer ? curriculum.reviewChecklist : [],
      progress: progress.get(lesson.slug) ?? null,
      answers: Object.fromEntries(((answers.data ?? []) as Array<{ question_key: string; body: string }>).map((answer) => [answer.question_key, answer.body])),
      previous: neighbour(-1),
      next: neighbour(1),
    });
  }

  return json({
    signedIn: Boolean(user),
    reviewer,
    schemaReady,
    title: curriculum.title,
    subtitle: curriculum.subtitle,
    principle: curriculum.principle,
    lessons: curriculum.lessons.map((lesson) => {
      const row = progress.get(lesson.slug);
      return {
        slug: lesson.slug,
        number: lesson.number,
        title: lesson.title,
        mektep: lesson.mektep,
        purpose: lesson.sections.find((section) => section.key === 'amac')?.body ?? '',
        state: stateOf(lesson, reviews.get(lesson.slug)),
        progress: row ? { read: Boolean(row.read_at), assessed: Boolean(row.assessed_at), practiced: Boolean(row.practiced_at) } : null,
      };
    }),
  });
}

export async function POST(request: NextRequest) {
  const limited = rateLimit(request, 'mektep', 90, 60_000);
  if (limited) return limited;
  const body = await readJsonMutation(request, 8_000);
  if (!body.ok) return body.response;
  const parsed = schema.safeParse(body.body);
  if (!parsed.success) return apiError('İstek geçersiz.', 400);
  const client = await createSupabaseServerClient();
  if (!client) return apiError('Supabase bağlantısı yapılandırılmamış.', 503);
  const user = await verifiedUser(client);
  if (!user) return apiError('Oturum açmanız gerekiyor.', 401);
  const input = parsed.data;
  const lesson = loadCurriculum().lessons.find((item) => item.slug === input.slug);
  if (!lesson) return apiError('Ders bulunamadı.', 404);

  if (input.action === 'review') {
    // Approvals are bound to the exact text the reviewer read.
    if (input.hash !== lesson.hash) return apiError('Ders metni siz okurken güncellenmiş. Sayfayı yenileyip yeni metni inceleyin.', 409);
    const result = await client.rpc('mektep_review', { _slug: lesson.slug, _hash: lesson.hash, _publish: input.publish, _note: input.note });
    if (result.error) return apiError(result.error.message?.includes('not allowed') ? 'Dersleri yalnızca yöneticiler ve onaylı hocalar yayınlayabilir.' : 'İnceleme kaydedilemedi.', result.error.message?.includes('not allowed') ? 403 : 400);
    return json({ ok: true });
  }

  // Members may only work on lessons that are open to them.
  const review = await client.from('mektep_reviews').select('lesson_slug,content_hash,status,note,reviewed_by,reviewed_at').eq('lesson_slug', lesson.slug).maybeSingle();
  if (stateOf(lesson, (review.data ?? undefined) as Review | undefined) !== 'published') {
    const reviewer = await client.rpc('is_mektep_reviewer');
    if (!reviewer.data) return apiError('Bu ders henüz yayında değil.', 403);
  }

  if (input.action === 'mark') {
    const result = await client.rpc('mektep_mark', { _slug: lesson.slug, _step: input.step, _done: input.done });
    if (result.error) return apiError('İlerleme kaydedilemedi.', 400);
    return json({ ok: true });
  }

  const prefix = input.key[0] as 'd' | 'm' | 'u';
  const position = Number(input.key.slice(1));
  if (position < 1 || position > questionCount(lesson, prefix)) return apiError('Soru bulunamadı.', 404);
  const result = await client.rpc('mektep_save_answer', { _slug: lesson.slug, _key: input.key, _body: input.body });
  if (result.error) return apiError(result.error.message?.includes('too many') ? 'Kayıt sınırına ulaştınız.' : 'Cevap kaydedilemedi.', 400);
  return json({ ok: true });
}
