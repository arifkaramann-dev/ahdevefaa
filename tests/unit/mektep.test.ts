import { describe, expect, it } from 'vitest';
import { loadCurriculum, parseCurriculum, titleCase } from '@/lib/server/mektep';

describe('mektep curriculum', () => {
  const curriculum = loadCurriculum();

  it('finds all 15 lessons across five mektep, each with the eight sections', () => {
    expect(curriculum.lessons).toHaveLength(15);
    expect(curriculum.lessons.map((lesson) => lesson.slug)).toEqual(Array.from({ length: 15 }, (_, i) => `ders-${String(i + 1).padStart(2, '0')}`));
    expect([...new Set(curriculum.lessons.map((lesson) => lesson.mektep.name))]).toEqual(['Şeriat', 'Tarikat', 'Hakikat', 'Marifet', 'İmar ve Maişet']);
    for (const lesson of curriculum.lessons) {
      const keys = lesson.sections.map((section) => section.key);
      expect(keys, lesson.slug).toEqual(['amac', 'kazanimlar', 'anlatim', 'ayetler', 'uygulama', 'muhasebe', 'degerlendirme', 'kaynaklar']);
      expect(lesson.sections.find((s) => s.key === 'muhasebe')!.items.length, lesson.slug).toBeGreaterThanOrEqual(3);
      expect(lesson.sections.find((s) => s.key === 'degerlendirme')!.items.length, lesson.slug).toBeGreaterThanOrEqual(3);
      expect(lesson.hash).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  it('reads titles, subtitles and the review checklist', () => {
    expect(curriculum.lessons[0].title).toBe("İslam'a Giriş");
    expect(curriculum.lessons[9].title).toBe("Allah'ı Tanımak: Esmaü'l-Hüsna'ya Giriş");
    expect(curriculum.lessons[0].mektep.subtitle).toBe('İlim ve İstikamet');
    expect(curriculum.lessons[14].mektep.number).toBe(5);
    expect(curriculum.reviewChecklist).toHaveLength(7);
    expect(curriculum.principle).toContain('doğru kaynaktan öğrenmeyi');
  });

  it('changes a lesson hash only when that lesson changes', () => {
    const source = `# PAKET\n# BİRİNCİ MEKTEP: ŞERİAT\n## Alt\n## DERS 01 — BİR\n### 1. Dersin amacı\nA\n---\n## DERS 02 — İKİ\n### 1. Dersin amacı\nB\n`;
    const before = parseCurriculum(source).lessons;
    const after = parseCurriculum(source.replace('\nB\n', '\nB değişti\n')).lessons;
    expect(after[0].hash).toBe(before[0].hash);
    expect(after[1].hash).not.toBe(before[1].hash);
  });

  it('title-cases Turkish text', () => {
    expect(titleCase('İMAR VE MAİŞET')).toBe('İmar ve Maişet');
    expect(titleCase('İNSAN NEDİR?')).toBe('İnsan Nedir?');
  });
});
