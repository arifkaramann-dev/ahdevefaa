'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ArrowRight, Bell, Check, Copy, UserPlus } from 'lucide-react';
import { apiRequest, useWorkspace } from '@/components/providers';
import { WeeklyPrinciple } from '@/features/principles';
import { RemindersDialog, type ReminderSettings } from '@/features/routines';

export const WELCOME_KEY = 'ahde-hosgeldin';
export const INVITE_KEY = 'ahde-davet';

export function InviteCard() {
  const { session, notify } = useWorkspace();
  const [copied, setCopied] = useState(false);
  const username = session.profile?.username;
  if (!username) return null;
  async function share() {
    const link = `${window.location.origin}/register?davet=${encodeURIComponent(username!)}`;
    if (navigator.share) {
      try { await navigator.share({ title: 'Ahde Vefa', text: 'Gel, birlikte yürüyelim.', url: link }); } catch { /* kapatıldı */ }
      return;
    }
    try { await navigator.clipboard.writeText(link); setCopied(true); notify('Bağlantı kopyalandı.'); }
    catch { notify(link); }
  }
  return <section className="card profile-action-card invite-card">
    <h2>Bir yol arkadaşını çağır.</h2>
    <p className="muted">Bağlantınla gelen, sana kolayca arkadaşlık isteği gönderir.</p>
    <button type="button" className="button secondary" onClick={() => void share()}>{copied ? <><Check size={15} />Kopyalandı</> : <><Copy size={15} />Davet bağlantısı</>}</button>
  </section>;
}

type Found = { id: string; name: string; username: string; status: string };

export function WelcomePage() {
  const { session, loading } = useWorkspace();
  const router = useRouter();
  const [reminders, setReminders] = useState(false);
  const [settings, setSettings] = useState<ReminderSettings | null>(null);
  const [inviter, setInviter] = useState<Found | null>(null);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!session.user) return;
    void apiRequest('/api/reminders', 'GET').then((r) => setSettings(r.settings ?? null)).catch(() => undefined);
    const invite = window.localStorage.getItem(INVITE_KEY);
    if (invite && invite !== session.profile?.username) {
      void apiRequest(`/api/friends?q=${encodeURIComponent(invite)}`, 'GET').then((r) => {
        const match = ((r.results ?? []) as Found[]).find((person) => person.username === invite);
        if (match) setInviter(match);
      }).catch(() => undefined);
    }
  }, [session.user, session.profile?.username]);

  if (!loading && !session.user) return <div className="readable-page"><h1>Hoş geldin.</h1><Link href="/login" className="button">Giriş yap</Link></div>;

  async function befriend() {
    if (!inviter) return;
    try { await apiRequest('/api/friends', 'POST', { action: 'request', user_id: inviter.id }); setSent(true); }
    catch (err) { setError(err instanceof Error ? err.message : 'Gönderilemedi.'); }
  }
  function finish() {
    window.localStorage.setItem(WELCOME_KEY, '1');
    window.localStorage.removeItem(INVITE_KEY);
    router.push('/journey');
  }

  const first = session.profile?.full_name?.split(' ')[0] ?? '';
  return <article className="welcome-page">
    <header className="welcome-head">
      <small className="eyebrow">Hoş geldin</small>
      <h1>{first ? `${first}, kapı açık.` : 'Kapı açık.'}</h1>
    </header>

    <ol className="welcome-steps">
      <li>
        <span className="welcome-number">1</span>
        <div><h2>Bu hafta</h2><WeeklyPrinciple compact /></div>
      </li>
      <li>
        <span className="welcome-number">2</span>
        <div>
          <h2>Vakitler</h2>
          <p className="muted">İlini seç; istersen ezandan önce haber verelim.</p>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="button secondary" onClick={() => setReminders(true)}><Bell size={15} />{settings?.latitude != null ? `${settings.place || 'Konum'} · Değiştir` : 'Vakitleri ayarla'}</button>
            <Link href="/notifications" className="button ghost">Telefon bildirimleri</Link>
          </div>
        </div>
      </li>
      <li>
        <span className="welcome-number">3</span>
        <div>
          <h2>Yol arkadaşları</h2>
          {inviter && <div className="welcome-inviter">
            <p><strong>{inviter.name}</strong> seni çağırdı.</p>
            {inviter.status !== 'none' || sent ? <span className="tag">İstek gönderildi</span>
              : <button type="button" className="button" onClick={() => void befriend()}><UserPlus size={15} />Arkadaş ol</button>}
            {error && <p className="form-error">{error}</p>}
          </div>}
          <ul className="welcome-links">
            <li><Link href="/teacher">Hoca bul<ArrowRight size={14} /></Link></li>
            <li><Link href="/community">Kardeşlik<ArrowRight size={14} /></Link></li>
            <li><Link href="/hizmet-panosu">Hizmet panosu<ArrowRight size={14} /></Link></li>
          </ul>
        </div>
      </li>
    </ol>

    <button type="button" className="button welcome-finish" onClick={finish}>Bugün’e geç<ArrowRight size={16} /></button>
    {reminders && <RemindersDialog settings={settings} onClose={() => setReminders(false)} onSaved={(next) => setSettings(next)} />}
  </article>;
}

/** Davet bağlantısıyla gelen kişinin davet edenini kayıttan sonraya saklar. */
export function InviteCatcher() {
  useEffect(() => {
    const invite = new URLSearchParams(window.location.search).get('davet');
    if (invite && /^[a-zA-Z0-9_]{3,24}$/.test(invite)) window.localStorage.setItem(INVITE_KEY, invite.toLowerCase());
  }, []);
  return null;
}
