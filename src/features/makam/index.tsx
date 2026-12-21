'use client';

import Link from 'next/link';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useWorkspace } from '@/components/providers';
import { SourcedQuote } from '@/components/makam';
import { PRINCIPLES, principleBySlug } from '@/lib/principles';
import type { WorkspaceData } from '@/lib/types';
import { PracticeBlock, PrincipleShelf } from '@/features/principles';

function weekStart() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.toLocaleDateString('sv-SE');
}

/** What the person's own records show for this principle this week: traces, never a score. */
function traces(slug: string, data: WorkspaceData): string[] {
  const since = weekStart();
  const inWeek = (date: string) => date.slice(0, 10) >= since;
  const lines: string[] = [];
  if (slug === 'istikamet') {
    const prayers = data.prayers.filter((p) => p.completed && inWeek(p.date)).length;
    const wirdDays = new Set(data.wirdLogs.filter((l) => inWeek(l.date)).map((l) => l.date)).size;
    if (prayers) lines.push(`${prayers} vakit namaz`);
    if (wirdDays) lines.push(`${wirdDays} gün vird`);
  }
  if (slug === 'tezkiye') {
    const moods = data.moods.filter((m) => new Date(m.recorded_at).toLocaleDateString('sv-SE') >= since).length;
    const reflections = data.reflections.filter((r) => inWeek(r.date)).length;
    if (reflections) lines.push(`${reflections} muhasebe`);
    if (moods) lines.push(`${moods} hâl kaydı`);
  }
  if (slug === 'irfan') {
    const dreams = data.dreams.filter((d) => inWeek(d.date)).length;
    if (dreams) lines.push(`${dreams} rüya`);
  }
  if (slug === 'vefa' && data.connection?.active) lines.push('Bir hocaya bağlısın');
  return lines;
}

export function MakamPage({ slug }: { slug: string }) {
  const { session, data } = useWorkspace();
  const principle = principleBySlug(slug)!;
  const index = PRINCIPLES.indexOf(principle);
  const previous = PRINCIPLES[index - 1];
  const next = PRINCIPLES[index + 1];
  const personal = Boolean(session.user && session.schemaReady);
  const mine = personal ? traces(slug, data) : [];
  const hasTraceArea = ['istikamet', 'tezkiye', 'irfan', 'vefa'].includes(slug);

  return <article className="makam-page">
    <header className="makam-hero">
      <span className="makam-numeral" aria-hidden="true">{principle.numeral}</span>
      <div>
        <Link href="/#ilkeler" className="makam-index">Sekiz ilke</Link>
        <h1>{principle.name}</h1>
        <p className="makam-meaning">{principle.meaning}</p>
      </div>
    </header>
    <SourcedQuote quote={principle.quote} className="makam-quote is-large" />
    <PracticeBlock slug={principle.slug} />

    <section className="makam-rooms" aria-label={`${principle.name} bölümleri`}>
      {principle.rooms.map((room) => <Link key={room.href} href={room.href} className="makam-room-card">
        <h2>{room.title}</h2>
        <p>{room.quote.text.split('\n')[0]}</p>
        <small>{room.quote.source}</small>
        <ArrowRight size={18} className="makam-room-arrow" aria-hidden="true" />
      </Link>)}
    </section>

    {personal && hasTraceArea && <section className="makam-traces" aria-label="Bu haftaki izlerin">
      <h2>Bu hafta</h2>
      {mine.length ? <ul>{mine.map((line) => <li key={line}>{line}</li>)}</ul> : <p>Henüz bir iz yok.</p>}
    </section>}

    <PrincipleShelf slug={principle.slug} />

    <nav className="makam-pager" aria-label="İlkeler arası geçiş">
      {previous ? <Link href={`/${previous.slug}`}><ArrowLeft size={15} /><span><small>{previous.numeral}</small>{previous.name}</span></Link> : <span />}
      {next ? <Link href={`/${next.slug}`} className="is-next"><span><small>{next.numeral}</small>{next.name}</span><ArrowRight size={15} /></Link> : <Link href="/" className="is-next"><span><small>—</small>Ana sayfa</span><ArrowRight size={15} /></Link>}
    </nav>
  </article>;
}
