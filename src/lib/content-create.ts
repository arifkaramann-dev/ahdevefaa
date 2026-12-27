import { z } from 'zod';
import { youtubeId } from '@/lib/youtube';

const date = z.string().datetime({ offset: true }).nullable().optional();

// Dört tür aynı şemayı paylaşır ve form yalnızca kendi alanlarını gönderir. Tek bir türe ait alan burada
// zorunlu tutulursa ötekiler kaydedilemez; onların zorunluluğunu contentCreateRow denetler.
export const contentCreateSchema = z.object({
  action: z.literal('create'),
  kind: z.enum(['lessons', 'library', 'events', 'hymns']),
  title: z.string().trim().min(1).max(200),
  body: z.string().trim().max(20000).default(''),
  category: z.string().trim().max(100).default(''),
  source: z.string().trim().max(500).default(''),
  location: z.string().trim().max(300).default(''),
  audience: z.enum(['kadin', 'erkek']).optional(),
  principle: z.enum(['vefa', 'ilim', 'irfan', 'edep', 'muhabbet', 'tezkiye', 'istikamet', 'hizmet']).nullable().optional(),
  starts_at: date,
  ends_at: date,
  is_published: z.boolean().default(true),
  video: z.string().trim().max(300).default(''),
  featured_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  poet: z.string().trim().max(200).default(''),
  performer: z.string().trim().max(200).default(''),
}).strict();

type Row = Record<string, string | boolean | null>;

/** Yeni içeriği, türünün tablosuna yazılacak satıra çevirir. */
export function contentCreateRow(input: z.infer<typeof contentCreateSchema>, userId: string, isTeacher: boolean): { row: Row } | { error: string } {
  const { title, body, category, source, is_published } = input;
  const principle = input.principle ?? null;
  const teacherId = isTeacher ? userId : null;
  if (input.kind === 'library') return { row: { owner_id: userId, teacher_id: teacherId, title, description: body, category, source, is_published, principle } };
  if (input.kind === 'events') {
    if (!input.audience) return { error: 'Buluşmanın kimler için olduğunu seç.' };
    if (!input.starts_at) return { error: 'Buluşmanın başlangıç zamanı gerekli.' };
    if (input.ends_at && new Date(input.ends_at) < new Date(input.starts_at)) return { error: 'Bitiş zamanı başlangıçtan önce olamaz.' };
    return { row: { created_by: userId, host_teacher_id: teacherId, title, description: body, location: input.location, audience: input.audience, starts_at: input.starts_at, ends_at: input.ends_at ?? null, is_published, principle } };
  }
  const video_id = input.video ? youtubeId(input.video) : null;
  if (input.video && !video_id) return { error: 'YouTube bağlantısı tanınmadı.' };
  if (input.kind === 'hymns') {
    if (!video_id && !body) return { error: 'Video bağlantısı ya da güfte gerekli.' };
    return { row: { owner_id: userId, title, lyrics: body, poet: input.poet, performer: input.performer, video_id, is_published } };
  }
  if (input.featured_on && !video_id) return { error: 'Güne başlarken için YouTube bağlantısı gerekli.' };
  return { row: { teacher_id: userId, title, body, category, source, is_published, video_id, featured_on: input.featured_on ?? null, principle } };
}
