'use client';

import { BookOpen, CalendarDays, CheckSquare, GraduationCap } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useWorkspace } from '@/components/providers';
import { RoutinesPage } from '@/features/routines';
import { JourneySection } from './journey';
import { StudySection } from './study';
import './personal.css';

type Area = 'today' | 'records' | 'books' | 'lessons';
const areas: Array<{ id: Area; label: string; hint: string; icon: typeof CalendarDays }> = [
  { id: 'today', label: 'Bugün', hint: 'Vakitler ve görevler', icon: CheckSquare },
  { id: 'records', label: 'Kayıtlarım', hint: 'Hâl ve ibadet', icon: CalendarDays },
  { id: 'books', label: 'Kitaplığım', hint: 'Okuma ve düşünceler', icon: BookOpen },
  { id: 'lessons', label: 'Derslerim', hint: 'Görevler ve ilerleme', icon: GraduationCap },
];

export function UnifiedJourneyPage() {
  const [area, setArea] = useState<Area>('today');
  const { session, data, dataError, refresh, mutate } = useWorkspace();
  const firstName = session.profile?.full_name?.split(' ')[0];
  const today = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' }).format(new Date());
  const canShowRecords = Boolean(session.user && session.schemaReady && (session.role !== 'member' || data.connection?.active));
  return <section className="unified-journey">
    <header className="study-room-header">
      <div className="study-room-title">
        <p className="eyebrow">Çalışma odası</p>
        <h1>{firstName ? <>Hoş geldin, <em>{firstName}.</em></> : 'Yolculuğum'}</h1>
        <p>Bugünün işleri, okumaların ve gönlünden geçenler aynı masada. Buradaki her şey yalnızca sana açıktır.</p>
      </div>
      {session.user && <dl className="study-room-ledger">
        <div><dt>Bugün</dt><dd>{today}</dd></div>
        <div><dt>Hocam</dt><dd>{session.user ? data.connection?.active ? <Link href="/teacher">Bağlı · panele git</Link> : <Link href="/teacher">Henüz bağlı değil</Link> : '—'}</dd></div>
        <div><dt>Mektep</dt><dd><Link href="/mektep">Derslere devam et</Link></dd></div>
      </dl>}
    </header>
    {!session.user ? <section className="study-room-guest">
      <p>Çalışma odası, giriş yaptığında açılan kişisel alanındır. İçinde dört bölüm var:</p>
      <ul>{areas.map(({ id, label, hint, icon: Icon }) => <li key={id}><Icon size={18} /><strong>{label}</strong><span>{hint}</span></li>)}</ul>
      <div className="first-steps-actions"><Link href="/register" className="button">Hesap aç</Link><Link href="/login" className="text-link">Hesabım var, giriş yap</Link></div>
    </section> : <>
    <nav className="unified-journey-tabs" aria-label="Yolculuğum bölümleri">{areas.map(({ id, label, hint, icon: Icon }) => <button type="button" key={id} className={area === id ? 'active' : ''} onClick={() => setArea(id)}><Icon size={18} /><span><strong>{label}</strong><small>{hint}</small></span></button>)}</nav>
    <div className="unified-journey-content">
      {area === 'today' && <RoutinesPage />}
      {area === 'records' && (dataError ? <section className="card unified-access-note"><h2>Kayıtların yüklenemedi</h2><p>{dataError}</p><button type="button" className="button" onClick={() => void refresh()}>Yeniden dene</button></section> : canShowRecords ? <JourneySection data={data} mutateAction={mutate} /> : <section className="card unified-access-note"><h2>Kayıtların için güvenli başlangıç</h2><p>Hâl ve ibadet kayıtları, hesabın ve kişisel alanın hazır olduğunda burada görünür.</p></section>)}
      {area === 'books' && <StudySection mode="books" />}
      {area === 'lessons' && <StudySection mode="lessons" />}
    </div>
    </>}
  </section>;
}
