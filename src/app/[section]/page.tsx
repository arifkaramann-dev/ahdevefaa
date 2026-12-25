import type { Metadata } from 'next';
import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { PersonalPage } from '@/features/personal';
import { PrivacyPage, RulesPage } from '@/features/info/info-pages';
import { MakamPage } from '@/features/makam';
import { PRINCIPLES } from '@/lib/principles';
import { TeacherPage, AdminPage } from '@/features/teacher';
import { SocialPage } from '@/features/social';
import { NotificationsPage } from '@/features/messaging';
import { CommunityHub } from '@/features/community';
import { ContentPage, LettersPage } from '@/features/content';
import { UnifiedJourneyPage } from '@/features/personal/UnifiedJourneyPage';
import { MektepPage } from '@/features/mektep';
import { AhitPage, HizmetPage } from '@/features/principles';
import { WelcomePage } from '@/features/welcome';
import { SatrancPage } from '@/features/satranc';

const titles: Record<string, string> = {
  dergah: 'Dergâh akışı', routines: 'Rutinlerim', journey: 'Bugün', wirds: 'Vird defteri', books: 'Kitaplığım', lessons: 'Derslerim', dreams: 'Rüya defteri',
  reflections: 'Muhasebe', conversations: 'Sohbetler', community: 'Kardeşlik',
  teacher: 'Hocam', library: 'Kütüphane', messages: 'Mesajlarım', notifications: 'Bildirimlerim',
  events: 'Buluşmalar', ilahiler: 'İlahiler', meclis: 'Okuma Meclisi', letters: 'Mektuplar', admin: 'Yönetim',
  privacy: 'Mahremiyet', rules: 'Adab', ahit: 'Ahitlerim', 'hizmet-panosu': 'Hizmet panosu', 'hos-geldin': 'Hoş geldin', satranc: 'Ariflerin satrancı',
  ...Object.fromEntries(PRINCIPLES.map((p) => [p.slug, p.name])),
};
export const dynamicParams = false;
export function generateStaticParams() { return Object.keys(titles).map(section => ({ section })); }
export async function generateMetadata({ params }: { params: Promise<{ section: string }> }): Promise<Metadata> {
  const { section } = await params;
  return { title: titles[section] || 'Ahde Vefa' };
}
export default async function Page({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (section === 'routines' || section === 'journey') return <UnifiedJourneyPage />;
  if (['journey', 'wirds', 'books', 'lessons', 'dreams', 'reflections'].includes(section)) {
    return <PersonalPage section={section as 'journey' | 'wirds' | 'books' | 'lessons' | 'dreams' | 'reflections'} />;
  }
  if (section === 'dergah') return <SocialPage area="dergah" />;
  if (section === 'community') return <CommunityHub initialTab="feed" />;
  if (section === 'teacher') return <TeacherPage />;
  if (section === 'admin') return <AdminPage />;
  if (section === 'messages') return <CommunityHub initialTab="messages" />;
  if (section === 'notifications') return <NotificationsPage />;
  if (section === 'conversations') return <ContentPage section="lessons" />;
  if (section === 'library') return <ContentPage section="library" />;
  if (section === 'events') return <ContentPage section="events" />;
  if (section === 'ilahiler') return <ContentPage section="hymns" />;
  if (section === 'letters') return <LettersPage />;
  if (section === 'meclis') return <Suspense><MektepPage /></Suspense>;
  if (section === 'privacy') return <PrivacyPage />;
  if (section === 'satranc') return <SatrancPage />;
  if (section === 'ahit') return <AhitPage />;
  if (section === 'hos-geldin') return <WelcomePage />;
  if (section === 'hizmet-panosu') return <HizmetPage />;
  if (PRINCIPLES.some((p) => p.slug === section)) return <MakamPage slug={section} />;
  if (section === 'rules') return <RulesPage />;
  notFound();
}
