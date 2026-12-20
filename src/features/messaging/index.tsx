'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Bell, Check, LogOut, Mic, Paperclip, Pencil, Send, Square, Trash2, UserMinus, UserPlus, Users, X } from 'lucide-react';
import { apiRequest, useWorkspace } from '@/components/providers';

type Message = { id: string; conversation_id: string; sender_id: string; body: string; kind: 'text' | 'audio' | 'file'; created_at: string; read_at?: string | null };
type Attachment = { message_id: string; storage_path: string; mime_type: string; file_name: string | null };
type Conversation = { id: string; kind: 'direct' | 'group'; title: string; updated_at: string; unread: number; isOwner: boolean; members: Array<{ id: string; name: string; role: string }>; relation?: Relation | null; canSend: boolean };
type Contact = { id: string; relation: Relation; name: string; hasConversation: boolean };
type Inbox = { conversations: Conversation[]; messages: Message[]; attachments: Attachment[]; contacts: Contact[] };
type Notification = { id: string; kind: string; title: string; body: string; link: string; read_at: string | null; created_at: string };

const POLL_MS = 15_000;

function usePolling(callback: () => void, enabled: boolean, interval: number) {
  useEffect(() => {
    if (!enabled) return;
    const tick = () => { if (document.visibilityState === 'visible') callback(); };
    const timer = window.setInterval(tick, interval);
    document.addEventListener('visibilitychange', tick);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', tick); };
  }, [callback, enabled, interval]);
}

function timeLabel(value: string) {
  const date = new Date(value);
  const today = new Date().toDateString() === date.toDateString();
  return today ? date.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }) : date.toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function NotificationsButton() {
  const { session } = useWorkspace();
  const [count, setCount] = useState(0);
  const load = useCallback(() => {
    fetch('/api/notifications', { credentials: 'include', cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((d) => setCount(d?.unread || 0)).catch(() => undefined);
  }, []);
  useEffect(() => { if (session.user) load(); else setCount(0); }, [session.user, load]);
  usePolling(load, Boolean(session.user), 60_000);
  useEffect(() => {
    const onRead = () => load();
    window.addEventListener('ahde:notifications-changed', onRead);
    return () => window.removeEventListener('ahde:notifications-changed', onRead);
  }, [load]);
  if (!session.user) return null;
  return <Link href="/notifications" className="bell-button" aria-label={count ? `Bildirimler, ${count} okunmamış` : 'Bildirimler'}>
    <Bell size={17} />{count > 0 && <span className="bell-count">{count > 99 ? '99+' : count}</span>}
  </Link>;
}

const PREFERENCE_LABELS: Array<[string, string]> = [
  ['message', 'Yeni mesajlar'],
  ['audio_message', 'Sesli mesajlar ve dosyalar'],
  ['friend', 'Arkadaşlık istekleri'],
  ['assignment', 'Hocamdan gelen vazifeler'],
  ['teacher_approval', 'Hoca başvurusu ve bağlantı haberleri'],
  ['comment', 'Paylaşımlarıma gelen yorumlar'],
  ['announcement', 'Duyurular'],
  ['lesson', 'Yeni sohbet ve buluşmalar'],
  ['special_day', 'Mübarek gün ve gece tebrikleri'],
];

export function NotificationPreferences() {
  const { session, notify, refresh } = useWorkspace();
  const saved = session.profile?.notification_preferences ?? {};
  const [value, setValue] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setValue(Object.fromEntries(PREFERENCE_LABELS.map(([key]) => [key, saved[key] !== false])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(saved)]);
  if (!session.user) return null;
  async function save() {
    setBusy(true);
    try {
      await apiRequest('/api/profile', 'PATCH', { notification_preferences: value });
      await refresh();
      notify('Bildirim tercihleri kaydedildi.');
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Tercihler kaydedilemedi.');
    } finally {
      setBusy(false);
    }
  }
  return <section className="card profile-action-card">
    <h2>Bildirim tercihleri</h2>
    <PushDeviceToggle />
    <p className="muted">Hangi durumlarda haberdar edilmek istediğinizi seçin. Kapattığınız konular ne uygulamada ne telefonda bildirilir.</p>
    {PREFERENCE_LABELS.map(([key, label]) => <label className="check-label" style={{ margin: '10px 0', fontSize: 13 }} key={key}><input type="checkbox" checked={value[key] ?? true} onChange={(e) => setValue({ ...value, [key]: e.target.checked })} /><span>{label}</span></label>)}
    <button className="button secondary" disabled={busy} onClick={() => void save()}>{busy ? 'Kaydediliyor…' : 'Tercihleri kaydet'}</button>
  </section>;
}

function base64ToUint8(value: string) {
  const padded = (value + '='.repeat((4 - (value.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(padded);
  return Uint8Array.from(raw, (char) => char.charCodeAt(0));
}

type PushState = 'loading' | 'unsupported' | 'ios-install' | 'server-off' | 'denied' | 'off' | 'on';

/** Turns phone/desktop notifications on or off for this device. */
export function PushDeviceToggle() {
  const { notify } = useWorkspace();
  const [state, setState] = useState<PushState>('loading');
  const [publicKey, setPublicKey] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
      const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
        if (!cancelled) setState(ios && !standalone ? 'ios-install' : 'unsupported');
        return;
      }
      try {
        const config = await fetch('/api/push', { cache: 'no-store' }).then((response) => response.json()) as { enabled: boolean; publicKey: string };
        if (cancelled) return;
        if (!config.enabled) { setState('server-off'); return; }
        setPublicKey(config.publicKey);
        if (Notification.permission === 'denied') { setState('denied'); return; }
        const registration = await navigator.serviceWorker.ready;
        const existing = await registration.pushManager.getSubscription();
        if (existing) {
          // The server may have dropped this device (expired endpoint): re-register it.
          const json = existing.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
          const ok = await apiRequest('/api/push', 'POST', { action: 'subscribe', endpoint: json.endpoint, keys: { p256dh: json.keys?.p256dh, auth: json.keys?.auth } }).then(() => true, () => false);
          if (!cancelled) setState(ok ? 'on' : 'off');
          return;
        }
        if (!cancelled) setState('off');
      } catch {
        if (!cancelled) setState('unsupported');
      }
    })();
    return () => { cancelled = true; };
  }, []);
  async function enable() {
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') { setState(permission === 'denied' ? 'denied' : 'off'); return; }
      const registration = await navigator.serviceWorker.ready;
      // Always start from a fresh subscription: an old one may be bound to another key or expired.
      const previous = await registration.pushManager.getSubscription();
      if (previous) await previous.unsubscribe().catch(() => undefined);
      const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64ToUint8(publicKey) });
      const json = subscription.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
      await apiRequest('/api/push', 'POST', { action: 'subscribe', endpoint: json.endpoint, keys: { p256dh: json.keys?.p256dh, auth: json.keys?.auth } });
      setState('on');
      await apiRequest('/api/push', 'POST', { action: 'test' });
      notify('Bildirimler bu cihazda açıldı. Birkaç saniye içinde bir deneme bildirimi gelecek.');
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Bildirimler açılamadı.');
    } finally {
      setBusy(false);
    }
  }
  async function disable() {
    setBusy(true);
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        await apiRequest('/api/push', 'POST', { action: 'unsubscribe', endpoint: subscription.endpoint }).catch(() => undefined);
        await subscription.unsubscribe();
      }
      setState('off');
      notify('Bu cihazda telefon bildirimleri kapatıldı.');
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Bildirimler kapatılamadı.');
    } finally {
      setBusy(false);
    }
  }
  const text: Record<PushState, string> = {
    loading: 'Bu cihazın bildirim durumu kontrol ediliyor…',
    unsupported: 'Bu tarayıcı telefon bildirimlerini desteklemiyor. Uygulama içindeki zil simgesinden bildirimlerinizi görebilirsiniz.',
    'ios-install': 'iPhone ve iPad’de bildirim almak için önce Safari’de Paylaş → “Ana Ekrana Ekle” ile Ahde Vefa’yı ana ekrana ekleyin, sonra oradan açıp bu düğmeye dokunun.',
    'server-off': 'Telefon bildirimleri sunucuda henüz etkinleştirilmedi. Uygulama içi bildirimler çalışıyor.',
    denied: 'Bu cihazda bildirim izni reddedilmiş. Açmak için tarayıcı veya telefon ayarlarından Ahde Vefa sitesine bildirim izni verin.',
    off: 'Mesaj, vazife, yeni sohbet ve mübarek gün bildirimleri uygulama kapalıyken de bu cihaza gelsin.',
    on: 'Bu cihaz bildirim alıyor.',
  };
  return <div className="push-device">
    <div><strong>Bu cihazda telefon bildirimleri</strong><p className="muted">{text[state]}</p></div>
    {state === 'off' && <button className="button" disabled={busy || !publicKey} onClick={() => void enable()}>{busy ? 'Açılıyor…' : 'Bildirimleri aç'}</button>}
    {state === 'on' && <div className="row" style={{ gap: 6 }}><button className="button secondary" disabled={busy} onClick={() => void enable()}>Deneme gönder</button><button className="button secondary" disabled={busy} onClick={() => void disable()}>{busy ? 'Kapatılıyor…' : 'Bu cihazda kapat'}</button></div>}
  </div>;
}

function AttachmentView({ attachment, own }: { attachment: Attachment | undefined; own: boolean }) {
  if (!attachment) return <em>Dosya hazırlanıyor…</em>;
  const url = `/api/files?path=${encodeURIComponent(attachment.storage_path)}`;
  if (attachment.mime_type.startsWith('audio/')) return <audio controls preload="none" src={url} />;
  if (attachment.mime_type.startsWith('image/')) return <a href={url} target="_blank" rel="noreferrer"><img src={url} alt={attachment.file_name || 'Görsel'} style={{ maxWidth: 220, borderRadius: 8, display: 'block' }} /></a>;
  return <a href={url} target="_blank" rel="noreferrer" style={{ color: own ? '#f5f3ea' : undefined }}>📎 {attachment.file_name || 'Dosyayı aç'}</a>;
}

type Relation = 'hoca' | 'talebe' | 'arkadas' | 'yoldas';
const RELATION_LABEL: Record<Relation, string> = { hoca: 'Hocam', talebe: 'Talebem', arkadas: 'Arkadaşım', yoldas: 'Aynı halkadan' };

type MessagesTab = 'messages' | 'friends';

export function MessagesPage({ embedded = false, tab: controlledTab, onTabChange, online }: { embedded?: boolean; tab?: MessagesTab; onTabChange?: (tab: MessagesTab) => void; online?: ReadonlySet<string> }) {
  const { session, notify, confirm, prompt } = useWorkspace();
  const [ownTab, setOwnTab] = useState<MessagesTab>('messages');
  const tab = controlledTab ?? ownTab;
  const setTab = useCallback((next: MessagesTab) => { setOwnTab(next); onTabChange?.(next); }, [onTabChange]);
  const isOnline = (id: string) => Boolean(online?.has(id));
  const [inbox, setInbox] = useState<Inbox>({ conversations: [], messages: [], attachments: [], contacts: [] });
  const [activeId, setActiveId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [sending, setSending] = useState(false);
  const [recording, setRecording] = useState(false);
  const [groupDialog, setGroupDialog] = useState<'create' | 'add' | null>(null);
  const [showMembers, setShowMembers] = useState(false);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const fileInput = useRef<HTMLInputElement | null>(null);
  const threadEnd = useRef<HTMLDivElement | null>(null);
  const userId = session.user?.id;

  // Deep links from notifications: /messages?c=<conversation> or ?tab=friends.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (!embedded && params.get('tab') === 'friends') setTab('friends');
    const conversation = params.get('c');
    if (conversation) setActiveId(conversation);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const load = useCallback(async () => {
    try {
      const next: Inbox = await apiRequest('/api/messages', 'GET');
      setInbox(next);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Mesajlar yüklenemedi.');
    } finally {
      setLoaded(true);
    }
  }, []);
  useEffect(() => { if (userId) void load(); }, [userId, load]);
  usePolling(() => { void load(); }, Boolean(userId) && tab === 'messages', POLL_MS);

  const active = inbox.conversations.find((conversation) => conversation.id === activeId) ?? null;
  const thread = inbox.messages.filter((message) => message.conversation_id === activeId).slice().reverse();
  const nameOf = (id: string) => (id === userId ? 'Siz' : active?.members.find((member) => member.id === id)?.name ?? inbox.contacts.find((contact) => contact.id === id)?.name ?? 'Yol arkadaşı');

  useEffect(() => {
    threadEnd.current?.scrollIntoView({ block: 'end' });
    if (active && active.unread > 0) {
      void apiRequest('/api/messages', 'POST', { action: 'read', conversation_id: active.id }).then(() => {
        window.dispatchEvent(new Event('ahde:notifications-changed'));
        void load();
      }).catch(() => undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId, thread.length]);
  useEffect(() => { setShowMembers(false); }, [activeId]);

  async function post(payload: Record<string, unknown>, success?: string) {
    try {
      const result = await apiRequest('/api/messages', 'POST', payload);
      await load();
      if (success) notify(success);
      return result;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'İşlem tamamlanamadı.');
      return null;
    }
  }

  async function start(contactId: string) {
    const result = await post({ action: 'start', other_user_id: contactId });
    if (result?.conversation_id) { setActiveId(result.conversation_id); setTab('messages'); }
  }

  async function send() {
    const body = draft.trim();
    if (!body || !activeId) return;
    setSending(true);
    const result = await post({ action: 'send', conversation_id: activeId, body });
    if (result) setDraft('');
    setSending(false);
  }

  async function uploadAndAttach(file: Blob, kind: 'audio' | 'file', fileName: string) {
    if (!activeId) return;
    setSending(true);
    try {
      const form = new FormData();
      form.append('file', file, fileName);
      const response = await fetch('/api/files', { method: 'POST', body: form, credentials: 'include', headers: { 'X-Ahde-Request': '1' } });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Dosya yüklenemedi.');
      await post({ action: 'attach', conversation_id: activeId, path: result.file.path, kind, file_name: fileName.slice(0, 200) }, kind === 'audio' ? 'Sesli mesaj gönderildi.' : 'Dosya gönderildi.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Dosya gönderilemedi.');
    } finally {
      setSending(false);
    }
  }

  async function toggleRecording() {
    if (recording) { recorder.current?.stop(); return; }
    if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) { setError('Tarayıcınız ses kaydını desteklemiyor.'); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((type) => MediaRecorder.isTypeSupported(type)) ?? '';
      const media = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      chunks.current = [];
      media.ondataavailable = (event) => { if (event.data.size) chunks.current.push(event.data); };
      media.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        setRecording(false);
        const type = (media.mimeType || mimeType || 'audio/webm').split(';')[0];
        const blob = new Blob(chunks.current, { type });
        if (blob.size > 0) void uploadAndAttach(blob, 'audio', `sesli-mesaj.${type === 'audio/mp4' ? 'm4a' : type === 'audio/ogg' ? 'ogg' : 'webm'}`);
      };
      recorder.current = media;
      media.start();
      setRecording(true);
      window.setTimeout(() => { if (media.state === 'recording') media.stop(); }, 5 * 60_000);
    } catch {
      setError('Mikrofona erişilemedi. Tarayıcı izinlerini kontrol edin.');
    }
  }

  async function renameGroup() {
    if (!active) return;
    const title = await prompt({ title: 'Halkanın adı', placeholder: active.title, confirmLabel: 'Kaydet', maxLength: 80 });
    if (title) await post({ action: 'rename_group', conversation_id: active.id, title }, 'Halkanın adı değişti.');
  }
  async function leaveGroup() {
    if (!active || !(await confirm({ title: 'Halkadan ayrıl', message: `“${active.title}” halkasından ayrılacaksınız. Mesaj geçmişini artık göremezsiniz.`, confirmLabel: 'Ayrıl', danger: true }))) return;
    if (await post({ action: 'leave_group', conversation_id: active.id }, 'Halkadan ayrıldınız.')) setActiveId(null);
  }
  async function removeMember(member: { id: string; name: string }) {
    if (!active || !(await confirm({ title: 'Üyeyi çıkar', message: `${member.name} halkadan çıkarılacak.`, confirmLabel: 'Çıkar', danger: true }))) return;
    await post({ action: 'remove_member', conversation_id: active.id, user_id: member.id }, 'Üye çıkarıldı.');
  }

  if (!session.user) return <section className="readable-page"><h1>Mesajlarım</h1><p>Özel iletişim için giriş yapın.</p><Link className="button" href="/login">Giriş yap</Link></section>;

  const totalUnread = inbox.conversations.reduce((sum, conversation) => sum + conversation.unread, 0);
  const newContacts = inbox.contacts.filter((contact) => !contact.hasConversation);
  return <section className={embedded ? undefined : 'readable-page'} style={embedded ? undefined : { maxWidth: 1080 }}>
    {!embedded && <>
      <div className="eyebrow">YOL ARKADAŞLIĞI</div>
      <h1>Mesajlarım.</h1>
      <p>Hocanla, talebelerinle, arkadaşlarınla ve aynı hocanın talebeleriyle yazışabilir; birlikte bir halka kurabilirsin. Mesajlar yalnızca konuşmadaki kişilere görünür.</p>
    </>}
    {error && <div className="form-error" role="alert">{error}</div>}
    {!embedded && <div className="chip-row" role="tablist">
      <button type="button" role="tab" className="chip" aria-selected={tab === 'messages'} onClick={() => setTab('messages')}>Konuşmalar{totalUnread ? ` (${totalUnread})` : ''}</button>
      <button type="button" role="tab" className="chip" aria-selected={tab === 'friends'} onClick={() => setTab('friends')}>Arkadaşlar</button>
    </div>}

    {tab === 'friends' ? <FriendsPanel onMessage={(id) => void start(id)} isOnline={isOnline} /> : <div className={`messages-layout${active ? ' has-active' : ''}`}>
      <aside className="conversation-list" aria-label="Konuşmalar">
        {inbox.contacts.length > 0 && <button type="button" className="button secondary small" onClick={() => setGroupDialog('create')}><Users size={14} />Yeni halka kur</button>}
        {inbox.conversations.map((conversation) => <button type="button" key={conversation.id} className={`conversation-item${conversation.id === activeId ? ' is-active' : ''}`} onClick={() => setActiveId(conversation.id)}>
          <strong>{conversation.kind === 'group' && <Users size={13} style={{ verticalAlign: '-2px', marginRight: 4 }} />}{conversation.title}{conversation.kind === 'direct' && isOnline(conversation.members[0]?.id ?? '') && <span className="online-dot" role="img" aria-label="çevrim içi" />}{conversation.unread > 0 && <span className="unread-dot" aria-label={`${conversation.unread} okunmamış`} />}</strong>
          <small>{conversation.kind === 'group' ? `${conversation.members.length + 1} kişi` : conversation.relation ? RELATION_LABEL[conversation.relation] : 'Yazışma kapalı'} · {timeLabel(conversation.updated_at)}</small>
        </button>)}
        {newContacts.length > 0 && <>
          <small className="muted" style={{ marginTop: 10 }}>Yeni konuşma başlat</small>
          {newContacts.map((contact) => <button type="button" key={contact.id} className="conversation-item" onClick={() => void start(contact.id)}>
            <strong>{contact.name}{isOnline(contact.id) && <span className="online-dot" role="img" aria-label="çevrim içi" />}</strong><small>{RELATION_LABEL[contact.relation]} · yazışmaya başla</small>
          </button>)}
        </>}
        {loaded && !inbox.conversations.length && !inbox.contacts.length && <div className="empty-state">Henüz yazışabileceğin kimse yok. <button type="button" className="text-link" onClick={() => setTab('friends')}>Arkadaş ekle</button> ya da <Link href="/teacher" className="text-link">bir hocaya bağlan</Link>.</div>}
      </aside>
      {active ? <div className="thread">
        <div className="thread-header">
          <div className="row"><button type="button" className="icon-button mobile-only" aria-label="Konuşmalara dön" onClick={() => setActiveId(null)}><ArrowLeft size={17} /></button><strong>{active.title}</strong>{active.kind === 'direct' && isOnline(active.members[0]?.id ?? '') && <small className="muted">çevrim içi</small>}</div>
          {active.kind === 'group'
            ? <button type="button" className="button secondary small" onClick={() => setShowMembers(!showMembers)}><Users size={14} />{active.members.length + 1} kişi</button>
            : active.relation && <span className="tag">{RELATION_LABEL[active.relation]}</span>}
        </div>
        {active.kind === 'group' && showMembers && <div className="group-panel">
          <div className="row spread"><strong>Halka üyeleri</strong>
            <div className="row" style={{ gap: 6 }}>
              {active.isOwner && <button type="button" className="button secondary small" onClick={() => setGroupDialog('add')}><UserPlus size={13} />Ekle</button>}
              {active.isOwner && <button type="button" className="button secondary small" onClick={() => void renameGroup()}><Pencil size={13} />Adı</button>}
              <button type="button" className="button secondary small danger" onClick={() => void leaveGroup()}><LogOut size={13} />Ayrıl</button>
            </div>
          </div>
          <ul>
            <li>Siz{active.isOwner && <span className="tag gold">Kurucu</span>}</li>
            {active.members.map((member) => <li key={member.id}>{member.name}{member.role === 'owner' && <span className="tag gold">Kurucu</span>}{active.isOwner && <button type="button" className="text-link" onClick={() => void removeMember(member)} aria-label={`${member.name} adlı üyeyi çıkar`}><X size={12} /></button>}</li>)}
          </ul>
        </div>}
        <div className="thread-body" aria-live="polite">
          {thread.map((message) => {
            const own = message.sender_id === userId;
            return <div key={message.id} className={`bubble ${own ? 'own' : 'other'}`}>
              {active.kind === 'group' && !own && <small style={{ marginTop: 0, marginBottom: 2, fontWeight: 700 }}>{nameOf(message.sender_id)}</small>}
              {message.kind === 'text' ? message.body : <AttachmentView own={own} attachment={inbox.attachments.find((attachment) => attachment.message_id === message.id)} />}
              <small>{timeLabel(message.created_at)}{own && active.kind === 'direct' && message.read_at ? ' · okundu' : ''}</small>
            </div>;
          })}
          {!thread.length && <p className="muted">Henüz mesaj yok. İlk selamı siz verin.</p>}
          <div ref={threadEnd} />
        </div>
        {active.canSend ? <div className="thread-composer">
          <input ref={fileInput} type="file" hidden accept="application/pdf,image/*,audio/*" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void uploadAndAttach(file, file.type.startsWith('audio/') ? 'audio' : 'file', file.name); }} />
          <button type="button" className="icon-button" aria-label="Dosya ekle" disabled={sending || recording} onClick={() => fileInput.current?.click()}><Paperclip size={18} /></button>
          <button type="button" className="icon-button" aria-label={recording ? 'Kaydı bitir ve gönder' : 'Sesli mesaj kaydet'} disabled={sending} onClick={() => void toggleRecording()}>{recording ? <Square size={18} /> : <Mic size={18} />}</button>
          {recording ? <span className="recording" style={{ flex: 1 }}>Kaydediliyor… bitirmek için kareye dokunun</span>
            : <textarea value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(); } }} placeholder="Mesajınızı yazın…" maxLength={10000} rows={1} aria-label="Mesaj" />}
          <button type="button" className="button" aria-label="Gönder" disabled={sending || recording || !draft.trim()} onClick={() => void send()}><Send size={16} /></button>
        </div> : <div className="thread-composer"><small className="muted">Bu kişiyle artık yazışma izniniz yok; konuşma yalnızca okunabilir.</small></div>}
      </div> : <div className="thread" style={{ display: 'grid', placeItems: 'center' }}><p className="muted">Okumak için soldan bir konuşma seçin.</p></div>}
    </div>}

    {groupDialog && <GroupDialog
      mode={groupDialog}
      contacts={inbox.contacts.filter((contact) => groupDialog === 'create' || !active?.members.some((member) => member.id === contact.id))}
      onClose={() => setGroupDialog(null)}
      onSubmit={async (title, memberIds) => {
        if (groupDialog === 'create') {
          const result = await post({ action: 'create_group', title, member_ids: memberIds }, 'Halka kuruldu.');
          if (result?.conversation_id) { setActiveId(result.conversation_id); setGroupDialog(null); }
        } else if (active) {
          if (await post({ action: 'add_members', conversation_id: active.id, member_ids: memberIds }, 'Üyeler eklendi.')) setGroupDialog(null);
        }
      }}
    />}
  </section>;
}

function GroupDialog({ mode, contacts, onClose, onSubmit }: { mode: 'create' | 'add'; contacts: Contact[]; onClose: () => void; onSubmit: (title: string, memberIds: string[]) => Promise<void> }) {
  const [title, setTitle] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const toggle = (id: string) => setSelected((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  return <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <form className="dialog" role="dialog" aria-modal="true" aria-labelledby="group-dialog-title" onSubmit={async (event) => { event.preventDefault(); setBusy(true); await onSubmit(title.trim(), selected); setBusy(false); }}>
      <h2 id="group-dialog-title">{mode === 'create' ? 'Yeni halka' : 'Halkaya üye ekle'}</h2>
      {mode === 'create' && <div className="field"><label htmlFor="group-title">Halkanın adı</label><input id="group-title" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={80} required placeholder="Ör. Cuma sohbeti" autoFocus /></div>}
      <p>Yazışabildiğin kişilerden seç:</p>
      <div className="stack" style={{ maxHeight: 260, overflowY: 'auto', gap: 4 }}>
        {contacts.map((contact) => <label key={contact.id} className="check-label" style={{ margin: 0, fontSize: 13 }}><input type="checkbox" checked={selected.includes(contact.id)} onChange={() => toggle(contact.id)} /><span>{contact.name} <small className="muted">· {RELATION_LABEL[contact.relation]}</small></span></label>)}
        {!contacts.length && <p className="muted">Eklenebilecek kimse yok.</p>}
      </div>
      <div className="dialog-actions">
        <button type="button" className="button secondary" onClick={onClose}>Vazgeç</button>
        <button className="button" disabled={busy || !selected.length || (mode === 'create' && !title.trim())}>{mode === 'create' ? 'Halkayı kur' : 'Ekle'}</button>
      </div>
    </form>
  </div>;
}

type FriendPerson = { id: string; name: string; username: string };
type FriendsData = { friends: FriendPerson[]; incoming: Array<FriendPerson & { request_id: string }>; outgoing: Array<FriendPerson & { request_id: string }>; results: Array<FriendPerson & { bio: string; status: 'none' | 'incoming' | 'outgoing' | 'accepted' | 'declined' }> };

function FriendsPanel({ onMessage, isOnline }: { onMessage: (id: string) => void; isOnline: (id: string) => boolean }) {
  const { notify, confirm } = useWorkspace();
  const [data, setData] = useState<FriendsData>({ friends: [], incoming: [], outgoing: [], results: [] });
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const load = useCallback(async (search = '') => {
    try { setData(await apiRequest(`/api/friends${search.length >= 2 ? `?q=${encodeURIComponent(search)}` : ''}`, 'GET')); setError(''); }
    catch (e) { setError(e instanceof Error ? e.message : 'Arkadaşlar yüklenemedi.'); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const timer = window.setTimeout(() => { void load(query.trim()); }, 350);
    return () => window.clearTimeout(timer);
  }, [query, load]);
  async function act(payload: Record<string, unknown>, success: string) {
    try { await apiRequest('/api/friends', 'POST', payload); notify(success); window.dispatchEvent(new Event('ahde:notifications-changed')); await load(query.trim()); }
    catch (e) { setError(e instanceof Error ? e.message : 'İşlem tamamlanamadı.'); }
  }
  return <div className="stack">
    {error && <div className="form-error" role="alert">{error}</div>}
    {data.incoming.length > 0 && <section className="card">
      <h2 style={{ fontSize: 24 }}>Gelen istekler</h2>
      {data.incoming.map((person) => <div className="row spread friend-row" key={person.request_id}>
        <span><strong>{person.name}</strong>{person.username && <small className="muted"> @{person.username}</small>}</span>
        <span className="row" style={{ gap: 6 }}>
          <button className="button small" onClick={() => void act({ action: 'respond', request_id: person.request_id, accept: true }, `${person.name} artık arkadaşın.`)}><Check size={13} />Kabul et</button>
          <button className="button secondary small" onClick={() => void act({ action: 'respond', request_id: person.request_id, accept: false }, 'İstek reddedildi.')}>Reddet</button>
        </span>
      </div>)}
    </section>}
    <section className="card">
      <h2 style={{ fontSize: 24 }}>Yol arkadaşı bul</h2>
      <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Ad veya kullanıcı adı yaz (en az 2 harf)…" aria-label="Üye ara" />
      {data.results.map((person) => <div className="row spread friend-row" key={person.id}>
        <span><strong>{person.name}</strong> <small className="muted">@{person.username}</small>{person.bio && <><br /><small className="muted">{person.bio.slice(0, 120)}</small></>}</span>
        {person.status === 'accepted' ? <button className="button secondary small" onClick={() => onMessage(person.id)}><Send size={13} />Mesaj</button>
          : person.status === 'outgoing' ? <span className="tag gold">İstek gönderildi</span>
            : person.status === 'incoming' ? <button className="button small" onClick={() => void act({ action: 'request', user_id: person.id }, `${person.name} artık arkadaşın.`)}>İsteği kabul et</button>
              : <button className="button secondary small" onClick={() => void act({ action: 'request', user_id: person.id }, 'Arkadaşlık isteği gönderildi.')}><UserPlus size={13} />Arkadaş ekle</button>}
      </div>)}
      {query.trim().length >= 2 && !data.results.length && <p className="muted" style={{ marginTop: 10 }}>Sonuç bulunamadı.</p>}
    </section>
    <section className="card">
      <h2 style={{ fontSize: 24 }}>Arkadaşlarım ({data.friends.length})</h2>
      {data.friends.map((person) => <div className="row spread friend-row" key={person.id}>
        <span><strong>{person.name}</strong>{isOnline(person.id) && <span className="online-dot" role="img" aria-label="çevrim içi" />}{person.username && <small className="muted"> @{person.username}</small>}</span>
        <span className="row" style={{ gap: 6 }}>
          <button className="button secondary small" onClick={() => onMessage(person.id)}><Send size={13} />Mesaj</button>
          <button className="button secondary small danger" aria-label={`${person.name} arkadaşlıktan çıkar`} onClick={async () => { if (await confirm({ title: 'Arkadaşlıktan çıkar', message: `${person.name} arkadaş listenden çıkarılacak. Aranızdaki konuşma yalnızca okunabilir kalır (aynı hocanın talebesiyseniz yazışmaya devam edebilirsiniz).`, confirmLabel: 'Çıkar', danger: true })) void act({ action: 'remove', user_id: person.id }, 'Arkadaşlıktan çıkarıldı.'); }}><UserMinus size={13} /></button>
        </span>
      </div>)}
      {!data.friends.length && <p className="muted">Henüz arkadaşın yok. Yukarıdan arayıp istek gönderebilirsin.</p>}
      {data.outgoing.length > 0 && <>
        <h3 style={{ fontSize: 18, marginTop: 16 }}>Bekleyen isteklerim</h3>
        {data.outgoing.map((person) => <div className="row spread friend-row" key={person.request_id}>
          <span>{person.name}</span>
          <button className="button secondary small" onClick={() => void act({ action: 'remove', user_id: person.id }, 'İstek geri çekildi.')}>Geri çek</button>
        </div>)}
      </>}
    </section>
  </div>;
}

export function NotificationsPage() {
  const { session } = useWorkspace();
  const [items, setItems] = useState<Notification[]>([]);
  const [loaded, setLoaded] = useState(false);
  const load = useCallback(async () => {
    try {
      const result = await apiRequest('/api/notifications', 'GET');
      setItems(result.notifications || []);
    } catch { /* shown as empty */ } finally { setLoaded(true); }
  }, []);
  useEffect(() => { if (session.user) void load(); }, [session.user, load]);
  async function update(method: 'PATCH' | 'DELETE', payload: Record<string, unknown>) {
    await apiRequest('/api/notifications', method, payload).catch(() => undefined);
    window.dispatchEvent(new Event('ahde:notifications-changed'));
    await load();
  }
  if (!session.user) return <section className="readable-page"><h1>Bildirimlerin.</h1><p>Bildirimlerinizi görmek için giriş yapın.</p><Link className="button" href="/login">Giriş yap</Link></section>;
  const unread = items.filter((item) => !item.read_at);
  return <section className="readable-page">
    <div className="eyebrow">HABERDAR OLMAK</div>
    <h1>Bildirimlerin.</h1>
    <PushDeviceToggle />
    <div className="row" style={{ marginBottom: 16 }}>
      <button className="button secondary small" disabled={!unread.length} onClick={() => void update('PATCH', { readAll: true })}>Hepsini okundu işaretle</button>
      {items.some((item) => item.read_at) && <button className="button secondary small" onClick={() => void update('DELETE', { ids: items.filter((item) => item.read_at).map((item) => item.id).slice(0, 100) })}>Okunanları temizle</button>}
    </div>
    <div className="stack">
      {items.map((item) => {
        const content = <><div style={{ flex: 1 }}><h3>{item.title}</h3>{item.body && <p>{item.body}</p>}<time dateTime={item.created_at}>{timeLabel(item.created_at)}</time></div></>;
        return <div key={item.id} className={`notification-item${item.read_at ? '' : ' unread'}`}>
          {item.link ? <Link href={item.link} style={{ flex: 1, display: 'flex' }} onClick={() => { if (!item.read_at) void update('PATCH', { ids: [item.id] }); }}>{content}</Link> : content}
          {!item.read_at && !item.link && <button type="button" className="text-link" onClick={() => void update('PATCH', { ids: [item.id] })}>Okundu</button>}
          <button type="button" className="icon-button" aria-label="Bildirimi sil" onClick={() => void update('DELETE', { ids: [item.id] })}><Trash2 size={14} /></button>
        </div>;
      })}
      {loaded && !items.length && <div className="empty-state">Şimdilik yeni bir bildiriminiz yok.</div>}
    </div>
  </section>;
}
