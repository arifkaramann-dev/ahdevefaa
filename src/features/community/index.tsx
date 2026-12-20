'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiRequest, useWorkspace } from '@/components/providers';
import { MessagesPage } from '@/features/messaging';
import { SocialPage } from '@/features/social';

type HubTab = 'feed' | 'messages' | 'friends';
const PRESENCE_MS = 60_000;

// Kardeşlik: akış, mesajlar ve arkadaşlar tek çatı altında; çevrim içi kardeşler üstte görünür.
export function CommunityHub({ initialTab = 'feed' }: { initialTab?: HubTab }) {
  const { session, notify } = useWorkspace();
  const userId = session.user?.id;
  const [tab, setTab] = useState<HubTab>(initialTab);
  const [online, setOnline] = useState<string[]>([]);
  const [visible, setVisible] = useState(true);
  const [names, setNames] = useState<Record<string, string>>({});

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('tab') === 'friends') setTab('friends');
    else if (params.get('c')) setTab('messages');
  }, []);

  const refresh = useCallback(async () => {
    if (document.visibilityState !== 'visible') return;
    try {
      await apiRequest('/api/presence', 'POST', { action: 'ping' });
      const result = await apiRequest('/api/presence', 'GET');
      setOnline(result.online ?? []);
      setVisible(result.visible !== false);
    } catch { /* çevrim içi bilgisi isteğe bağlıdır */ }
  }, []);
  useEffect(() => {
    if (!userId) return;
    void refresh();
    const timer = window.setInterval(() => { void refresh(); }, PRESENCE_MS);
    document.addEventListener('visibilitychange', refresh);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', refresh); };
  }, [userId, refresh]);

  // Çevrim içi kişilerin adları: yazışılabilen kişiler listesinden alınır.
  useEffect(() => {
    if (!userId || !online.length) return;
    apiRequest('/api/messages', 'GET').then((inbox) => {
      setNames(Object.fromEntries((inbox.contacts ?? []).map((contact: { id: string; name: string }) => [contact.id, contact.name])));
    }).catch(() => undefined);
  }, [userId, online.length]);

  async function toggleVisibility() {
    const next = !visible;
    try {
      await apiRequest('/api/presence', 'POST', { action: 'visibility', show: next });
      setVisible(next);
      notify(next ? 'Çevrim içi olduğunuz kardeşlerinize görünecek.' : 'Çevrim içi durumunuz gizlendi.');
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Durum güncellenemedi.');
    }
  }

  const onlineSet = useMemo(() => new Set(online), [online]);
  const signedIn = Boolean(userId);
  const messagesTab = tab === 'friends' ? 'friends' : 'messages';

  return <section className="readable-page" style={{ maxWidth: 1080 }}>
    <div className="eyebrow">BİRBİRİMİZİN YANINDA</div>
    <h1>Kardeşlik</h1>
    <p>Dertleşmek, destek olmak ve dua istemek için sakin bir alan; yazışmalar ve arkadaşlarınız da burada. Mesajlar yalnızca konuşmadaki kişilere görünür.</p>

    {signedIn && <div className="chip-row" role="tablist" aria-label="Kardeşlik bölümleri">
      <button type="button" role="tab" className="chip" aria-selected={tab === 'feed'} onClick={() => setTab('feed')}>Akış</button>
      <button type="button" role="tab" className="chip" aria-selected={tab === 'messages'} onClick={() => setTab('messages')}>Mesajlar</button>
      <button type="button" role="tab" className="chip" aria-selected={tab === 'friends'} onClick={() => setTab('friends')}>Arkadaşlar</button>
    </div>}

    {signedIn && <div className="card online-strip" aria-live="polite">
      <div className="row spread">
        <strong>Şu an çevrim içi{online.length ? ` (${online.length})` : ''}</strong>
        <button type="button" className="text-link" onClick={() => void toggleVisibility()}>{visible ? 'Durumumu gizle' : 'Durumumu göster'}</button>
      </div>
      {online.length
        ? <div className="chip-row" style={{ marginTop: 8 }}>{online.map((id) => <span className="tag" key={id}><span className="online-dot" aria-hidden="true" />{names[id] ?? 'Yol arkadaşı'}</span>)}</div>
        : <p className="muted" style={{ margin: '6px 0 0' }}>Şu an çevrim içi bir kardeşiniz görünmüyor. Yalnızca yazışabildiğiniz kişiler görünür.</p>}
      {!visible && <small className="muted">Durumunuz gizli; siz de kimseye çevrim içi görünmüyorsunuz.</small>}
    </div>}

    <div style={{ marginTop: 18 }}>
      {(!signedIn || tab === 'feed') && <div style={{ maxWidth: 830, margin: '0 auto' }}><SocialPage area="community" embedded /></div>}
      {signedIn && tab !== 'feed' && <MessagesPage embedded tab={messagesTab} onTabChange={setTab} online={onlineSet} />}
    </div>
  </section>;
}
