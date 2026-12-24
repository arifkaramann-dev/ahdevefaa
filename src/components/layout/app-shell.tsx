'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ChevronRight, GraduationCap, HeartHandshake, Home, LockKeyhole, Menu, ShieldCheck, Sprout, X } from 'lucide-react';
import { apiRequest, useWorkspace } from '@/components/providers';
import { NotificationsButton } from '@/features/messaging';
import { ThemePicker } from '@/components/theme-picker';
import { Logo } from '@/components/brand/semse';
import { FeedbackButton } from '@/components/feedback-button';
import { GenderPrompt } from '@/components/gender-prompt';
import { SocialLinks } from '@/components/social-links';
import { PRINCIPLES, placeOf } from '@/lib/principles';

// Daily rooms for the phone's bottom bar; the full index is grouped by the eight principles.
const BOTTOM = [
  { href: '/journey', title: 'Bugün', icon: Sprout },
  { href: '/dergah', title: 'Akış', icon: Home },
  { href: '/community', title: 'Kardeşlik', icon: HeartHandshake },
  { href: '/meclis', title: 'Meclis', icon: GraduationCap },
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
  const place = placeOf(path);
  const current = place ? (place.room ? `${place.principle.name} — ${place.room.title}` : place.principle.name)
    : path === '/login' ? 'Giriş yap' : path === '/register' ? 'Aramıza katıl' : path === '/admin' ? 'Yönetim' : path === '/notifications' ? 'Bildirimlerim' : path === '/' ? 'Ana sayfa' : path === '/profile' ? 'Profilim' : 'Ahde Vefa';
  const date = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());
  return <div className="app-shell">
    <a className="skip-link" href="#main-content">İçeriğe geç</a>
    {menuOpen && <button className="sidebar-backdrop" onClick={() => setMenuOpen(false)} aria-label="Menüyü kapat" />}
    <aside className={`sidebar ${menuOpen ? 'is-open' : ''}`} aria-label="Ana menü">
      <Link href="/" className="brand" onClick={() => setMenuOpen(false)}>
        <Logo size={40} />
        <div><strong>Ahde Vefa</strong><span>Dijital dergâh <em className="beta-badge" title="Yapım aşamasında; aksayan bir şey görürsen haber ver.">Beta</em></span></div>
      </Link>
      <button className="close-menu icon-button" onClick={() => setMenuOpen(false)} aria-label="Menüyü kapat"><X size={21} /></button>
      <nav className="main-navigation makam-nav" aria-label="Ana menü">
        <Link href="/journey" onClick={() => setMenuOpen(false)} className={`nav-link nav-today ${isActive('/journey') ? 'active' : ''}`} aria-current={isActive('/journey') ? 'page' : undefined}><Sprout size={17} strokeWidth={1.6} /><span>Bugün</span></Link>
        <Link href="/dergah" onClick={() => setMenuOpen(false)} className={`nav-link nav-today ${isActive('/dergah') ? 'active' : ''}`} aria-current={isActive('/dergah') ? 'page' : undefined}><Home size={17} strokeWidth={1.6} /><span>Akış</span></Link>
        {PRINCIPLES.map((p) => <div key={p.slug} className={`makam-group ${place?.principle.slug === p.slug ? 'is-current' : ''}`}>
          <Link href={`/${p.slug}`} onClick={() => setMenuOpen(false)} className={`makam-group-title ${path === `/${p.slug}` ? 'active' : ''}`} aria-current={path === `/${p.slug}` ? 'page' : undefined}><span className="nav-number">{p.numeral}</span>{p.name}</Link>
          <ul>{p.rooms.filter((r) => r.href !== '/journey' && r.href !== '/dergah').map((r) => <li key={r.href}><Link href={r.href} onClick={() => setMenuOpen(false)} className={`makam-room ${isActive(r.href) ? 'active' : ''}`} aria-current={isActive(r.href) ? 'page' : undefined}>{r.title}</Link></li>)}</ul>
        </div>)}
        {session.user && session.role === 'admin' && <Link href="/admin" onClick={() => setMenuOpen(false)} className={`nav-link nav-admin ${path === '/admin' ? 'active' : ''}`} aria-current={path === '/admin' ? 'page' : undefined}><ShieldCheck size={17} strokeWidth={1.6} /><span>Yönetim</span></Link>}
      </nav>
      <div className="sidebar-bottom"><ThemePicker compact />
        <Link href={session.user ? '/profile' : '/login'} className="sidebar-user"><span className="avatar-initial">{session.profile?.full_name?.charAt(0) || 'V'}</span><div><strong>{session.profile?.full_name || (session.user ? 'Yol arkadaşımız' : 'Bir yol arkadaşlığı')}</strong><small>{session.user ? ROLES[session.role] : 'Giriş yap veya aramıza katıl'}</small></div><ChevronRight size={15} /></Link>
      </div>
    </aside>
    <div className="app-main">
      <header className="topbar">
        <div className="topbar-left"><button className="mobile-menu-button icon-button" onClick={() => setMenuOpen(true)} aria-label="Ana menüyü aç"><Menu size={22} /></button><Link href="/" className="breadcrumb-brand">Ahde Vefa <em className="beta-badge">Beta</em></Link><span className="breadcrumb-divider" aria-hidden="true">—</span><span className="breadcrumb-title">{current}</span></div>
        <div className="topbar-right"><span className="header-date">{date}</span><NotificationsButton /><Link href="/privacy" className="privacy-badge" aria-label="Mahremiyet ilkeleri"><LockKeyhole size={14} /><span>Güvenle, yan yana</span></Link></div>
      </header>
      <main id="main-content" className="page-container"><div key={path} className="page-enter">{children}</div></main>
      <FeedbackButton />
      <GenderPrompt />
      <footer className="app-footer"><span>Ahde Vefa · Gönülden gönüle bir yol</span><div><Link href="/rules">Adab</Link><Link href="/privacy">Mahremiyet</Link><SocialLinks /></div></footer>
    </div>
    <nav className="bottom-nav" aria-label="Mobil ana menü">{BOTTOM.map(item => <Link key={item.href} href={item.href} className={isActive(item.href) ? 'active' : ''} aria-current={isActive(item.href) ? 'page' : undefined}><item.icon size={21} strokeWidth={1.7} /><span>{item.title}</span></Link>)}<button onClick={() => setMenuOpen(true)} aria-expanded={menuOpen}><Menu size={21} /><span>Menü</span></button></nav>
  </div>;
}
