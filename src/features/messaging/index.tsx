'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Bell, Mic, Paperclip, Send, Square, Trash2 } from 'lucide-react';
import { apiRequest, useWorkspace } from '@/components/providers';

type Message = { id: string; conversation_id: string; sender_id: string; body: string; kind: 'text' | 'audio' | 'file'; created_at: string; read_at?: string | null };
type Attachment = { message_id: string; storage_path: string; mime_type: string; file_name: string | null };
type Conversation = { id: string; updated_at: string; other: { id: string; name: string; username: string; relation: string | null } | null; canSend: boolean };
type Contact = { id: string; name: string; relation: string };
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
  ['assignment', 'Hocamdan gelen vazifeler'],
  ['teacher_approval', 'Hoca başvurusu ve bağlantı haberleri'],
  ['comment', 'Paylaşımlarıma gelen yorumlar'],
  ['announcement', 'Duyurular'],
  ['lesson', 'Yeni sohbet ve dersler'],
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
    <p className="muted">Hangi durumlarda uygulama içinde haberdar edilmek istediğinizi seçin.</p>
    {PREFERENCE_LABELS.map(([key, label]) => <label className="check-label" style={{ margin: '10px 0', fontSize: 13 }} key={key}><input type="checkbox" checked={value[key] ?? true} onChange={(e) => setValue({ ...value, [key]: e.target.checked })} /><span>{label}</span></label>)}
    <button className="button secondary" disabled={busy} onClick={() => void save()}>{busy ? 'Kaydediliyor…' : 'Tercihleri kaydet'}</button>
  </section>;
}

function AttachmentView({ attachment, own }: { attachment: Attachment | undefined; own: boolean }) {
  if (!attachment) return <em>Dosya hazırlanıyor…</em>;
  const url = `/api/files?path=${encodeURIComponent(attachment.storage_path)}`;
  if (attachment.mime_type.startsWith('audio/')) return <audio controls preload="none" src={url} />;
  if (attachment.mime_type.startsWith('image/')) return <a href={url} target="_blank" rel="noreferrer"><img src={url} alt={attachment.file_name || 'Görsel'} style={{ maxWidth: 220, borderRadius: 8, display: 'block' }} /></a>;
  return <a href={url} target="_blank" rel="noreferrer" style={{ color: own ? '#f5f3ea' : undefined }}>📎 {attachment.file_name || 'Dosyayı aç'}</a>;
}

export function MessagesPage() {
  const { session, notify } = useWorkspace();
  const [inbox, setInbox] = useState<Inbox>({ conversations: [], messages: [], attachments: [], contacts: [] });
  const [activeId, setActiveId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [sending, setSending] = useState(false);
  const [recording, setRecording] = useState(false);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const fileInput = useRef<HTMLInputElement | null>(null);
  const threadEnd = useRef<HTMLDivElement | null>(null);
  const userId = session.user?.id;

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
  usePolling(() => { void load(); }, Boolean(userId), POLL_MS);

  const active = inbox.conversations.find((conversation) => conversation.id === activeId) ?? null;
  const thread = inbox.messages.filter((message) => message.conversation_id === activeId).slice().reverse();
  const unreadIn = (conversationId: string) => inbox.messages.some((message) => message.conversation_id === conversationId && message.sender_id !== userId && !message.read_at);

  useEffect(() => {
    threadEnd.current?.scrollIntoView({ block: 'end' });
    if (activeId && unreadIn(activeId)) {
      void apiRequest('/api/messages', 'POST', { action: 'read', conversation_id: activeId }).then(() => {
        window.dispatchEvent(new Event('ahde:notifications-changed'));
        void load();
      }).catch(() => undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId, thread.length]);

  async function start(contact: Contact) {
    try {
      const result = await apiRequest('/api/messages', 'POST', { action: 'start', other_user_id: contact.id });
      await load();
      setActiveId(result.conversation_id);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Konuşma başlatılamadı.');
    }
  }

  async function send() {
    const body = draft.trim();
    if (!body || !activeId) return;
    setSending(true);
    try {
      await apiRequest('/api/messages', 'POST', { action: 'send', conversation_id: activeId, body });
      setDraft('');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Mesaj gönderilemedi.');
    } finally {
      setSending(false);
    }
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
      await apiRequest('/api/messages', 'POST', { action: 'attach', conversation_id: activeId, path: result.file.path, kind, file_name: fileName.slice(0, 200) });
      await load();
      notify(kind === 'audio' ? 'Sesli mesaj gönderildi.' : 'Dosya gönderildi.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Dosya gönderilemedi.');
    } finally {
      setSending(false);
    }
  }

  async function toggleRecording() {
    if (recording) {
      recorder.current?.stop();
      return;
    }
    if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setError('Tarayıcınız ses kaydını desteklemiyor.');
      return;
    }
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
      // Keep voice notes short; the upload limit is 20 MB.
      window.setTimeout(() => { if (media.state === 'recording') media.stop(); }, 5 * 60_000);
    } catch {
      setError('Mikrofona erişilemedi. Tarayıcı izinlerini kontrol edin.');
    }
  }

  if (!session.user) return <section className="readable-page"><h1>Mesajlarım</h1><p>Özel iletişim için giriş yapın.</p><Link className="button" href="/login">Giriş yap</Link></section>;

  return <section className="readable-page" style={{ maxWidth: 1080 }}>
    <div className="eyebrow">MAHREM İLETİŞİM</div>
    <h1>Mesajlarım.</h1>
    <p>Yalnızca aktif hoca–talebe bağlantınızla yazışabilirsiniz. Mesajlar yalnızca konuşmanın iki tarafına görünür.</p>
    {error && <div className="form-error" role="alert">{error}</div>}
    <div className={`messages-layout${active ? ' has-active' : ''}`}>
      <aside className="conversation-list" aria-label="Konuşmalar">
        {inbox.conversations.map((conversation) => <button type="button" key={conversation.id} className={`conversation-item${conversation.id === activeId ? ' is-active' : ''}`} onClick={() => setActiveId(conversation.id)}>
          <strong>{conversation.other?.name ?? 'Yol arkadaşı'}{unreadIn(conversation.id) && <span className="unread-dot" aria-label="okunmamış" />}</strong>
          <small>{conversation.other?.relation ? (conversation.other.relation === 'hoca' ? 'Hocam' : 'Talebem') : 'Bağlantı sona erdi'} · {timeLabel(conversation.updated_at)}</small>
        </button>)}
        {inbox.contacts.length > 0 && <>
          <small className="muted" style={{ marginTop: 10 }}>Yeni konuşma başlat</small>
          {inbox.contacts.map((contact) => <button type="button" key={contact.id} className="conversation-item" onClick={() => void start(contact)}>
            <strong>{contact.name}</strong><small>{contact.relation === 'hoca' ? 'Hocam' : 'Talebem'} · yazışmaya başla</small>
          </button>)}
        </>}
        {loaded && !inbox.conversations.length && !inbox.contacts.length && <div className="empty-state">Henüz yazışabileceğiniz bir bağlantınız yok. Hoca bağlantınız onaylandığında burada güvenli iletişim açılır. <Link href="/teacher" className="text-link">Hoca sayfasına git</Link></div>}
      </aside>
      {active ? <div className="thread">
        <div className="thread-header">
          <div className="row"><button type="button" className="icon-button mobile-only" aria-label="Konuşmalara dön" onClick={() => setActiveId(null)}><ArrowLeft size={17} /></button><strong>{active.other?.name ?? 'Yol arkadaşı'}</strong></div>
          {active.other?.relation && <span className="tag">{active.other.relation === 'hoca' ? 'Hocam' : 'Talebem'}</span>}
        </div>
        <div className="thread-body" aria-live="polite">
          {thread.map((message) => {
            const own = message.sender_id === userId;
            return <div key={message.id} className={`bubble ${own ? 'own' : 'other'}`}>
              {message.kind === 'text' ? message.body : <AttachmentView own={own} attachment={inbox.attachments.find((attachment) => attachment.message_id === message.id)} />}
              <small>{timeLabel(message.created_at)}{own && message.read_at ? ' · okundu' : ''}</small>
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
        </div> : <div className="thread-composer"><small className="muted">Bağlantı sona erdiği için bu konuşma yalnızca okunabilir.</small></div>}
      </div> : <div className="thread" style={{ display: 'grid', placeItems: 'center' }}><p className="muted">Okumak için soldan bir konuşma seçin.</p></div>}
    </div>
  </section>;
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
