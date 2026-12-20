'use client';

import { BookOpen, CalendarDays, CheckSquare, GraduationCap } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useWorkspace } from '@/components/providers';
import { MakamHeader } from '@/components/makam';
import { RoutinesPage } from '@/features/routines';
import { JourneySection } from './journey';
import { StudySection } from './study';
import './personal.css';

type Area = 'today' | 'records' | 'books' | 'lessons';
const areas: Array<{ id: Area; label: string; hint: string; icon: typeof CalendarDays }> = [
  { id: 'today', label: 'Bugün', hint: 'İstikamet', icon: CheckSquare },
  { id: 'records', label: 'Hâl defteri', hint: 'Tezkiye', icon: CalendarDays },
  { id: 'books', label: 'Kitaplığım', hint: 'İrfan', icon: BookOpen },
  { id: 'lessons', label: 'Derslerim', hint: 'Vefa', icon: GraduationCap },
];

export function UnifiedJourneyPage() {
  const [area, setArea] = useState<Area>('today');
  // /journey?alan=kayitlar opens the Hâl defteri directly (it is listed under Tezkiye).
  useEffect(() => { if (new URLSearchParams(window.location.search).get('alan') === 'kayitlar') setArea('records'); }, []);
  const { session, data, dataError, refresh, mutate } = useWorkspace();
  const firstName = session.profile?.full_name?.split(' ')[0];
  const today = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' }).format(new Date());
  const canShowRecords = Boolean(session.user && session.schemaReady && (session.role !== 'member' || data.connection?.active));
  return <section className="unified-journey">
    <header className="study-room-header">
      <div className="study-room-title">
        <MakamHeader room="/journey" title={firstName ? <>Bugün, <em>{firstName}.</em></> : 'Bugün'} />
      </div>
      {session.user && <dl className="study-room-ledger">
        <div><dt>Tarih</dt><dd>{today}</dd></div>
        <div><dt>Hocam</dt><dd>{session.user ? data.connection?.active ? <Link href="/teacher">Bağlı</Link> : <Link href="/teacher">Bir hoca bul</Link> : '—'}</dd></div>
        <div><dt>Meclis</dt><dd><Link href="/meclis">Okumaya dön</Link></dd></div>
      </dl>}
    </header>
    {!session.user ? <section className="study-room-guest">
      <p>Yalnız sana ait bir oda.</p>
      <ul>{areas.map(({ id, label, hint, icon: Icon }) => <li key={id}><Icon size={18} /><strong>{label}</strong><span>{hint}</span></li>)}</ul>
      <div className="first-steps-actions"><Link href="/register" className="button">Hesap aç</Link><Link href="/login" className="text-link">Hesabım var, giriş yap</Link></div>
    </section> : <>
    <nav className="unified-journey-tabs" aria-label="Yolculuğum bölümleri">{areas.map(({ id, label, hint, icon: Icon }) => <button type="button" key={id} className={area === id ? 'active' : ''} onClick={() => setArea(id)}><Icon size={18} /><span><strong>{label}</strong><small>{hint}</small></span></button>)}</nav>
    <div className="unified-journey-content">
      {area === 'today' && <RoutinesPage />}
      {area === 'records' && (dataError ? <section className="card unified-access-note"><h2>Kayıtların yüklenemedi</h2><p>{dataError}</p><button type="button" className="button" onClick={() => void refresh()}>Yeniden dene</button></section> : canShowRecords ? <JourneySection data={data} mutateAction={mutate} /> : <section className="card unified-access-note"><h2>Defterin henüz kapalı</h2><p>Bir hocaya bağlandığında açılır. <Link href="/teacher" className="text-link">Hocam</Link></p></section>)}
      {area === 'books' && <StudySection mode="books" />}
      {area === 'lessons' && <StudySection mode="lessons" />}
    </div>
    </>}
  </section>;
}
