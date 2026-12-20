import 'server-only';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Parses the curriculum markdown in content/mektep. Expected structure:
 *   # <ORDINAL> MEKTEP: <NAME>      followed by  ## <subtitle>
 *   ## DERS 01 — <TITLE>
 *   ### 1. Dersin amacı … ### 8. Kaynaklar
 *   # <APPENDIX TITLE>              (any top-level heading without "MEKTEP")
 * Each lesson's hash covers its exact text, so an approval is tied to the
 * version the reviewer read; any later edit sends the lesson back to review.
 */

export type SectionKey = 'amac' | 'kazanimlar' | 'anlatim' | 'ayetler' | 'uygulama' | 'muhasebe' | 'degerlendirme' | 'kaynaklar' | 'diger';
export type Section = { key: SectionKey; title: string; body: string; items: string[] };
export type Lesson = {
  slug: string;
  number: number;
  title: string;
  mektep: { number: number; name: string; subtitle: string };
  sections: Section[];
  hash: string;
};
export type Curriculum = { title: string; subtitle: string; intro: string; lessons: Lesson[]; reviewChecklist: string[]; principle: string };

const CONTENT_FILE = path.join(process.cwd(), 'content', 'mektep', 'ilk-paket.md');
const SMALL_WORDS = new Set(['ve', 'ile', 'ya', 'da', 'de', 'ki']);

/** "ESMAÜ'L-HÜSNA'YA GİRİŞ" → "Esmaü'l-Hüsna'ya Giriş" (Turkish-aware). */
export function titleCase(value: string) {
  return value
    .toLocaleLowerCase('tr-TR')
    .split(' ')
    .map((word, index) => (index > 0 && SMALL_WORDS.has(word) ? word : word.replace(/(^|-)(\p{L})/gu, (_, sep: string, ch: string) => sep + ch.toLocaleUpperCase('tr-TR'))))
    .join(' ');
}

function sectionKey(title: string): SectionKey {
  const t = title.toLocaleLowerCase('tr-TR');
  if (t.startsWith('dersin amacı')) return 'amac';
  if (t.startsWith('kazanım')) return 'kazanimlar';
  if (t.startsWith('konu anlatımı')) return 'anlatim';
  if (t.startsWith('ayet')) return 'ayetler';
  if (t.startsWith('uygulama')) return 'uygulama';
  if (t.startsWith('muhasebe')) return 'muhasebe';
  if (t.startsWith('değerlendirme')) return 'degerlendirme';
  if (t.startsWith('kaynak')) return 'kaynaklar';
  return 'diger';
}

function listItems(body: string) {
  return body.split('\n').map((line) => line.match(/^\s*(?:-|\d+\.)\s+(.*)$/)?.[1]?.trim()).filter((item): item is string => Boolean(item));
}

export function parseCurriculum(source: string): Curriculum {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const lessons: Lesson[] = [];
  const appendix = new Map<string, string[]>();
  let title = '';
  let subtitle = '';
  const intro: string[] = [];
  let mektep: Lesson['mektep'] | null = null;
  let mektepCount = 0;
  let pendingSubtitle = false;
  let lesson: { slug: string; number: number; title: string; raw: string[]; sections: Array<{ title: string; lines: string[] }> } | null = null;
  let appendixKey: string | null = null;

  const flush = () => {
    if (!lesson || !mektep) return;
    const raw = lesson.raw.filter((line) => line.trim() !== '---').join('\n').trim();
    lessons.push({
      slug: lesson.slug,
      number: lesson.number,
      title: titleCase(lesson.title),
      mektep,
      hash: createHash('sha256').update(raw).digest('hex'),
      sections: lesson.sections.map((section) => {
        const body = section.lines.filter((line) => line.trim() !== '---').join('\n').trim();
        return { key: sectionKey(section.title), title: section.title, body, items: listItems(body) };
      }),
    });
    lesson = null;
  };

  for (const line of lines) {
    const top = line.match(/^# (.+)$/);
    const second = line.match(/^## (.+)$/);
    const lessonHead = line.match(/^## DERS (\d{1,2})\s*[—–-]\s*(.+)$/);
    const sectionHead = line.match(/^### (?:\d+\.\s*)?(.+)$/);
    if (top) {
      flush();
      const heading = top[1].trim();
      const mektepHead = heading.match(/^(.+?)\s+MEKTEP:\s*(.+)$/);
      if (!title) { title = titleCase(heading); appendixKey = null; continue; }
      if (mektepHead) {
        mektepCount += 1;
        mektep = { number: mektepCount, name: titleCase(mektepHead[2].trim()), subtitle: '' };
        pendingSubtitle = true;
        appendixKey = null;
      } else {
        mektep = null;
        appendixKey = heading;
        appendix.set(heading, []);
      }
      continue;
    }
    if (lessonHead && mektep) {
      flush();
      pendingSubtitle = false;
      lesson = { slug: `ders-${lessonHead[1].padStart(2, '0')}`, number: Number(lessonHead[1]), title: lessonHead[2].trim(), raw: [line], sections: [] };
      continue;
    }
    if (second && !lesson) {
      if (pendingSubtitle && mektep) { mektep.subtitle = second[1].trim(); pendingSubtitle = false; }
      else if (!subtitle && !mektep && !appendixKey) subtitle = second[1].trim();
      continue;
    }
    if (lesson) {
      lesson.raw.push(line);
      if (sectionHead) lesson.sections.push({ title: sectionHead[1].trim(), lines: [] });
      else lesson.sections.at(-1)?.lines.push(line);
      continue;
    }
    if (appendixKey) appendix.get(appendixKey)?.push(line);
    else if (!mektep && line.trim() && line.trim() !== '---') intro.push(line.trim());
  }
  flush();

  const checklistEntry = [...appendix.entries()].find(([key]) => key.toLocaleLowerCase('tr-TR').includes('yayınlama'));
  const principleLine = [...appendix.values()].flat().find((line) => line.includes('temel ilkesi'));
  return {
    title,
    subtitle,
    intro: intro.join('\n'),
    lessons,
    reviewChecklist: checklistEntry ? listItems(checklistEntry[1].join('\n')) : [],
    principle: principleLine ? principleLine.replace(/\*\*[^*]+\*\*\s*/, '').trim() : '',
  };
}

let cache: { mtime: number; value: Curriculum } | null = null;

/** Reads and parses the curriculum, re-reading only when the file changes. */
export function loadCurriculum(): Curriculum {
  const mtime = fs.statSync(CONTENT_FILE).mtimeMs;
  if (cache && cache.mtime === mtime) return cache.value;
  const value = parseCurriculum(fs.readFileSync(CONTENT_FILE, 'utf8'));
  cache = { mtime, value };
  return value;
}
