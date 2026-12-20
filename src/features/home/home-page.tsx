'use client';

import Link from 'next/link';
import { ArrowDown, ArrowRight, Check, LockKeyhole } from 'lucide-react';
import { useWorkspace } from '@/components/providers';
import { Semse } from '@/components/brand/semse';
import { DergahScene } from '@/components/brand/dergah-scene';
import { SourcedQuote } from '@/components/makam';
import { PRINCIPLES } from '@/lib/principles';
import { PRAYERS } from '@/lib/types';

const TODAY_QUOTE = PRINCIPLES.find((p) => p.slug === 'istikamet')!.rooms[0].quote;

export function HomePage() {
  const { session, data } = useWorkspace();
  const date = new Date();
  const day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const personalReady = !!session.user && session.schemaReady && session.role !== 'member';
  const latestMood = data.moods.find(m => new Date(m.recorded_at).toLocaleDateString('sv-SE') === day);
  const prayed = (p: string) => data.prayers.some(e => e.date === day && e.prayer === p && e.completed);
  const completed = PRAYERS.filter(prayed).length;
  const gregorian = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' }).format(date);
  let hijri = '';
  try { hijri = new Intl.DateTimeFormat('tr-TR-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', year: 'numeric' }).format(date); } catch { /* older engines */ }
  const firstName = session.profile?.full_name?.split(' ')[0];
  const primary = personalReady
    ? { href: '/journey', label: 'Bugüne geç' }
    : session.user ? { href: '/teacher', label: 'Bir hoca bul' } : { href: '/register', label: 'Halkaya katıl' };

  return <div className="home">
    <section className="entrance" aria-labelledby="entrance-title">
      <aside className="entrance-margin" aria-label="Bugün">
        <span className="margin-label">{firstName ? `Hoş geldin, ${firstName}` : 'Hoş geldin'}</span>
        <p className="margin-date">{gregorian}{hijri && <><br /><span>{hijri}</span></>}</p>
      </aside>
      <div className="entrance-text">
        <p className="entrance-kicker">Ahde Vefa</p>
        <h1 id="entrance-title"><span className="line-quiet">Başımıza ne geldiyse</span><span className="line-strong">yanlışlıkla değil,</span><em>yalnızlıkla geldi.</em></h1>
        <div className="entrance-actions">
          <Link href={primary.href} className="button">{primary.label}<ArrowRight size={17} /></Link>
          {session.user ? <a href="#ilkeler" className="text-link">Sekiz ilke <ArrowDown size={15} /></a> : <Link href="/login" className="text-link">Hesabım var, giriş yap</Link>}
        </div>
      </div>
      <DergahScene doorHref={primary.href} doorLabel={primary.label} />
    </section>

    <section className="principles" id="ilkeler" aria-labelledby="principles-title">
      <header className="folio"><h2 id="principles-title">Sekiz ilke</h2><span className="folio-rule" /></header>
      <ol className="principle-index">{PRINCIPLES.map((p) => <li key={p.slug}>
        <Link href={`/${p.slug}`} className="principle-head"><span className="principle-number">{p.numeral}</span><strong>{p.name}</strong><span className="principle-meaning">{p.meaning}</span></Link>
        <ul className="principle-rooms">{p.rooms.map((room) => <li key={room.href}><Link href={room.href}>{room.title}</Link></li>)}</ul>
      </li>)}</ol>
    </section>

    <section className="today" id="bugun" aria-labelledby="today-title">
      <header className="folio"><h2 id="today-title">Bugün</h2><span className="folio-rule" /></header>
      <div className="today-grid">
        <SourcedQuote quote={TODAY_QUOTE} className="makam-quote reflection-quote" />
        <div className="today-ledger">
          <div className="ledger-row">
            <h3>Gönlün nasıl?</h3>
            {latestMood && <p>Bugün: {latestMood.mood}</p>}
            <Link href={personalReady ? '/journey?alan=kayitlar' : '/login'} className="text-link strong">{personalReady ? 'Hâlini yaz' : 'Giriş yap'}<ArrowRight size={15} /></Link>
            <small className="privacy-inline"><LockKeyhole size={12} />Yalnız sen</small>
          </div>
          <div className="ledger-row">
            <div className="ledger-heading"><h3>Beş vakit</h3>{personalReady && <span className="ledger-count">{completed} / 5</span>}</div>
            <ol className="prayer-line">{PRAYERS.map(p => <li key={p}><Link href="/journey" aria-label={`${p} namazı${prayed(p) ? ', kılındı' : ''}`} className={prayed(p) ? 'done' : ''}><span>{prayed(p) ? <Check size={13} /> : null}</span>{p}</Link></li>)}</ol>
          </div>
        </div>
      </div>
    </section>

    <footer className="colophon"><Semse size={22} /><p>Yanlışlıktan değil, yalnızlıktan.</p><Link href="/community" className="text-link">Kardeşlik <ArrowRight size={15} /></Link></footer>
  </div>;
}
