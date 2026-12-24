import { z } from 'zod';
import { youtubeId } from '@/lib/youtube';

const date = z.string().datetime({ offset: true });

// Varsayılan değer yok: gönderilmeyen alan kayıtta olduğu gibi kalır.
export const contentUpdateSchema = z.object({
  action: z.literal('update'),
  kind: z.enum(['lessons', 'library', 'events', 'hymns']),
  id: z.string().uuid(),
  title: z.string().trim().min(1).max(200).optional(),
  body: z.string().trim().max(20000).optional(),
  category: z.string().trim().max(100).optional(),
  source: z.string().trim().max(500).optional(),
  location: z.string().trim().max(300).optional(),
  audience: z.enum(['herkes', 'kadin', 'erkek']).optional(),
  principle: z.enum(['vefa', 'ilim', 'irfan', 'edep', 'muhabbet', 'tezkiye', 'istikamet', 'hizmet']).nullable().optional(),
  starts_at: date.optional(),
  ends_at: date.nullable().optional(),
  video: z.string().trim().max(300).optional(),
  featured_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  poet: z.string().trim().max(200).optional(),
  performer: z.string().trim().max(200).optional(),
}).strict();

type Row = Record<string, string | null>;

/** Yalnızca gönderilen ve o türe ait alanlardan güncelleme satırı kurar. */
export function contentUpdateRow(input: z.infer<typeof contentUpdateSchema>): { row: Row } | { error: string } {
  const row: Row = {};
  const put = (column: string, value: string | null | undefined) => { if (value !== undefined) row[column] = value; };
  const hasVideo = input.kind === 'lessons' || input.kind === 'hymns';
  put('title', input.title);
  put({ lessons: 'body', library: 'description', events: 'description', hymns: 'lyrics' }[input.kind], input.body);
  if (input.kind !== 'hymns') put('principle', input.principle);
  if (input.kind === 'lessons' || input.kind === 'library') { put('category', input.category); put('source', input.source); }
  if (hasVideo && input.video !== undefined) {
    const id = input.video ? youtubeId(input.video) : null;
    if (input.video && !id) return { error: 'YouTube bağlantısı tanınmadı.' };
    row.video_id = id;
  }
  if (input.kind === 'lessons') {
    put('featured_on', input.featured_on);
    if (row.video_id === null) {
      if (input.featured_on) return { error: 'Güne başlarken için YouTube bağlantısı gerekli.' };
      row.featured_on = null;
    }
  }
  if (input.kind === 'hymns') {
    if (row.video_id === null && input.body === '') return { error: 'Video bağlantısı ya da güfte gerekli.' };
    put('poet', input.poet); put('performer', input.performer);
  }
  if (input.kind === 'events') {
    if (input.starts_at && input.ends_at && new Date(input.ends_at) < new Date(input.starts_at)) return { error: 'Bitiş zamanı başlangıçtan önce olamaz.' };
    put('location', input.location); put('audience', input.audience); put('starts_at', input.starts_at); put('ends_at', input.ends_at);
  }
  return Object.keys(row).length ? { row } : { error: 'Değişen bir şey yok.' };
}
