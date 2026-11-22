import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PersonalPage } from '@/features/personal';
import { FuturePage, PrivacyPage, RoadmapPage, RulesPage, type FutureSection } from '@/features/info/info-pages';

const titles: Record<string, string> = { journey: 'Yolculuğum', wirds: 'Virdlerim', dreams: 'Rüyalarım', reflections: 'Muhasebem', conversations: 'Sohbetler', community: 'Kardeşlik', teacher: 'Hocam', library: 'Kütüphane', privacy: 'Mahremiyet', roadmap: 'Geliştirme aşamaları', rules: 'Topluluk yaklaşımı' };
export const dynamicParams = false;
export function generateStaticParams() { return Object.keys(titles).map(section => ({ section })); }
export async function generateMetadata({ params }: { params: Promise<{ section: string }> }): Promise<Metadata> { const { section } = await params; return { title: titles[section] || 'Ahde Vefa' }; }
export default async function Page({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (['journey', 'wirds', 'dreams', 'reflections'].includes(section)) return <PersonalPage section={section as 'journey' | 'wirds' | 'dreams' | 'reflections'} />;
  if (['conversations', 'community', 'teacher', 'library'].includes(section)) return <FuturePage section={section as FutureSection} />;
  if (section === 'privacy') return <PrivacyPage />;
  if (section === 'roadmap') return <RoadmapPage />;
  if (section === 'rules') return <RulesPage />;
  notFound();
}
