'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { CalendarDays, Lock, MapPin, Pencil, Plus, Trash2, Users } from 'lucide-react';
import { apiRequest, useWorkspace } from '@/components/providers';
import { MakamHeader } from '@/components/makam';
import { YoutubeLink, YoutubePlayer } from '@/components/youtube-player';
import { PRINCIPLE_OPTIONS, principleBySlug } from '@/lib/principles';

type Section = 'lessons' | 'library' | 'events' | 'hymns';
type Item = {
  id: string; title: string; description?: string; body?: string; category?: string; source?: string;
  starts_at?: string; ends_at?: string | null; location?: string; principle?: string | null; audience?: 'herkes' | 'kadin' | 'erkek'; is_published: boolean; created_at: string;
  own: boolean; registrations: number; registered: boolean; video_id?: string | null; featured_on?: string | null;
  lyrics?: string; poet?: string; performer?: string;
};
type Listing = { items: Item[]; canPublish: boolean; isAdmin: boolean; signedIn: boolean };

const COPY: Record<Section, { title: string; create: string; empty: string }> = {
  lessons: { title: 'Sohbetler', create: 'Yeni sohbet yaz', empty: 'Henüz yayımlanmış bir sohbet yok.' },
  library: { title: 'Kütüphane', create: 'Kaynak ekle', empty: 'Henüz kütüphaneye eklenmiş bir kaynak yok.' },
  events: { title: 'Buluşmalar', create: 'Buluşma planla', empty: 'Yaklaşan bir buluşma yok.' },
  hymns: { title: 'İlahiler', create: 'İlahi ekle', empty: 'Henüz eklenmiş bir ilahi yok.' },
};

// Sohbetler kendi sayfasında durur; "Güne başlarken" videoları güne ayrılır ve Bugün sayfasının başında görünür.
type Series = 'sohbet' | 'sabah';
const SERIES_COPY: Record<Series, { tab: string; create: string; empty: string }> = {
  sohbet: { tab: 'Sohbetler', create: 'Yeni sohbet yaz', empty: 'Henüz yayımlanmış bir sohbet yok.' },
  sabah: { tab: 'Güne başlarken', create: 'Yeni güne başlarken', empty: 'Henüz güne başlarken videosu yok.' },
};

const ROOM: Record<Section, string> = { lessons: '/conversations', library: '/library', events: '/events', hymns: '/ilahiler' };

function localInputToIso(value: string) { return value ? new Date(value).toISOString() : null; }

function isoToLocalInput(value?: string | null) {
  if (!value) return '';
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

const EMPTY_FORM = { title: '', body: '', category: '', source: '', location: '', principle: '', audience: 'herkes', starts_at: '', ends_at: '', is_published: true, video: '', featured_on: '', poet: '', performer: '' };

export function ContentPage({ section }: { section: Section }) {
  const { notify, confirm } = useWorkspace();
  const [listing, setListing] = useState<Listing>({ items: [], canPublish: false, isAdmin: false, signedIn: false });
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [busy, setBusy] = useState(false);
  const [series, setSeries] = useState<Series>('sohbet');
  const copy = section === 'lessons' ? { ...COPY.lessons, ...SERIES_COPY[series] } : COPY[section];
  const morning = section === 'lessons' && series === 'sabah';

  const load = useCallback(async () => {
    try {
      setListing(await apiRequest(`/api/content?kind=${section}`, 'GET'));
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'İçerik yüklenemedi.');
    } finally {
      setLoaded(true);
    }
  }, [section]);
  useEffect(() => { setShowForm(false); setEditing(null); setForm(EMPTY_FORM); void load(); }, [load]);
  // Bildirimden gelindiğinde ilgili sekme açılır.
  useEffect(() => { if (new URLSearchParams(window.location.search).get('tur') === 'sabah') setSeries('sabah'); }, []);
  useEffect(() => { if (editing) formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, [editing]);

  function closeForm() {
    setShowForm(false);
    if (editing) { setEditing(null); setForm(EMPTY_FORM); }
  }
  function edit(item: Item) {
    setForm({
      ...EMPTY_FORM, title: item.title, body: item.description || item.body || item.lyrics || '', category: item.category || '', source: item.source || '',
      location: item.location || '', principle: item.principle || '', audience: item.audience || 'herkes', starts_at: isoToLocalInput(item.starts_at), ends_at: isoToLocalInput(item.ends_at),
      is_published: item.is_published, video: item.video_id ? `https://youtu.be/${item.video_id}` : '', featured_on: item.featured_on || '', poet: item.poet || '', performer: item.performer || '',
    });
    setError('');
    setEditing(item.id);
    setShowForm(true);
  }

  async function act(payload: Record<string, unknown>, success: string) {
    try {
      await apiRequest('/api/content', 'POST', payload);
      await load();
      notify(success);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'İşlem tamamlanamadı.');
    }
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/api/content', 'POST', {
        ...(editing ? { action: 'update', id: editing } : { action: 'create', is_published: form.is_published }), kind: section, title: form.title, body: form.body, category: form.category, source: form.source,
        principle: form.principle || null,
        ...(section === 'events' ? { location: form.location, audience: form.audience, starts_at: localInputToIso(form.starts_at), ends_at: localInputToIso(form.ends_at) } : {}),
        ...(section === 'lessons' ? { video: form.video, featured_on: morning ? form.featured_on || new Date().toLocaleDateString('sv-SE') : null } : {}),
        ...(section === 'hymns' ? { video: form.video, poet: form.poet, performer: form.performer } : {}),
      });
      setForm(EMPTY_FORM);
      setShowForm(false);
      setEditing(null);
      setError('');
      await load();
      notify(editing ? 'Değişiklik kaydedildi.' : form.is_published ? 'Yayımlandı.' : 'Taslak olarak saklandı.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'İçerik kaydedilemedi.');
    } finally {
      setBusy(false);
    }
  }

  const now = Date.now();
  const needle = query.toLocaleLowerCase('tr');
  const visible = listing.items
    .filter((item) => `${item.title} ${item.description || ''} ${item.body || ''} ${item.category || ''} ${item.source || ''} ${item.lyrics || ''} ${item.poet || ''} ${item.performer || ''}`.toLocaleLowerCase('tr').includes(needle))
    .filter((item) => section !== 'lessons' || Boolean(item.featured_on) === morning)
    .filter((item) => section !== 'events' || !item.starts_at || new Date(item.ends_at || item.starts_at).getTime() > now - 6 * 3600_000 || item.own);

  return <section className="readable-page">
    <MakamHeader room={ROOM[section]} />
    {error && <div className="form-error" role="alert">{error}</div>}
    {section === 'lessons' && <div className="chip-row" role="tablist" aria-label="Sohbet türleri" style={{ marginBottom: 14 }}>
      {(['sohbet', 'sabah'] as const).map((value) => <button key={value} type="button" role="tab" className="chip" aria-selected={series === value} onClick={() => { setSeries(value); closeForm(); }}>{SERIES_COPY[value].tab}</button>)}
    </div>}
    <div className="row" style={{ marginBottom: 16 }}>
      <input className="search-input" style={{ flex: 1, minWidth: 200 }} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Başlık, kategori veya kaynak ara…" aria-label="Ara" />
      {listing.canPublish && <button className="button" onClick={() => { if (showForm) closeForm(); else setShowForm(true); }}><Plus size={16} />{copy.create}</button>}
    </div>

    {showForm && <form className="card" style={{ marginBottom: 18 }} ref={formRef} onSubmit={save}>
      <div className="field"><label htmlFor="content-title">Başlık</label><input id="content-title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} maxLength={200} required /></div>
      <div className="field"><label htmlFor="content-body">{section === 'hymns' ? 'Güfte' : morning ? 'Kısa not (isteğe bağlı)' : section === 'lessons' ? 'Sohbet metni' : 'Açıklama'}</label><textarea id="content-body" value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} maxLength={section === 'hymns' ? 10000 : 20000} rows={section === 'hymns' ? 8 : morning ? 3 : section === 'lessons' ? 10 : 4} /></div>
      {section === 'hymns' && <>
        <div className="field"><label htmlFor="hymn-video">YouTube bağlantısı</label><input id="hymn-video" value={form.video} onChange={(e) => setForm({ ...form, video: e.target.value })} maxLength={300} placeholder="https://youtu.be/…" inputMode="url" /></div>
        <div className="field-row">
          <div className="field"><label htmlFor="hymn-poet">Güftekâr</label><input id="hymn-poet" value={form.poet} onChange={(e) => setForm({ ...form, poet: e.target.value })} maxLength={200} placeholder="Ör. Yunus Emre" /></div>
          <div className="field"><label htmlFor="hymn-performer">Okuyan</label><input id="hymn-performer" value={form.performer} onChange={(e) => setForm({ ...form, performer: e.target.value })} maxLength={200} /></div>
        </div>
      </>}
      {section !== 'hymns' && <div className="field"><label htmlFor="content-principle">İlke</label><select id="content-principle" value={form.principle} onChange={(e) => setForm({ ...form, principle: e.target.value })}><option value="">Seçilmedi</option>{PRINCIPLE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></div>}
      {section === 'lessons' && <div className="field-row">
        <div className="field"><label htmlFor="content-video">YouTube bağlantısı</label><input id="content-video" value={form.video} onChange={(e) => setForm({ ...form, video: e.target.value })} maxLength={300} placeholder="https://youtu.be/…" inputMode="url" required={morning} /></div>
        {morning && <div className="field"><label htmlFor="content-day">Gün</label><input id="content-day" type="date" value={form.featured_on || new Date().toLocaleDateString('sv-SE')} onChange={(e) => setForm({ ...form, featured_on: e.target.value })} required /><small>O sabah Bugün sayfasının başında görünür.</small></div>}
      </div>}
      {section !== 'events' && section !== 'hymns' && <div className="field-row">
        <div className="field"><label htmlFor="content-category">Kategori</label><input id="content-category" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} maxLength={100} placeholder="Ör. Edep, Tasavvuf" /></div>
        <div className="field"><label htmlFor="content-source">Kaynak</label><input id="content-source" value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} maxLength={500} placeholder="Eser, yazar, bağlantı" /></div>
      </div>}
      {section === 'events' && <>
        <div className="field-row">
          <div className="field"><label htmlFor="event-start">Başlangıç</label><input id="event-start" type="datetime-local" value={form.starts_at} onChange={(e) => setForm({ ...form, starts_at: e.target.value })} required /></div>
          <div className="field"><label htmlFor="event-end">Bitiş (isteğe bağlı)</label><input id="event-end" type="datetime-local" value={form.ends_at} onChange={(e) => setForm({ ...form, ends_at: e.target.value })} /></div>
        </div>
        <div className="field"><label htmlFor="event-location">Yer veya bağlantı</label><input id="event-location" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} maxLength={300} /></div>
        <div className="field"><label htmlFor="event-audience">Kimler için</label><select id="event-audience" value={form.audience} onChange={(e) => setForm({ ...form, audience: e.target.value })}><option value="herkes">Herkese</option><option value="kadin">Hanımlara</option><option value="erkek">Beylere</option></select></div>
      </>}
      {!editing && <label className="check-label"><input type="checkbox" checked={form.is_published} onChange={(e) => setForm({ ...form, is_published: e.target.checked })} /><span>Hemen yayımla (yoksa yalnız sen görürsün)</span></label>}
      <div className="row"><button className="button" disabled={busy}>{busy ? 'Kaydediliyor…' : 'Kaydet'}</button><button type="button" className="button secondary" onClick={closeForm}>Vazgeç</button></div>
    </form>}

    <div className="stack">
      {visible.map((item) => <article className="card" key={item.id}>
        <div className="row spread">
          <h2 style={{ margin: 0 }}>{item.title}</h2>
          {!item.is_published && <span className="tag gold"><Lock size={11} />Taslak</span>}
        </div>
        {item.principle && principleBySlug(item.principle) && <Link href={`/${item.principle}`} className="tag principle-tag">{principleBySlug(item.principle)!.name}</Link>}
        {(item.category || item.source) && <span className="muted">{item.category || 'Kaynak'}{item.source ? ` · ${item.source}` : ''}</span>}
        {section === 'events' && item.starts_at && <div className="row muted" style={{ margin: '8px 0' }}>
          <span className="row" style={{ gap: 4 }}><CalendarDays size={14} />{new Date(item.starts_at).toLocaleString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}</span>
          {item.location && <span className="row" style={{ gap: 4 }}><MapPin size={14} />{item.location}</span>}{item.audience && item.audience !== 'herkes' && <span className="tag">{item.audience === 'kadin' ? 'Hanımlara' : 'Beylere'}</span>}
          <span className="row" style={{ gap: 4 }}><Users size={14} />{item.registrations} katılımcı</span>
        </div>}
        {item.video_id && <div className="lesson-video"><YoutubePlayer id={item.video_id} title={item.title} /><div className="row spread" style={{ marginTop: 6 }}>{item.featured_on ? <span className="muted">Güne başlarken: {new Date(`${item.featured_on}T12:00:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' })}</span> : <span />}<YoutubeLink id={item.video_id} /></div></div>}
        {(item.poet || item.performer) && <span className="muted">{[item.poet && `Güfte: ${item.poet}`, item.performer && `Okuyan: ${item.performer}`].filter(Boolean).join(' · ')}</span>}
        {(item.description || item.body || item.lyrics) && <p style={{ whiteSpace: 'pre-wrap', marginTop: 10 }}>{item.description || item.body || item.lyrics}</p>}
        <div className="row">
          {section === 'events' && listing.signedIn && <button className={`button small${item.registered ? ' secondary' : ''}`} onClick={() => void act({ action: 'rsvp', event_id: item.id, enabled: !item.registered }, item.registered ? 'Katılımın geri alındı.' : 'Katılımın kaydedildi.')}>{item.registered ? 'Katılımı geri al' : 'Katılacağım'}</button>}
          {section === 'events' && !listing.signedIn && <Link href="/login" className="text-link">Katılmak için giriş yap</Link>}
          {(item.own || listing.isAdmin) && <>
            <button className="button secondary small" onClick={() => edit(item)}><Pencil size={13} />Düzenle</button>
            <button className="button secondary small" onClick={() => void act({ action: 'publish', kind: section, id: item.id, is_published: !item.is_published }, item.is_published ? 'Yayından kaldırıldı.' : 'Yayımlandı.')}>{item.is_published ? 'Yayından kaldır' : 'Yayımla'}</button>
            {section === 'lessons' && (item.featured_on || item.video_id) && <button className="button secondary small" onClick={() => void act({ action: 'series', id: item.id, featured_on: item.featured_on ? null : new Date().toLocaleDateString('sv-SE') }, item.featured_on ? 'Sohbetlere taşındı.' : 'Güne başlarken’e taşındı.')}>{item.featured_on ? 'Sohbetlere taşı' : 'Güne başlarken’e taşı'}</button>}
            <button className="button secondary small danger" onClick={async () => { if (await confirm({ title: 'İçeriği sil', message: `“${item.title}” silinecek; geri alınamaz.`, confirmLabel: 'Sil', danger: true })) void act({ action: 'delete', kind: section, id: item.id }, 'Silindi.'); }}><Trash2 size={13} />Sil</button>
          </>}
        </div>
      </article>)}
      {loaded && !visible.length && <div className="empty-state">{query ? 'Aradığın bulunamadı.' : copy.empty}{listing.canPublish && !query ? ' İlkini sen ekle.' : ''}</div>}
    </div>
  </section>;
}

type Letter = { id: string; direction: 'self' | 'sent' | 'received'; status: 'draft' | 'sent'; subject: string; body: string; sealed: boolean; deliver_at: string | null; created_at: string; archived: boolean; counterpart: string | null };
type Recipient = { id: string; name: string; relation: string };

export function LettersPage() {
  const { session, notify, confirm } = useWorkspace();
  const [letters, setLetters] = useState<Letter[]>([]);
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [tab, setTab] = useState<'inbox' | 'self' | 'sent' | 'archive'>('self');
  const [recipient, setRecipient] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [deliver, setDeliver] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const result = await apiRequest('/api/letters', 'GET');
      setLetters(result.letters || []);
      setRecipients(result.recipients || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Mektuplar yüklenemedi.');
    }
  }, []);
  useEffect(() => { if (session.user) void load(); }, [session.user, load]);

  async function create(send: boolean) {
    if (!body.trim()) { setError('Mektup boş olamaz.'); return; }
    if (deliver && new Date(deliver).getTime() < Date.now() - 60_000) { setError('İleri tarih geçmişte olamaz.'); return; }
    setBusy(true);
    try {
      await apiRequest('/api/letters', 'POST', { subject, body, recipient_id: recipient || null, deliver_at: deliver ? new Date(deliver).toISOString() : null, send });
      setSubject(''); setBody(''); setDeliver('');
      setError('');
      await load();
      setTab(send ? (recipient ? 'sent' : 'self') : 'self');
      notify(!send ? 'Taslak saklandı.' : recipient ? 'Mektubun gönderildi.' : deliver ? 'Mektup, o güne kadar mühürlendi.' : 'Mektup kaydedildi.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Mektup kaydedilemedi.');
    } finally {
      setBusy(false);
    }
  }
  async function archive(letter: Letter) {
    try { await apiRequest('/api/letters', 'PATCH', { id: letter.id, archived: !letter.archived }); await load(); } catch (e) { setError(e instanceof Error ? e.message : 'Arşiv güncellenemedi.'); }
  }
  async function removeDraft(letter: Letter) {
    if (!(await confirm({ title: 'Taslağı sil', message: 'Bu taslak kalıcı olarak silinecek.', confirmLabel: 'Sil', danger: true }))) return;
    try { await apiRequest('/api/letters', 'DELETE', { id: letter.id }); await load(); } catch (e) { setError(e instanceof Error ? e.message : 'Taslak silinemedi.'); }
  }

  if (!session.user) return <section className="readable-page"><MakamHeader room="/letters" /><Link className="button" href="/login">Giriş yap</Link></section>;
  const shown = letters.filter((letter) => tab === 'archive' ? letter.archived : !letter.archived && (tab === 'inbox' ? letter.direction === 'received' : letter.direction === tab));
  const unreadInbox = letters.filter((letter) => letter.direction === 'received' && !letter.archived).length;
  return <section className="readable-page">
    <MakamHeader room="/letters" />
    {error && <div className="form-error" role="alert">{error}</div>}
    <div className="card">
      <div className="field"><label htmlFor="letter-recipient">Kime</label>
        <select id="letter-recipient" value={recipient} onChange={(e) => setRecipient(e.target.value)}>
          <option value="">Kendime</option>
          {recipients.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.relation === 'hoca' ? 'hocam' : 'dervişim'})</option>)}
        </select>
      </div>
      <div className="field"><label htmlFor="letter-subject">Konu</label><input id="letter-subject" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={200} /></div>
      <div className="field"><label htmlFor="letter-body">Mektup</label><textarea id="letter-body" value={body} onChange={(e) => setBody(e.target.value)} maxLength={20000} rows={7} required /></div>
      <div className="field"><label htmlFor="letter-deliver">{recipient ? 'Teslim tarihi (isteğe bağlı)' : 'Ne zaman açılsın? (isteğe bağlı)'}</label><input id="letter-deliver" type="datetime-local" value={deliver} onChange={(e) => setDeliver(e.target.value)} /><small>{recipient ? 'Boş bırakırsan hemen gider.' : 'Tarih verirsen o güne kadar mühürlü kalır; sen de açamazsın.'}</small></div>
      <div className="row"><button className="button secondary" disabled={busy} onClick={() => void create(false)}>Taslak sakla</button><button className="button" disabled={busy} onClick={() => void create(true)}>{recipient ? 'Gönder' : deliver ? 'Mühürle' : 'Kendime yaz'}</button></div>
    </div>

    <div className="chip-row" role="tablist" style={{ marginTop: 26 }}>
      {([['self', 'Kendime'], ['inbox', `Gelen${unreadInbox ? ` (${unreadInbox})` : ''}`], ['sent', 'Gönderdiklerim'], ['archive', 'Arşiv']] as const).map(([key, label]) => <button key={key} type="button" role="tab" className="chip" aria-selected={tab === key} onClick={() => setTab(key)}>{label}</button>)}
    </div>
    <div className="stack">
      {shown.map((letter) => <article className={`letter-card${letter.sealed ? ' sealed' : ''}`} key={letter.id}>
        <div className="row spread"><h3 style={{ margin: 0 }}>{letter.subject || 'Mektup'}</h3>
          <span className="row" style={{ gap: 6 }}>
            {letter.status === 'draft' && <span className="tag gold">Taslak</span>}
            {letter.sealed && <span className="tag"><Lock size={11} />Mühürlü</span>}
          </span>
        </div>
        <small className="muted">{letter.direction === 'received' ? `${letter.counterpart} yazdı` : letter.direction === 'sent' ? `${letter.counterpart} için` : 'Kendime'} · {new Date(letter.created_at).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })}</small>
        {letter.sealed ? <p className="muted" style={{ marginTop: 10 }}>Bu mektup {new Date(letter.deliver_at as string).toLocaleString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })} tarihinde açılacak.</p> : <p style={{ marginTop: 10 }}>{letter.body}</p>}
        <div className="row">
          {letter.status === 'sent' && <button className="button secondary small" onClick={() => void archive(letter)}>{letter.archived ? 'Arşivden çıkar' : 'Arşivle'}</button>}
          {letter.status === 'draft' && <button className="button secondary small danger" onClick={() => void removeDraft(letter)}><Trash2 size={13} />Taslağı sil</button>}
        </div>
      </article>)}
      {!shown.length && <div className="empty-state">{tab === 'inbox' ? 'Sana henüz mektup gelmedi.' : tab === 'archive' ? 'Arşivin boş.' : tab === 'sent' ? 'Henüz kimseye yazmadın.' : 'Kendine henüz mektup bırakmadın.'}</div>}
    </div>
  </section>;
}
