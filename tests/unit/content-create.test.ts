import { describe, expect, it } from 'vitest';
import { contentCreateRow, contentCreateSchema } from '@/lib/content-create';

const me = '00000000-0000-4000-8000-000000000001';
// Formun her tür için gönderdiği ortak alanlar (src/features/content).
const form = { action: 'create', is_published: true, title: 'Başlık', body: 'Kısa not', category: 'Terbiye, Dava adamı', source: 'Bir sohbet (Instagram: @hesap)', principle: 'tezkiye' };
const create = (fields: Record<string, unknown>) => contentCreateRow(contentCreateSchema.parse({ ...form, ...fields }), me, true);

describe('content create', () => {
  it('accepts what the form sends for every kind', () => {
    expect(create({ kind: 'lessons', video: '[https://youtu.be/dQw4w9WgXcQ]', featured_on: '2026-12-28' })).toEqual({ row: {
      teacher_id: me, title: 'Başlık', body: 'Kısa not', category: 'Terbiye, Dava adamı', source: 'Bir sohbet (Instagram: @hesap)',
      is_published: true, video_id: 'dQw4w9WgXcQ', featured_on: '2026-12-28', principle: 'tezkiye',
    } });
    expect(create({ kind: 'lessons', video: '', featured_on: null })).toMatchObject({ row: { video_id: null, featured_on: null } });
    expect(create({ kind: 'hymns', video: '', poet: 'Yunus Emre', performer: '', principle: null })).toMatchObject({ row: { owner_id: me, lyrics: 'Kısa not', poet: 'Yunus Emre' } });
    expect(create({ kind: 'library' })).toMatchObject({ row: { owner_id: me, description: 'Kısa not' } });
    expect(create({ kind: 'events', location: '', audience: 'kadin', starts_at: '2027-01-02T17:00:00.000Z', ends_at: null })).toMatchObject({ row: { created_by: me, audience: 'kadin' } });
  });
  it('asks for what a kind really needs', () => {
    const start = '2027-01-02T17:00:00.000Z';
    expect(create({ kind: 'events', starts_at: start })).toEqual({ error: 'Buluşmanın kimler için olduğunu seç.' });
    expect(create({ kind: 'events', audience: 'erkek', starts_at: null })).toHaveProperty('error');
    expect(create({ kind: 'events', audience: 'erkek', starts_at: start, ends_at: '2027-01-02T16:00:00.000Z' })).toHaveProperty('error');
    expect(create({ kind: 'lessons', video: 'https://vimeo.com/1', featured_on: null })).toEqual({ error: 'YouTube bağlantısı tanınmadı.' });
    expect(create({ kind: 'lessons', video: '', featured_on: '2026-12-28' })).toHaveProperty('error');
    expect(create({ kind: 'hymns', video: '', body: '' })).toHaveProperty('error');
    expect(contentCreateSchema.safeParse({ ...form, kind: 'events', audience: 'herkes', starts_at: start }).success).toBe(false);
  });
});
