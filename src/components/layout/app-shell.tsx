'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ChevronRight, GraduationCap, HeartHandshake, Home, LockKeyhole, Menu, MessageCircle, ShieldCheck, Sprout, UserRound, X } from 'lucide-react';
import { apiRequest, useWorkspace } from '@/components/providers';
import { NotificationsButton } from '@/features/messaging';
import { ThemePicker } from '@/components/theme-picker';
import { Logo } from '@/components/brand/semse';

export const NAVIGATION = [
  { href: '/dergah', title: 'Dergâh akışı', short: 'Akış', icon: Home },
  { href: '/conversations', title: 'Sohbetler', icon: MessageCircle },
  { href: '/meclis', title: 'Okuma Meclisi', short: 'Meclis', icon: GraduationCap },
  { href: '/journey', title: 'Yolculuğum', icon: Sprout },
  { href: '/community', title: 'Kardeşlik', icon: HeartHandshake },
  { href: '/teacher', title: 'Hocam', icon: UserRound },
];
const ROLES = { member: 'Üye', dervish: 'Derviş', teacher: 'Hoca', admin: 'Yönetici' };

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { session } = useWorkspace();
  const isActive = (href: string) => path === href || (href === '/community' && path === '/messages');
  const [menuOpen, setMenuOpen] = useState(false);
  const signedInId = session.user?.id;
  // "Çevrim içi" means anywhere in the app, not only on the Kardeşlik page.
  useEffect(() => {
    if (!signedInId) return;
    const ping = () => { if (document.visibilityState === 'visible') apiRequest('/api/presence', 'POST', { action: 'ping' }).catch(() => undefined); };
    ping();
    const timer = window.setInterval(ping, 120_000);
    document.addEventListener('visibilitychange', ping);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', ping); };
  }, [signedInId]);
  const current = (path === '/messages' ? 'Kardeşlik' : NAVIGATION.find(n => n.href === path)?.title) || (path === '/login' ? 'Giriş yap' : path === '/register' ? 'Aramıza katıl' : path === '/admin' ? 'Yönetim' : path === '/notifications' ? 'Bildirimlerim' : path === '/' ? 'Ana sayfa' : path === '/profile' ? 'Profilim' : 'Ahde Vefa');
  const date = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());
  return <div className="app-shell">
    <a className="skip-link" href="#main-content">İçeriğe geç</a>
    {menuOpen && <button className="sidebar-backdrop" onClick={() => setMenuOpen(false)} aria-label="Menüyü kapat" />}
    <aside className={`sidebar ${menuOpen ? 'is-open' : ''}`} aria-label="Ana menü">
      <Link href="/" className="brand" onClick={() => setMenuOpen(false)}>
        <Logo size={40} />
        <div><strong>Ahde Vefa</strong><span>Dijital dergâh</span></div>
      </Link>
      <p className="nav-eyebrow">Menü</p>
      <button className="close-menu icon-button" onClick={() => setMenuOpen(false)} aria-label="Menüyü kapat"><X size={21} /></button>
      <nav className="main-navigation" aria-label="Ana menü">{NAVIGATION.map(({ href, title, icon: Icon }, index) => <Link key={href} href={href} onClick={() => setMenuOpen(false)} className={`nav-link ${isActive(href) ? 'active' : ''}`} aria-current={isActive(href) ? 'page' : undefined}>
        <span className="nav-number" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span><Icon size={18} strokeWidth={1.5} /><span>{title}</span>
      </Link>)}{session.user && session.role === 'admin' && <Link href="/admin" onClick={() => setMenuOpen(false)} className={`nav-link ${path === '/admin' ? 'active' : ''}`} aria-current={path === '/admin' ? 'page' : undefined}><ShieldCheck size={19} strokeWidth={1.6} /><span>Yönetim</span></Link>}</nav>
      <div className="sidebar-bottom"><ThemePicker compact />
        <div className="sidebar-thought"><p>Yanlışlıktan değil,<br /><em>yalnızlıktan.</em></p></div>
        <Link href={session.user ? '/profile' : '/login'} className="sidebar-user"><span className="avatar-initial">{session.profile?.full_name?.charAt(0) || 'V'}</span><div><strong>{session.profile?.full_name || (session.user ? 'Yol arkadaşımız' : 'Bir yol arkadaşlığı')}</strong><small>{session.user ? ROLES[session.role] : 'Giriş yap veya aramıza katıl'}</small></div><ChevronRight size={15} /></Link>
      </div>
    </aside>
    <div className="app-main">
      <header className="topbar">
        <div className="topbar-left"><button className="mobile-menu-button icon-button" onClick={() => setMenuOpen(true)} aria-label="Ana menüyü aç"><Menu size={22} /></button><Link href="/" className="breadcrumb-brand">Ahde Vefa</Link><span className="breadcrumb-divider" aria-hidden="true">—</span><span className="breadcrumb-title">{current}</span></div>
        <div className="topbar-right"><span className="header-date">{date}</span><NotificationsButton /><Link href="/privacy" className="privacy-badge" aria-label="Mahremiyet ilkeleri"><LockKeyhole size={14} /><span>Güvenle, yan yana</span></Link></div>
      </header>
      <main id="main-content" className="page-container"><div key={path} className="page-enter">{children}</div></main>
      <footer className="app-footer"><span>Ahde Vefa · Gönülden gönüle bir yol</span><div><Link href="/privacy">Mahremiyet</Link><Link href="/roadmap">Geliştirme aşamaları</Link></div></footer>
    </div>
    <nav className="bottom-nav" aria-label="Mobil ana menü">{[NAVIGATION[0], NAVIGATION[2], NAVIGATION[3], NAVIGATION[4]].map(item => <Link key={item.href} href={item.href} className={isActive(item.href) ? 'active' : ''} aria-current={isActive(item.href) ? 'page' : undefined}><item.icon size={21} strokeWidth={1.7} /><span>{'short' in item ? item.short : item.title}</span></Link>)}<button onClick={() => setMenuOpen(true)} aria-expanded={menuOpen}><Menu size={21} /><span>Menü</span></button></nav>
  </div>;
}
