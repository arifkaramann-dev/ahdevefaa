'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { ArrowRight, HandHeart, Lock, Plus } from 'lucide-react';
import { apiRequest, useWorkspace } from '@/components/providers';
import { MakamHeader, SourcedQuote } from '@/components/makam';
import { PRACTICE, PRINCIPLES, PRINCIPLE_OPTIONS, principleBySlug, weeklyPrinciple } from '@/lib/principles';
import { localDateKey } from '@/features/personal/utils';
import type { WorkspaceData } from '@/lib/types';

function sundayOf(key: string) {
  const date = new Date(`${key}T12:00:00`);
  date.setDate(date.getDate() + ((7 - date.getDay()) % 7));
  return localDateKey(date);
}

// ---------------------------------------------------------------------------
// Haftanın ilkesi: sekiz haftalık döngü. Herkes aynı hafta aynı ilkede durur.
export function WeeklyPrinciple({ compact = false, onAdded }: { compact?: boolean; onAdded?: () => void }) {
  const { session, notify } = useWorkspace();
  const principle = weeklyPrinciple();
  const practice = PRACTICE[principle.slug];
  const [busy, setBusy] = useState(false);
  const [added, setAdded] = useState(false);
  const signedIn = Boolean(session.user && session.schemaReady);

  async function addToToday() {
    const today = localDateKey(new Date());
    setBusy(true);
    try {
      await apiRequest('/api/routines', 'POST', {
        action: 'create', title: practice.amel, description: `${principle.name} haftası`, frequency: 'daily',
        start_date: today, due_date: sundayOf(today),
      });
      setAdded(true);
      notify('Bu haftaya eklendi.');
      onAdded?.();
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Eklenemedi.');
    } finally {
      setBusy(false);
    }
  }

  return <section className={`weekly-principle${compact ? ' is-compact' : ''}`} aria-label="Haftanın ilkesi">
    <div className="weekly-head">
      <span className="weekly-numeral" aria-hidden="true">{principle.numeral}</span>
      <div>
        <small className="eyebrow">Bu haftanın ilkesi</small>
        <h2><Link href={`/${principle.slug}`}>{principle.name}</Link></h2>
        <p className="muted">{principle.meaning}</p>
      </div>
    </div>
    {!compact && <SourcedQuote quote={principle.quote} className="makam-quote weekly-quote" />}
    <div className="weekly-practice">
      <div><small className="eyebrow">Bu haftanın ameli</small><p>{practice.amel}</p></div>
      {signedIn
        ? <button type="button" className="button secondary small" disabled={busy || added} onClick={() => void addToToday()}>{added ? 'Eklendi' : <><Plus size={14} />Bugün’e ekle</>}</button>
        : <Link href="/login" className="text-link">Giriş yap<ArrowRight size={14} /></Link>}
    </div>
    <div className="weekly-practice">
      <div><small className="eyebrow">Akşam sorusu</small><p>{practice.soru}</p></div>
      <Link href={signedIn ? '/reflections' : '/login'} className="text-link">Muhasebe<ArrowRight size={14} /></Link>
    </div>
  </section>;
}

// ---------------------------------------------------------------------------
// Bir ilkeye bağlanmış sohbet, kaynak ve buluşmalar (ilke sayfasında).
type Linked = { id: string; title: string; kind: 'lessons' | 'library' | 'events'; starts_at?: string };
const KIND_LABEL: Record<Linked['kind'], { label: string; href: string }> = {
  lessons: { label: 'Sohbet', href: '/conversations' }, library: { label: 'Kaynak', href: '/library' }, events: { label: 'Buluşma', href: '/events' },
};

export function PrincipleShelf({ slug }: { slug: string }) {
  const [items, setItems] = useState<Linked[]>([]);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let alive = true;
    void Promise.all((['lessons', 'library', 'events'] as const).map(async (kind) => {
      try {
        const result = await apiRequest(`/api/content?kind=${kind}&principle=${slug}`, 'GET');
        return ((result.items ?? []) as Array<{ id: string; title: string; starts_at?: string }>).map((item) => ({ ...item, kind }));
      } catch { return []; }
    })).then((groups) => { if (alive) { setItems(groups.flat()); setLoaded(true); } });
    return () => { alive = false; };
  }, [slug]);
  if (!loaded || !items.length) return null;
  return <section className="principle-shelf" aria-label="Bu ilkeye dair">
    <h2>Bu ilkeye dair</h2>
    <ul>{items.slice(0, 12).map((item) => <li key={`${item.kind}-${item.id}`}>
      <Link href={KIND_LABEL[item.kind].href}><small>{KIND_LABEL[item.kind].label}</small><span>{item.title}</span></Link>
    </li>)}</ul>
  </section>;
}

export function PracticeBlock({ slug }: { slug: string }) {
  const practice = PRACTICE[slug];
  if (!practice) return null;
  const current = weeklyPrinciple().slug === slug;
  return <section className="principle-practice" aria-label="Amel ve soru">
    {current && <span className="tag gold">Bu haftanın ilkesi</span>}
    <dl>
      <div><dt>Amel</dt><dd>{practice.amel}</dd></div>
      <div><dt>Akşam sorusu</dt><dd>{practice.soru}</dd></div>
    </dl>
  </section>;
}

// ---------------------------------------------------------------------------
// İlke aynası: kişinin son otuz gündeki kendi kayıtları. Puan, sıralama, yüzde yok.
type Ahit = { id: string; principle: string; title: string; intention: string; starts_on: string; ends_on: string; letter_id: string | null; status: 'active' | 'kept' | 'released'; created_at: string };

function mirrorLines(data: WorkspaceData, ahits: Ahit[]): Record<string, string[]> {
  const since = new Date();
  since.setDate(since.getDate() - 30);
  const from = localDateKey(since);
  const inRange = (date: string) => date.slice(0, 10) >= from;
  const lines: Record<string, string[]> = Object.fromEntries(PRINCIPLES.map((p) => [p.slug, []]));
  const prayers = data.prayers.filter((p) => p.completed && inRange(p.date)).length;
  const wirdDays = new Set(data.wirdLogs.filter((l) => inRange(l.date)).map((l) => l.date)).size;
  if (prayers) lines.istikamet.push(`${prayers} vakit namaz`);
  if (wirdDays) lines.istikamet.push(`${wirdDays} gün vird`);
  const reflections = data.reflections.filter((r) => inRange(r.date)).length;
  const moods = data.moods.filter((m) => localDateKey(new Date(m.recorded_at)) >= from).length;
  if (reflections) lines.tezkiye.push(`${reflections} muhasebe`);
  if (moods) lines.tezkiye.push(`${moods} hâl kaydı`);
  const dreams = data.dreams.filter((d) => inRange(d.date)).length;
  if (dreams) lines.irfan.push(`${dreams} rüya`);
  if (data.connection?.active) lines.vefa.push('Bir hocaya bağlı');
  for (const ahit of ahits.filter((a) => a.status === 'active')) lines[ahit.principle]?.push(`Ahit: ${ahit.title}`);
  return lines;
}

export function PrincipleMirror() {
  const { session, data } = useWorkspace();
  const [ahits, setAhits] = useState<Ahit[]>([]);
  useEffect(() => {
    if (!session.user) return;
    void apiRequest('/api/ahit', 'GET').then((result) => setAhits(result.items ?? [])).catch(() => setAhits([]));
  }, [session.user]);
  const lines = useMemo(() => mirrorLines(data, ahits), [data, ahits]);
  if (!session.user) return null;
  return <section className="principle-mirror" aria-label="İlke aynası">
    <header><h2>İlke aynası</h2><small className="privacy-inline"><Lock size={12} />Son otuz gün · Yalnız sen</small></header>
    <ol>{PRINCIPLES.map((p) => <li key={p.slug} className={lines[p.slug].length ? '' : 'is-quiet'}>
      <Link href={`/${p.slug}`}><span className="mirror-numeral">{p.numeral}</span><strong>{p.name}</strong></Link>
      <span>{lines[p.slug].length ? lines[p.slug].join(' · ') : '—'}</span>
    </li>)}</ol>
  </section>;
}

// ---------------------------------------------------------------------------
// Ahitlerim
export function AhitPage() {
  const { session, loading, notify, confirm } = useWorkspace();
  const [items, setItems] = useState<Ahit[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ principle: weeklyPrinciple().slug, title: '', intention: '', days: 40, letter: '' });
  const today = localDateKey(new Date());

  const load = useCallback(async () => {
    try { setItems((await apiRequest('/api/ahit', 'GET')).items ?? []); }
    catch (error) { notify(error instanceof Error ? error.message : 'Yüklenemedi.'); }
    finally { setLoaded(true); }
  }, [notify]);
  useEffect(() => { if (session.user) void load(); }, [load, session.user]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/api/ahit', 'POST', { action: 'create', ...form, days: Number(form.days), starts_on: today });
      setOpen(false);
      setForm({ principle: weeklyPrinciple().slug, title: '', intention: '', days: 40, letter: '' });
      await load();
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Kaydedilemedi.');
    } finally {
      setBusy(false);
    }
  }
  async function setStatus(item: Ahit, status: Ahit['status']) {
    try { await apiRequest('/api/ahit', 'POST', { action: 'status', id: item.id, status }); await load(); }
    catch (error) { notify(error instanceof Error ? error.message : 'Güncellenemedi.'); }
  }
  async function remove(item: Ahit) {
    if (!await confirm({ title: 'Ahdi sil', message: 'Bu ahit silinsin mi? Mühürlü mektubun Mektuplar’da kalır.', confirmLabel: 'Sil', danger: true })) return;
    try { await apiRequest('/api/ahit', 'POST', { action: 'delete', id: item.id }); await load(); }
    catch (error) { notify(error instanceof Error ? error.message : 'Silinemedi.'); }
  }

  if (!loading && !session.user) return <div className="page-stack">
    <MakamHeader room="/ahit" title="Ahitlerim" />
    <div className="empty-state">Ahit kendine verilen sözdür. <Link href="/login">Giriş yap</Link></div>
  </div>;

  const active = items.filter((item) => item.status === 'active');
  const past = items.filter((item) => item.status !== 'active');
  return <div className="page-stack">
    <MakamHeader room="/ahit" title="Ahitlerim">
      <button type="button" className="button" onClick={() => setOpen((value) => !value)}><Plus size={15} />Yeni ahit</button>
    </MakamHeader>
    <p className="privacy-inline"><Lock size={12} />Yalnız sen</p>

    {open && <form className="card stack" onSubmit={submit}>
      <div className="field"><label htmlFor="ahit-title">Ahdin</label><input id="ahit-title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} minLength={2} maxLength={160} required placeholder="Kırk gün sabah namazından sonra on dakika Kur’an" /></div>
      <div className="field-row">
        <div className="field"><label htmlFor="ahit-principle">İlke</label><select id="ahit-principle" value={form.principle} onChange={(e) => setForm({ ...form, principle: e.target.value })}>{PRINCIPLE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></div>
        <div className="field"><label htmlFor="ahit-days">Kaç gün</label><select id="ahit-days" value={form.days} onChange={(e) => setForm({ ...form, days: Number(e.target.value) })}>{[7, 21, 30, 40, 90, 120].map((days) => <option key={days} value={days}>{days} gün</option>)}</select></div>
      </div>
      <div className="field"><label htmlFor="ahit-intention">Niyet</label><textarea id="ahit-intention" value={form.intention} onChange={(e) => setForm({ ...form, intention: e.target.value })} rows={2} maxLength={2000} /></div>
      <div className="field"><label htmlFor="ahit-letter">Kendine mühürlü mektup <span className="muted">(isteğe bağlı)</span></label><textarea id="ahit-letter" value={form.letter} onChange={(e) => setForm({ ...form, letter: e.target.value })} rows={4} maxLength={5000} placeholder="Süre dolduğunda açılır." /></div>
      <div className="row"><button className="button" disabled={busy || form.title.trim().length < 2}>{busy ? 'Bir an…' : 'Ahdi yaz'}</button><button type="button" className="button ghost" onClick={() => setOpen(false)}>Vazgeç</button></div>
    </form>}

    {active.map((item) => {
      const total = Math.max(1, Math.round((new Date(item.ends_on).getTime() - new Date(item.starts_on).getTime()) / 86_400_000));
      const passed = Math.min(total, Math.max(0, Math.round((new Date(today).getTime() - new Date(item.starts_on).getTime()) / 86_400_000)));
      const done = today >= item.ends_on;
      return <article className="card ahit-card" key={item.id}>
        <div className="row spread"><Link href={`/${item.principle}`} className="tag principle-tag">{principleBySlug(item.principle)?.name}</Link><small className="muted">{done ? 'Süre doldu' : `${total} günün ${passed + 1}. günü`}</small></div>
        <h2>{item.title}</h2>
        {item.intention && <p className="muted" style={{ whiteSpace: 'pre-wrap' }}>{item.intention}</p>}
        {item.letter_id && <p className="muted"><Lock size={12} /> {done ? <Link href="/letters">Mektubun açıldı</Link> : `Mühürlü mektup ${new Date(item.ends_on).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })} günü açılır.`}</p>}
        <div className="row">
          {done && <button className="button small" onClick={() => void setStatus(item, 'kept')}>Ahdimi tuttum</button>}
          <button className="button secondary small" onClick={() => void setStatus(item, 'released')}>Bıraktım</button>
          <button className="button ghost small" onClick={() => void remove(item)}>Sil</button>
        </div>
      </article>;
    })}
    {loaded && !active.length && !open && <div className="empty-state">Kendine küçük bir söz ver.</div>}

    {past.length > 0 && <section className="stack">
      <h2 className="section-title">Geçmiş</h2>
      {past.map((item) => <div className="row spread ahit-past" key={item.id}>
        <span>{item.title}</span>
        <span className="row" style={{ gap: 8 }}><small className="muted">{item.status === 'kept' ? 'Tutuldu' : 'Bırakıldı'}</small><button className="button ghost small" onClick={() => void setStatus(item, 'active')}>Yeniden aç</button></span>
      </div>)}
    </section>}
  </div>;
}

// ---------------------------------------------------------------------------
// Hizmet panosu
type Person = { id: string; full_name: string; username: string };
type ServiceItem = { id: string; author_id: string; kind: 'istek' | 'teklif'; title: string; body: string; status: 'open' | 'closed'; created_at: string; own: boolean; author: Person | null; responded: boolean; helpers: Person[] };

export function HizmetPage() {
  const { session, loading, notify, confirm } = useWorkspace();
  const [items, setItems] = useState<ServiceItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [filter, setFilter] = useState<'all' | 'istek' | 'teklif' | 'mine'>('all');
  const [form, setForm] = useState({ kind: 'istek' as 'istek' | 'teklif', title: '', body: '' });
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try { setItems((await apiRequest('/api/hizmet', 'GET')).items ?? []); }
    catch (error) { notify(error instanceof Error ? error.message : 'Yüklenemedi.'); }
    finally { setLoaded(true); }
  }, [notify]);
  useEffect(() => { if (session.user) void load(); }, [load, session.user]);

  async function act(payload: Record<string, unknown>, done?: string) {
    setBusy(true);
    try { await apiRequest('/api/hizmet', 'POST', payload); if (done) notify(done); await load(); return true; }
    catch (error) { notify(error instanceof Error ? error.message : 'Şu an olmadı.'); return false; }
    finally { setBusy(false); }
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (await act({ action: 'create', ...form })) { setForm({ kind: form.kind, title: '', body: '' }); setOpen(false); }
  }

  if (!loading && !session.user) return <div className="page-stack">
    <MakamHeader room="/hizmet-panosu" title="Hizmet panosu" />
    <div className="empty-state">Pano üyelere açık. <Link href="/login">Giriş yap</Link></div>
  </div>;

  const shown = items.filter((item) => filter === 'mine' ? item.own : (item.status === 'open' && (filter === 'all' || item.kind === filter)));
  return <div className="page-stack">
    <MakamHeader room="/hizmet-panosu" title="Hizmet panosu">
      <button type="button" className="button" onClick={() => setOpen((value) => !value)}><Plus size={15} />Yaz</button>
    </MakamHeader>

    {open && <form className="card stack" onSubmit={submit}>
      <div className="chip-row" role="radiogroup" aria-label="Tür">
        <button type="button" role="radio" aria-checked={form.kind === 'istek'} className="chip" aria-pressed={form.kind === 'istek'} onClick={() => setForm({ ...form, kind: 'istek' })}>Yardım istiyorum</button>
        <button type="button" role="radio" aria-checked={form.kind === 'teklif'} className="chip" aria-pressed={form.kind === 'teklif'} onClick={() => setForm({ ...form, kind: 'teklif' })}>Yardım edebilirim</button>
      </div>
      <div className="field"><label htmlFor="service-title">Başlık</label><input id="service-title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} minLength={3} maxLength={140} required placeholder={form.kind === 'istek' ? 'Hasta annem için dua' : 'Arapça okumaya başlayanlara eşlik ederim'} /></div>
      <div className="field"><label htmlFor="service-body">Ayrıntı <span className="muted">(isteğe bağlı)</span></label><textarea id="service-body" value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} rows={3} maxLength={1500} /></div>
      <div className="row"><button className="button" disabled={busy || form.title.trim().length < 3}>Panoya as</button><button type="button" className="button ghost" onClick={() => setOpen(false)}>Vazgeç</button></div>
    </form>}

    <div className="chip-row" role="tablist">
      {([['all', 'Hepsi'], ['istek', 'İstekler'], ['teklif', 'Teklifler'], ['mine', 'Benimkiler']] as const).map(([value, label]) =>
        <button key={value} type="button" role="tab" className="chip" aria-selected={filter === value} onClick={() => setFilter(value)}>{label}</button>)}
    </div>

    <div className="service-board">
      {shown.map((item) => <article className={`card service-card is-${item.kind}${item.status === 'closed' ? ' is-closed' : ''}`} key={item.id}>
        <div className="row spread"><span className={`tag ${item.kind === 'istek' ? 'gold' : ''}`}>{item.kind === 'istek' ? 'İstek' : 'Teklif'}</span><small className="muted">{item.author?.full_name ?? ''} · {new Date(item.created_at).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })}</small></div>
        <h2>{item.title}</h2>
        {item.body && <p style={{ whiteSpace: 'pre-wrap' }}>{item.body}</p>}
        {item.own ? <>
          {item.helpers.length > 0 && <p className="muted">{item.kind === 'istek' ? 'Yardıma gelen' : 'Karşılık veren'}: {item.helpers.map((person) => person.full_name).join(', ')}</p>}
          <div className="row">
            {item.status === 'open' && <button className="button secondary small" disabled={busy} onClick={() => void act({ action: 'close', id: item.id }, 'Kapatıldı.')}>Kapat</button>}
            <button className="button ghost small" disabled={busy} onClick={async () => { if (await confirm({ title: 'Sil', message: 'Bu kayıt silinsin mi?', confirmLabel: 'Sil', danger: true })) void act({ action: 'delete', id: item.id }); }}>Sil</button>
          </div>
        </> : <button className="button small" disabled={busy || item.responded} onClick={() => void act({ action: 'respond', id: item.id }, 'Haber verildi.')}>
          {item.responded ? 'Haber verdin' : <><HandHeart size={14} />{item.kind === 'istek' ? 'Ben varım' : 'İsterim'}</>}
        </button>}
      </article>)}
    </div>
    {loaded && !shown.length && <div className="empty-state">{filter === 'mine' ? 'Henüz bir şey yazmadın.' : 'Pano şimdilik boş.'}</div>}
  </div>;
}
