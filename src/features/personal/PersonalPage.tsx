'use client';

import Link from 'next/link';
import { BookHeart, BookOpen, CalendarDays, ClipboardCheck, CloudMoon, GraduationCap, HeartHandshake, LockKeyhole } from 'lucide-react';
import { useWorkspace } from '@/components/providers';
import { MakamHeader } from '@/components/makam';
import type { SessionState, WorkspaceData } from '@/lib/types';
import { JourneySection } from './journey';
import { WirdsSection } from './wirds';
import { DreamsSection } from './dreams';
import { ReflectionsSection } from './reflections';
import { StudySection } from './study';
import './personal.css';

export type PersonalSection = 'journey' | 'wirds' | 'dreams' | 'reflections' | 'books' | 'lessons';

const sections: { id: PersonalSection; href: string; label: string; short: string; icon: typeof CalendarDays }[] = [
  { id: 'journey', href: '/journey', label: 'Bugün', short: 'İstikamet', icon: CalendarDays },
  { id: 'wirds', href: '/wirds', label: 'Vird defteri', short: 'İstikamet', icon: BookHeart },
  { id: 'dreams', href: '/dreams', label: 'Rüya defteri', short: 'İrfan', icon: CloudMoon },
  { id: 'reflections', href: '/reflections', label: 'Muhasebe', short: 'Tezkiye', icon: ClipboardCheck },
  { id: 'books', href: '/books', label: 'Kitaplığım', short: 'İrfan', icon: BookOpen },
  { id: 'lessons', href: '/lessons', label: 'Derslerim', short: 'Vefa', icon: GraduationCap },
];

const copy: Record<PersonalSection, { title: string }> = {
  journey: { title: 'Hâl defteri' },
  wirds: { title: 'Vird defteri' },
  dreams: { title: 'Rüya defteri' },
  reflections: { title: 'Muhasebe' },
  books: { title: 'Kitaplığım' },
  lessons: { title: 'Derslerim' },
};

function LoadingRoom() {
  return <div className="personal-skeleton" role="status" aria-label="Kişisel oda yükleniyor"><span /><span /><span /></div>;
}

function AccessMessage({ session }: { session: SessionState }) {
  if (!session.user) {
    return <section className="personal-gate card" aria-labelledby="personal-gate-title">
      <span className="personal-gate-mark"><HeartHandshake size={23} aria-hidden="true" /></span>
      <h2 id="personal-gate-title">Önce giriş yap</h2>
      <p>Defterin hesabınla açılır.</p>
      <div className="personal-gate-actions"><Link className="button" href="/login">Giriş yap</Link><Link className="button secondary" href="/register">Hesap oluştur</Link></div>
    </section>;
  }
  if (!session.schemaReady) {
    return <section className="personal-gate card" aria-labelledby="personal-gate-title">
      <span className="personal-gate-mark"><LockKeyhole size={22} aria-hidden="true" /></span>
<h2 id="personal-gate-title">Defterin hazırlanıyor</h2>
      <p>Birazdan açılacak.</p>
      <p className="personal-gate-note">Uzun sürerse yöneticiye haber ver.</p>
    </section>;
  }
  if (session.role === 'member') {
    return <section className="personal-gate card" aria-labelledby="personal-gate-title">
      <span className="personal-gate-mark"><HeartHandshake size={23} aria-hidden="true" /></span>
      <h2 id="personal-gate-title">Bu defter bir hocaya bağlanınca açılır</h2>
      <div className="personal-gate-actions"><Link className="button" href="/teacher">Bir hoca bul</Link></div>
    </section>;
  }
  return null;
}

export function PersonalPage({ section }: { section: PersonalSection }) {
  const { session, data, dataError, loading, refresh, mutate } = useWorkspace();
  const active = copy[section];
  const hasActiveTeacherConnection = Boolean(data?.connection?.active);
  const blocked = !session.user || !session.schemaReady || (session.role === 'member' && !hasActiveTeacherConnection);
  return (
    <section className="personal-room">
      <header className="personal-page-head">
        <div className="personal-head-copy"><MakamHeader room={`/${section}`} title={active.title} /></div>
      </header>
      {!loading && session.user && !blocked && <div className="personal-connection-bar"><span className="personal-connection-dot" /><div><strong>Hocana bağlısın.</strong><span>Neyi paylaşacağına sen karar verirsin.</span></div><Link href="/teacher">Hocam</Link></div>}
      {loading ? <LoadingRoom /> : dataError ? <section className="personal-gate card" aria-labelledby="personal-data-error-title"><span className="personal-gate-mark"><LockKeyhole size={22} aria-hidden="true" /></span><p className="eyebrow">Veri bağlantısı</p><h2 id="personal-data-error-title">Kişisel kayıtlar yüklenemedi</h2><p>{dataError}</p><button type="button" className="button" onClick={() => void refresh()}>Yeniden dene</button></section> : blocked ? <AccessMessage session={session} /> : <AuthorizedSection section={section} data={data} mutate={mutate} />}
    </section>
  );
}

function AuthorizedSection({ section, data, mutate }: { section: PersonalSection; data: WorkspaceData; mutate: ReturnType<typeof useWorkspace>['mutate'] }) {
  if (section === 'journey') return <JourneySection data={data} mutateAction={mutate} />;
  if (section === 'wirds') return <WirdsSection data={data} mutateAction={mutate} />;
  if (section === 'dreams') return <DreamsSection data={data} mutateAction={mutate} />;
  if (section === 'books') return <StudySection mode="books" />;
  if (section === 'lessons') return <StudySection mode="lessons" />;
  return <ReflectionsSection data={data} mutateAction={mutate} />;
}
