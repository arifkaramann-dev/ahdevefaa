'use client';

import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Check, ChevronLeft, ChevronRight, CirclePlus, Flame, ListChecks, Pencil, Repeat2, Trash2, X } from 'lucide-react';
import { apiRequest, useWorkspace } from '@/components/providers';
import { addDays, dateFromKey, formatDate, localDateKey, mondayOf, rangeDays } from '@/features/personal/utils';
import './routines.css';

type Kind = 'task' | 'habit';
type Frequency = 'once' | 'daily' | 'weekdays' | 'weekly' | 'monthly';
type Color = 'forest' | 'gold' | 'stone' | 'plum' | 'blue';
type Routine = { id: string; user_id: string; title: string; description: string; kind: Kind; frequency: Frequency; days_of_week: number[]; start_date: string; due_date: string | null; target_count: number; color: Color; is_archived: boolean };
type RoutineLog = { id: string; user_id: string; routine_id: string; date: string; completed: boolean; note: string };
type View = 'week' | 'month';

const frequencyLabels: Record<Frequency, string> = { once: 'Bir kez', daily: 'Her gün', weekdays: 'Hafta içi', weekly: 'Haftanın seçili günleri', monthly: 'Her ay' };
const colorLabels: Record<Color, string> = { forest: 'Orman', gold: 'Altın', stone: 'Taş', plum: 'Erguvan', blue: 'Mavi' };
const weekdayLabels = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
const dayNumbers = [1, 2, 3, 4, 5, 6, 0];

function scheduled(routine: Routine, date: string) {
  if (date < routine.start_date || (routine.due_date && date > routine.due_date)) return false;
  const day = dateFromKey(date).getDay();
  if (routine.frequency === 'once') return date === routine.start_date;
  if (routine.frequency === 'daily') return true;
  if (routine.frequency === 'weekdays') return day >= 1 && day <= 5;
  if (routine.frequency === 'weekly') return routine.days_of_week.length ? routine.days_of_week.includes(day) : day === dateFromKey(routine.start_date).getDay();
  return date.slice(8) === routine.start_date.slice(8);
}

function rangeFor(anchor: string, view: View) {
  if (view === 'week') { const start = mondayOf(anchor); return { start, end: addDays(start, 6) }; }
  const source = dateFromKey(anchor);
  const start = localDateKey(new Date(source.getFullYear(), source.getMonth(), 1, 12));
  const end = localDateKey(new Date(source.getFullYear(), source.getMonth() + 1, 0, 12));
  return { start, end };
}

function nextAnchor(anchor: string, view: View, direction: number) {
  const source = dateFromKey(anchor);
  if (view === 'week') return addDays(anchor, direction * 7);
  return localDateKey(new Date(source.getFullYear(), source.getMonth() + direction, 15, 12));
}

function displayRange(start: string, end: string, view: View) {
  if (view === 'week') return `${formatDate(start, { day: 'numeric', month: 'long' })} – ${formatDate(end, { day: 'numeric', month: 'long', year: 'numeric' })}`;
  return new Intl.DateTimeFormat('tr-TR', { month: 'long', year: 'numeric' }).format(dateFromKey(start));
}

function completedFor(logs: RoutineLog[], routineId: string, date: string) {
  return logs.some((log) => log.routine_id === routineId && log.date === date && log.completed);
}

function streakFor(routine: Routine, logs: RoutineLog[], today: string) {
  if (routine.frequency === 'once') return completedFor(logs, routine.id, routine.start_date) ? 1 : 0;
  let streak = 0;
  let cursor = today;
  for (let i = 0; i < 366; i += 1) {
    if (cursor < routine.start_date) break;
    if (scheduled(routine, cursor)) {
      if (!completedFor(logs, routine.id, cursor)) break;
      streak += 1;
    }
    cursor = addDays(cursor, -1);
  }
  return streak;
}

function Gate() {
  return <section className="routines-gate"><div className="routines-gate-mark"><ListChecks size={26} /></div><p className="routines-eyebrow">Kişisel düzen, sakin ilerleme</p><h2>Rutinlerinizi kendiniz için kurun.</h2><p>Görevleriniz ve alışkanlıklarınız yalnızca hesabınıza ait tutulur. Haftanızı planlamak için giriş yapın veya kendinize özel bir hesap oluşturun.</p><div className="routines-gate-actions"><a className="button" href="/login">Giriş yap</a><a className="button secondary" href="/register">Hesap oluştur</a></div></section>;
}

export function RoutinesPage() {
  const { session, loading, notify } = useWorkspace();
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [logs, setLogs] = useState<RoutineLog[]>([]);
  const [anchor, setAnchor] = useState(localDateKey());
  const [view, setView] = useState<View>('week');
  const [selectedDate, setSelectedDate] = useState(localDateKey());
  const [dialog, setDialog] = useState<{ mode: 'create' | 'edit'; routine?: Routine } | null>(null);
  const [busy, setBusy] = useState(false);
  const range = useMemo(() => rangeFor(anchor, view), [anchor, view]);
  const days = useMemo(() => rangeDays(range.start, range.end), [range]);
  const today = localDateKey();

  async function load() {
    if (!session.user) return;
    const fetchStart = addDays(today, -370);
    const fetchEnd = addDays(today, 90);
    try {
      const result = await apiRequest(`/api/routines?start=${fetchStart}&end=${fetchEnd}`, 'GET');
      setRoutines(result.routines ?? []); setLogs(result.logs ?? []);
    } catch (error) { notify(error instanceof Error ? error.message : 'Rutinler yüklenemedi.'); }
  }
  useEffect(() => { if (session.user && session.schemaReady) void load(); }, [session.user, session.schemaReady]);

  const dayRoutines = useMemo(() => routines.filter((routine) => scheduled(routine, selectedDate)), [routines, selectedDate]);
  const selectedCompleted = dayRoutines.filter((routine) => completedFor(logs, routine.id, selectedDate)).length;
  const weekStart = mondayOf(today);
  const weekEnd = addDays(weekStart, 6);
  const weekOccurrences = routines.reduce((sum, routine) => sum + rangeDays(weekStart, weekEnd).filter((date) => scheduled(routine, date)).length, 0);
  const weekDone = logs.filter((log) => log.date >= weekStart && log.date <= weekEnd && log.completed).length;
  const bestStreak = routines.reduce((max, routine) => Math.max(max, streakFor(routine, logs, today)), 0);
  const monthLabel = displayRange(range.start, range.end, view);

  async function toggle(routine: Routine, date: string) {
    setBusy(true);
    try {
      await apiRequest('/api/routines', 'POST', { action: 'toggle', routine_id: routine.id, date, completed: !completedFor(logs, routine.id, date), note: '' });
      await load();
    } catch (error) { notify(error instanceof Error ? error.message : 'Tamamlanma kaydı saklanamadı.'); }
    finally { setBusy(false); }
  }
  async function remove(routine: Routine) {
    if (!window.confirm(`“${routine.title}” rutinini arşivlemek istiyor musunuz?`)) return;
    try { await apiRequest('/api/routines', 'POST', { action: 'delete', id: routine.id }); await load(); notify('Rutin arşivlendi.'); }
    catch (error) { notify(error instanceof Error ? error.message : 'Rutin arşivlenemedi.'); }
  }

  if (loading) return <div className="routines-page"><div className="routines-skeleton" /> </div>;
  if (!session.user) return <div className="routines-page"><Gate /></div>;
  if (!session.schemaReady) return <div className="routines-page"><section className="routines-gate"><div className="routines-gate-mark"><ListChecks size={26} /></div><p className="routines-eyebrow">Kişisel alan hazırlanıyor</p><h2>Rutin tablosu henüz kurulmadı.</h2><p>Rutin migration dosyasını Supabase SQL Editor’da uyguladıktan sonra görevlerinizi burada saklayabilirsiniz.</p></section></div>;

  return <section className="routines-page">
    <header className="routines-header"><div><p className="routines-eyebrow">Kişisel plan · Rutinlerim</p><h1>Günün işini,<br /><em>kendi ritminle.</em></h1><p className="routines-intro">Günlük işleri, iyi gelen alışkanlıkları ve kendin için başlattığın planları sessizce takip et.</p></div><div className="routines-header-mark"><Repeat2 size={31} /><span>Ahde<br />Vefa</span></div></header>
    <div className="routines-summary"><article><span>Bugün</span><strong>{selectedCompleted}<small> / {dayRoutines.length || 0}</small></strong><p>{selectedDate === today ? 'Bugünün planı' : formatDate(selectedDate, { day: 'numeric', month: 'long' })}</p></article><article><span>Bu hafta</span><strong>{weekDone}<small> / {weekOccurrences || 0}</small></strong><p>Tamamlanan tekrar</p></article><article><span>Aktif plan</span><strong>{routines.length}</strong><p>Görev ve alışkanlık</p></article><article className="routines-summary-streak"><Flame size={20} /><strong>{bestStreak}</strong><p>Güncel en uzun seri</p></article></div>
    <section className="routines-toolbar"><div className="routines-view-toggle" role="group" aria-label="Takip görünümü"><button className={view === 'week' ? 'active' : ''} onClick={() => setView('week')}>Haftalık</button><button className={view === 'month' ? 'active' : ''} onClick={() => setView('month')}>Aylık</button></div><div className="routines-period"><button className="icon-button" onClick={() => { const next = nextAnchor(anchor, view, -1); setAnchor(next); setSelectedDate(next); }} aria-label="Önceki dönem"><ChevronLeft size={19} /></button><strong>{monthLabel}</strong><button className="icon-button" onClick={() => { const next = nextAnchor(anchor, view, 1); setAnchor(next); setSelectedDate(next); }} aria-label="Sonraki dönem"><ChevronRight size={19} /></button><button className="routines-today" onClick={() => { setAnchor(today); setSelectedDate(today); }}>Bugün</button></div><button className="button" onClick={() => setDialog({ mode: 'create' })}><CirclePlus size={17} /> Yeni plan</button></section>
    <section className="routines-layout"><div className="routines-calendar-card"><div className="routines-weekdays">{weekdayLabels.map((day) => <span key={day}>{day}</span>)}</div><div className={`routines-calendar-grid routines-calendar-${view}`}>{days.map((date) => { const active = routines.filter((routine) => scheduled(routine, date)); const done = active.filter((routine) => completedFor(logs, routine.id, date)).length; const outsideMonth = view === 'month' && date.slice(0, 7) !== range.start.slice(0, 7); return <button key={date} className={`routines-day${date === selectedDate ? ' selected' : ''}${date === today ? ' today' : ''}${outsideMonth ? ' muted' : ''}`} onClick={() => setSelectedDate(date)}><time>{dateFromKey(date).getDate()}</time>{active.length > 0 && <span className="routines-day-progress"><i style={{ width: `${Math.round((done / active.length) * 100)}%` }} /></span>}<small>{active.length ? `${done}/${active.length}` : ''}</small></button>; })}</div><div className="routines-calendar-note"><CalendarDays size={16} /> Gün seçerek o güne ait görevleri görüntüleyin. Halkadaki ilerleme, planlanan tekrarları gösterir.</div></div><aside className="routines-day-card"><div className="routines-day-heading"><div><p className="routines-eyebrow">Seçili gün</p><h2>{formatDate(selectedDate, { weekday: 'long', day: 'numeric', month: 'long' })}</h2></div><span className="routines-day-count">{selectedCompleted}/{dayRoutines.length}</span></div>{dayRoutines.length ? <div className="routines-day-list">{dayRoutines.map((routine) => <RoutineRow key={routine.id} routine={routine} complete={completedFor(logs, routine.id, selectedDate)} disabled={busy} onToggle={() => void toggle(routine, selectedDate)} onEdit={() => setDialog({ mode: 'edit', routine })} onRemove={() => void remove(routine)} />)}</div> : <div className="routines-empty"><ListChecks size={22} /><strong>Bu gün için plan yok.</strong><p>Yeni bir görev veya alışkanlık ekleyerek kendi ritmini başlatabilirsin.</p><button className="button secondary" onClick={() => setDialog({ mode: 'create' })}>İlk planı ekle</button></div>}</aside></section>
    <section className="routines-plans"><div className="routines-section-heading"><div><p className="routines-eyebrow">Devam eden planlar</p><h2>Görevler ve alışkanlıklar</h2></div><span>{routines.length} aktif</span></div>{routines.length ? <div className="routines-plan-list">{routines.map((routine) => <PlanCard key={routine.id} routine={routine} logs={logs} today={today} onEdit={() => setDialog({ mode: 'edit', routine })} onRemove={() => void remove(routine)} onToggle={() => void toggle(routine, selectedDate)} selectedDone={completedFor(logs, routine.id, selectedDate)} />)}</div> : <div className="routines-empty"><ListChecks size={22} /><strong>Henüz bir plan yok.</strong><p>Bir işi veya alışkanlığı küçük, takip edilebilir bir adıma dönüştür.</p></div>}</section>
    {dialog && <RoutineDialog mode={dialog.mode} routine={dialog.routine} initialDate={selectedDate} onClose={() => setDialog(null)} onSaved={async () => { setDialog(null); await load(); }} />}
  </section>;
}

function RoutineRow({ routine, complete, disabled, onToggle, onEdit, onRemove }: { routine: Routine; complete: boolean; disabled: boolean; onToggle: () => void; onEdit: () => void; onRemove: () => void }) {
  return <article className={`routines-row routine-color-${routine.color}${complete ? ' is-complete' : ''}`}><button className="routines-check" onClick={onToggle} disabled={disabled} aria-label={`${routine.title} ${complete ? 'tamamlanmadı olarak işaretle' : 'tamamlandı olarak işaretle'}`}><Check size={16} /></button><div className="routines-row-copy"><strong>{routine.title}</strong><span>{routine.kind === 'habit' ? 'Alışkanlık' : 'Görev'} · {frequencyLabels[routine.frequency]}</span>{routine.description && <p>{routine.description}</p>}</div><div className="routines-row-actions"><button className="icon-button" onClick={onEdit} aria-label={`${routine.title} düzenle`}><Pencil size={15} /></button><button className="icon-button" onClick={onRemove} aria-label={`${routine.title} arşivle`}><Trash2 size={15} /></button></div></article>;
}

function PlanCard({ routine, logs, today, onEdit, onRemove, onToggle, selectedDone }: { routine: Routine; logs: RoutineLog[]; today: string; onEdit: () => void; onRemove: () => void; onToggle: () => void; selectedDone: boolean }) {
  const streak = streakFor(routine, logs, today);
  const recent = rangeDays(addDays(today, -6), today).filter((date) => scheduled(routine, date));
  const recentDone = recent.filter((date) => completedFor(logs, routine.id, date)).length;
  return <article className={`routines-plan-card routine-color-${routine.color}`}><div className="routines-plan-top"><span className="routines-kind-badge">{routine.kind === 'habit' ? 'Alışkanlık' : 'Görev'}</span><div className="routines-row-actions"><button className="icon-button" onClick={onEdit} aria-label={`${routine.title} düzenle`}><Pencil size={15} /></button><button className="icon-button" onClick={onRemove} aria-label={`${routine.title} arşivle`}><Trash2 size={15} /></button></div></div><h3>{routine.title}</h3>{routine.description && <p>{routine.description}</p>}<div className="routines-plan-meta"><span><Repeat2 size={14} />{frequencyLabels[routine.frequency]}</span><span><Flame size={14} />{streak} gün seri</span><span>{recentDone}/{recent.length || 0} son 7 gün</span></div><div className="routines-plan-actions"><button className={`button ${selectedDone ? 'secondary' : ''}`} onClick={onToggle}><Check size={15} />{selectedDone ? 'Bugün tamamlandı' : 'Bugün tamamla'}</button><small>{routine.start_date === today ? 'Bugün başlatıldı' : `${formatDate(routine.start_date, { day: 'numeric', month: 'short' })} tarihinden beri`}</small></div></article>;
}

function RoutineDialog({ mode, routine, initialDate, onClose, onSaved }: { mode: 'create' | 'edit'; routine?: Routine; initialDate: string; onClose: () => void; onSaved: () => Promise<void> }) {
  const [title, setTitle] = useState(routine?.title ?? '');
  const [description, setDescription] = useState(routine?.description ?? '');
  const [kind, setKind] = useState<Kind>(routine?.kind ?? 'task');
  const [frequency, setFrequency] = useState<Frequency>(routine?.frequency ?? 'once');
  const [days, setDays] = useState<number[]>(routine?.days_of_week ?? []);
  const [startDate, setStartDate] = useState(routine?.start_date ?? initialDate);
  const [dueDate, setDueDate] = useState(routine?.due_date ?? '');
  const [targetCount, setTargetCount] = useState(String(routine?.target_count ?? 1));
  const [color, setColor] = useState<Color>(routine?.color ?? 'forest');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setSaving(true); setError('');
    try {
      const payload = { title, description, kind, frequency, days_of_week: days, start_date: startDate, due_date: dueDate || null, target_count: Number(targetCount), color };
      await apiRequest('/api/routines', mode === 'create' ? 'POST' : 'PATCH', mode === 'create' ? { action: 'create', ...payload } : { action: 'update', id: routine?.id, ...payload });
      await onSaved();
    } catch (err) { setError(err instanceof Error ? err.message : 'Rutin kaydedilemedi.'); }
    finally { setSaving(false); }
  }
  function toggleDay(day: number) { setDays((current) => current.includes(day) ? current.filter((item) => item !== day) : [...current, day].sort()); }
  return <div className="routines-dialog-backdrop" role="presentation"><div className="routines-dialog" role="dialog" aria-modal="true" aria-labelledby="routine-dialog-title"><div className="routines-dialog-heading"><div><p className="routines-eyebrow">{mode === 'create' ? 'Yeni plan' : 'Planı düzenle'}</p><h2 id="routine-dialog-title">{mode === 'create' ? 'Ritmini başlat.' : 'Planını yenile.'}</h2></div><button className="icon-button" onClick={onClose} aria-label="Pencereyi kapat"><X size={19} /></button></div><form className="routines-form" onSubmit={submit}>{error && <p className="routines-form-error">{error}</p>}<label className="routines-field"><span>Başlık</span><input className="input" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Örn. Sabah yürüyüşü" maxLength={160} required /></label><div className="routines-form-row"><label className="routines-field"><span>Tür</span><select className="input" value={kind} onChange={(event) => setKind(event.target.value as Kind)}><option value="task">Görev</option><option value="habit">Alışkanlık</option></select></label><label className="routines-field"><span>Tekrar</span><select className="input" value={frequency} onChange={(event) => setFrequency(event.target.value as Frequency)}>{Object.entries(frequencyLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label></div>{frequency === 'weekly' && <div className="routines-field"><span>Tekrarlanacak günler</span><div className="routines-day-picker">{weekdayLabels.map((label, index) => <button type="button" key={label} className={days.includes(dayNumbers[index]) ? 'selected' : ''} onClick={() => toggleDay(dayNumbers[index])}>{label}</button>)}</div></div>}<label className="routines-field"><span>Not <small>(isteğe bağlı)</small></span><textarea className="input" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Bu plan sana neyi hatırlatsın?" maxLength={2000} rows={3} /></label><div className="routines-form-row"><label className="routines-field"><span>Başlangıç</span><input className="input" type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} required /></label><label className="routines-field"><span>Bitiş <small>(isteğe bağlı)</small></span><input className="input" type="date" value={dueDate} min={startDate} onChange={(event) => setDueDate(event.target.value)} /></label></div><div className="routines-form-row"><label className="routines-field"><span>Hedef tekrar</span><input className="input" type="number" min="1" max="100" value={targetCount} onChange={(event) => setTargetCount(event.target.value)} /></label><label className="routines-field"><span>Renk</span><select className="input" value={color} onChange={(event) => setColor(event.target.value as Color)}>{Object.entries(colorLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label></div><div className="routines-form-actions"><button type="button" className="button ghost" onClick={onClose}>Vazgeç</button><button className="button" disabled={saving}>{saving ? 'Kaydediliyor…' : mode === 'create' ? 'Planı başlat' : 'Değişiklikleri kaydet'}</button></div></form></div></div>;
}
