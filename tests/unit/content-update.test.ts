import { describe, expect, it } from 'vitest';
import { contentUpdateRow, contentUpdateSchema } from '@/lib/content-update';

const id = '00000000-0000-4000-8000-000000000001';
const row = (input: Record<string, unknown>) => contentUpdateRow(contentUpdateSchema.parse({ action: 'update', id, ...input }));

describe('content update', () => {
  it('touches only the fields that were sent', () => {
    expect(row({ kind: 'lessons', video: 'https://youtube.com/shorts/mIxdcOiHIZw?feature=share' })).toEqual({ row: { video_id: 'mIxdcOiHIZw' } });
    expect(row({ kind: 'library', body: '' })).toEqual({ row: { description: '' } });
    expect(row({ kind: 'events', ends_at: null })).toEqual({ row: { ends_at: null } });
  });
  it('ignores fields that belong to another kind', () => {
    expect(row({ kind: 'hymns', title: 'İlahi', category: 'x', principle: 'vefa', body: 'Güfte' })).toEqual({ row: { title: 'İlahi', lyrics: 'Güfte' } });
  });
  it('refuses broken links, a morning without video and empty changes', () => {
    expect(row({ kind: 'lessons', video: 'https://vimeo.com/1' })).toHaveProperty('error');
    expect(row({ kind: 'lessons', video: '', featured_on: '2026-12-24' })).toHaveProperty('error');
    expect(row({ kind: 'lessons', video: '' })).toEqual({ row: { video_id: null, featured_on: null } });
    expect(row({ kind: 'events', starts_at: '2026-12-24T10:00:00Z', ends_at: '2026-12-24T09:00:00Z' })).toHaveProperty('error');
    expect(row({ kind: 'lessons' })).toHaveProperty('error');
    expect(contentUpdateSchema.safeParse({ action: 'update', id, kind: 'lessons', teacher_id: id }).success).toBe(false);
  });
});
