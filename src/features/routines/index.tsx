'use client';

import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronLeft, ChevronRight, Pencil, Plus, Tags, Trash2, X } from 'lucide-react';
import { apiRequest, useWorkspace, confirmDialog } from '@/components/providers';
import { addDays, dateFromKey, formatDate, localDateKey, mondayOf, rangeDays } from '@/features/personal/utils';
import type { Assignment, AssignmentLog, PrayerSlot, WirdLog } from '@/lib/types';
import './planner.css';

type Frequency = 'once' | 'daily' | 'weekdays' | 'weekly' | 'monthly';
type Tone = 'forest' | 'gold' | 'stone' | 'plum' | 'blue';
type PrayerName = 'Sabah' | 'Öğle' | 'İkindi' | 'Akşam' | 'Yatsı';
type Category = { id: string; name: string; tone: Tone; position: number };
type Routine = { id: string; title: string; description: string; kind: 'task' | 'habit'; frequency: Frequency; days_of_week: number[]; start_date: string; due_date: string | null; anchor_prayer: PrayerSlot; scheduled_time: string | null; priority: 1 | 2 | 3; category_id: string | null };
type RoutineLog = { routine_id: string; date: string; completed: boolean };
type Prayer = { date: string; prayer: PrayerName; completed: boolean };
type DailyPlan = { date: string; note: string };
type View = 'day' | 'calendar';
type Span = 'week' | 'month';

const LANES: Array<{ id: PrayerSlot; title: string; until: string }> = [
  { id: 'Sabah', title: 'Sabah', until: 'Öğleye kadar' },
  { id: 'Öğle', title: 'Öğle', until: 'İkindiye kadar' },
  { id: 'İkindi', title: 'İkindi', until: 'Akşama kadar' },
  { id: 'Akşam', title: 'Akşam', until: 'Yatsıya kadar' },
  { id: 'Yatsı', title: 'Yatsı', until: 'Sabaha kadar' },
  { id: 'none', title: 'Esnek', until: 'Vakitsiz' },
];
const FREQUENCY_LABELS: Record<Frequency, string> = { once: 'Bir kez', daily: 'Her gün', weekdays: 'Hafta içi', weekly: 'Seçili günler', monthly: 'Her ay' };
const TONE_LABELS: Record<Tone, string> = { forest: 'Yeşil', gold: 'Altın', stone: 'Taş', plum: 'Erguvan', blue: 'Mavi' };
const WEEKDAYS = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
const DAY_NUMBERS = [1, 2, 3, 4, 5, 6, 0];

type PresetItem = { key: string; title: string; description: string; frequency: Frequency; days?: number[]; anchor: PrayerSlot; time?: string; category: string };
const EVRAD: PresetItem[] = [
  { key: 'tesbihat', title: 'Namaz sonrası tesbihat', description: '33 Sübhânallah · 33 Elhamdülillah · 33 Allâhu ekber', frequency: 'daily', anchor: 'none', category: 'İbadet' },
  { key: 'tilavet', title: 'Kur’an-ı Kerîm tilaveti', description: '', frequency: 'daily', anchor: 'Sabah', category: 'İbadet' },
  { key: 'istigfar', title: 'İstiğfar', description: '100 defa Estağfirullah', frequency: 'daily', anchor: 'none', category: 'İbadet' },
  { key: 'salavat', title: 'Salavât-ı şerîfe', description: '100 defa', frequency: 'daily', anchor: 'none', category: 'İbadet' },
  { key: 'tevhid', title: 'Kelime-i tevhîd', description: '100 defa Lâ ilâhe illallah', frequency: 'daily', anchor: 'none', category: 'İbadet' },
  { key: 'kusluk', title: 'Kuşluk namazı', description: '', frequency: 'daily', anchor: 'Sabah', category: 'İbadet' },
  { key: 'teheccud', title: 'Teheccüd namazı', description: '', frequency: 'daily', anchor: 'Yatsı', category: 'İbadet' },
  { key: 'mulk', title: 'Mülk sûresi', description: '', frequency: 'daily', anchor: 'Yatsı', category: 'İbadet' },
  { key: 'kehf', title: 'Kehf sûresi', description: 'Cuma günü', frequency: 'weekly', days: [5], anchor: 'none', category: 'İbadet' },
  { key: 'oruc', title: 'Nafile oruç', description: 'Pazartesi ve perşembe', frequency: 'weekly', days: [1, 4], anchor: 'none', category: 'İbadet' },
];

// Gündelik işler: kategori adları varsayılan kategorilerle eşleşir; kişi adlarını değiştirdiyse iş kategorisiz eklenir.
const GUNDELIK: PresetItem[] = [
  { key: 'plan', title: 'Günün işlerini planla', description: '', frequency: 'daily', anchor: 'Sabah', category: 'İş' },
  { key: 'eposta', title: 'E-postalara bak', description: '', frequency: 'weekdays', anchor: 'Öğle', category: 'İş' },
  { key: 'haftalik', title: 'Haftanın işlerini gözden geçir', description: '', frequency: 'weekly', days: [5], anchor: 'İkindi', category: 'İş' },
  { key: 'kitap', title: 'Kitap oku', description: '20 sayfa', frequency: 'daily', anchor: 'Akşam', category: 'İlim' },
  { key: 'ders', title: 'Ders çalış', description: '', frequency: 'weekdays', anchor: 'Akşam', category: 'İlim' },
  { key: 'sofra', title: 'Aileyle sofra', description: '', frequency: 'daily', anchor: 'Akşam', category: 'Ev ve aile' },
  { key: 'cocuk', title: 'Çocuklarla vakit', description: '', frequency: 'daily', anchor: 'Akşam', category: 'Ev ve aile' },
  { key: 'anne', title: 'Anne babayı ara', description: '', frequency: 'weekly', days: [0], anchor: 'none', category: 'Ev ve aile' },
  { key: 'akraba', title: 'Akraba ziyareti', description: '', frequency: 'monthly', anchor: 'none', category: 'Ev ve aile' },
  { key: 'temizlik', title: 'Ev temizliği', description: '', frequency: 'weekly', days: [6], anchor: 'none', category: 'Ev ve aile' },
  { key: 'alisveris', title: 'Haftalık alışveriş', description: '', frequency: 'weekly', days: [6], anchor: 'none', category: 'Ev ve aile' },
  { key: 'fatura', title: 'Faturaları öde', description: '', frequency: 'monthly', anchor: 'none', category: 'Ev ve aile' },
  { key: 'su', title: 'Su iç', description: 'Günde 8 bardak', frequency: 'daily', anchor: 'none', category: 'Sağlık' },
  { key: 'yuruyus', title: 'Yürüyüş', description: '30 dakika', frequency: 'daily', anchor: 'İkindi', category: 'Sağlık' },
  { key: 'spor', title: 'Egzersiz', description: '', frequency: 'weekly', days: [1, 3, 5], anchor: 'Sabah', category: 'Sağlık' },
  { key: 'ilac', title: 'İlaç / vitamin', description: '', frequency: 'daily', anchor: 'Sabah', category: 'Sağlık' },
  { key: 'uyku', title: 'Erken yat', description: '', frequency: 'daily', anchor: 'Yatsı', category: 'Sağlık' },
];
const PRESET_GROUPS: Array<{ id: 'evrad' | 'gundelik'; title: string; items: PresetItem[] }> = [
  { id: 'evrad', title: 'Evrad', items: EVRAD },
  { id: 'gundelik', title: 'Gündelik', items: GUNDELIK },
];

function scheduled(routine: Routine, date: string) {
  if (date < routine.start_date || (routine.due_date && date > routine.due_date)) return false;
  const day = dateFromKey(date).getDay();
  if (routine.frequency === 'once') return date === routine.start_date;
  if (routine.frequency === 'daily') return true;
  if (routine.frequency === 'weekdays') return day >= 1 && day <= 5;
  if (routine.frequency === 'weekly') return routine.days_of_week.length ? routine.days_of_week.includes(day) : day === dateFromKey(routine.start_date).getDay();
  return date.slice(8) === routine.start_date.slice(8);
}
function completedFor(logs: RoutineLog[], routineId: string, date: string) { return logs.some((log) => log.routine_id === routineId && log.date === date && log.completed); }
function byPlan(a: Routine, b: Routine) { return a.priority - b.priority || (a.scheduled_time ?? '99').localeCompare(b.scheduled_time ?? '99') || a.title.localeCompare(b.title, 'tr'); }
function rangeFor(anchor: string, span: Span) {
  if (span === 'week') { const start = mondayOf(anchor); return { start, end: addDays(start, 6) }; }
  const source = dateFromKey(anchor);
  const first = localDateKey(new Date(source.getFullYear(), source.getMonth(), 1, 12));
  const last = localDateKey(new Date(source.getFullYear(), source.getMonth() + 1, 0, 12));
  return { start: mondayOf(first), end: addDays(mondayOf(last), 6) };
}
function shiftAnchor(anchor: string, span: Span, direction: number) {
  const source = dateFromKey(anchor);
  return span === 'week' ? addDays(anchor, direction * 7) : localDateKey(new Date(source.getFullYear(), source.getMonth() + direction, 15, 12));
}
function currentLane(): PrayerSlot {
  const hour = new Date().getHours();
  return hour < 5 ? 'Yatsı' : hour < 12 ? 'Sabah' : hour < 16 ? 'Öğle' : hour < 19 ? 'İkindi' : hour < 21 ? 'Akşam' : 'Yatsı';
}
function errorText(error: unknown, fallback: string) { return error instanceof Error ? error.message : fallback; }

function useDialog(onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const previous = document.activeElement as HTMLElement | null;
    const focusable = () => Array.from(dialog.querySelectorAll<HTMLElement>('button, input, select, textarea, [tabindex]:not([tabindex="-1"])')).filter((el) => !el.hasAttribute('disabled'));
    focusable()[0]?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); close.current(); return; }
      if (event.key !== 'Tab') return;
      const items = focusable();
      if (!items.length) return;
      const first = items[0]; const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = overflow; previous?.focus(); };
  }, []);
  return ref;
}

function Dialog({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useDialog(onClose);
  // Sayfa geçiş animasyonu sabit konumu bozmasın diye pencere gövdeye taşınır.
  return createPortal(<div className="dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <div ref={ref} className={`dialog planner-dialog${wide ? ' is-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
      <header className="planner-dialog-head"><h2>{title}</h2><button type="button" className="icon-button" onClick={onClose} aria-label="Kapat"><X size={18} /></button></header>
      {children}
    </div>
  </div>, document.body);
}

export function RoutinesPage() {
  const { session, loading, notify, data, refresh } = useWorkspace();
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [logs, setLogs] = useState<RoutineLog[]>([]);
  const [prayerLogs, setPrayerLogs] = useState<Prayer[]>([]);
  const [plans, setPlans] = useState<DailyPlan[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [view, setView] = useState<View>('day');
  const [filter, setFilter] = useState('all');
  const [editing, setEditing] = useState<{ routine?: Routine; date: string } | null>(null);
  const [presetsOpen, setPresetsOpen] = useState(false);
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const today = localDateKey();

  async function load() {
    if (!session.user) return;
    setLoadError('');
    try {
      const result = await apiRequest(`/api/routines?start=${addDays(today, -370)}&end=${addDays(today, 90)}`, 'GET');
      setRoutines(result.routines ?? []);
      setLogs(result.logs ?? []);
      setPrayerLogs(result.prayers ?? []);
      setPlans(result.dailyPlans ?? []);
      setCategories(result.categories ?? []);
      setLoaded(true);
    } catch (error) { setLoadError(errorText(error, 'Plan yüklenemedi.')); }
  }
  useEffect(() => { if (session.user) void load(); }, [session.user]); // eslint-disable-line react-hooks/exhaustive-deps

  async function post(body: Record<string, unknown>, fallback: string, alsoRefresh = false) {
    setBusy(true);
    try {
      await apiRequest('/api/routines', 'POST', body);
      await Promise.all([load(), alsoRefresh ? refresh() : null]);
      return true;
    } catch (error) { notify(errorText(error, fallback)); return false; }
    finally { setBusy(false); }
  }
  async function teacher(body: Record<string, unknown>, fallback: string) {
    setBusy(true);
    try { await apiRequest('/api/teacher', 'POST', body); await refresh(); }
    catch (error) { notify(errorText(error, fallback)); }
    finally { setBusy(false); }
  }
  const toggle = (routine: Routine, date: string) => post({ action: 'toggle', routine_id: routine.id, date, completed: !completedFor(logs, routine.id, date), note: '' }, 'Kayıt saklanamadı.');
  const togglePrayer = (prayer: PrayerName) => post({ action: 'prayer', date: today, prayer, completed: !prayerLogs.some((entry) => entry.date === today && entry.prayer === prayer && entry.completed) }, 'Namaz kaydı saklanamadı.', true);
  const saveIntention = (note: string) => post({ action: 'intention', date: today, note }, 'Niyet saklanamadı.');
  async function archive(routine: Routine) {
    if (!await confirmDialog(`“${routine.title}” kaldırılsın mı?`)) return;
    if (await post({ action: 'delete', id: routine.id }, 'İş kaldırılamadı.')) setEditing(null);
  }
  async function addPresets(items: PresetItem[]) {
    const categoryId = (name: string) => categories.find((category) => category.name.toLocaleLowerCase('tr') === name.toLocaleLowerCase('tr'))?.id ?? null;
    setBusy(true);
    try {
      for (const item of items) {
        await apiRequest('/api/routines', 'POST', { action: 'create', title: item.title, description: item.description, kind: 'habit', frequency: item.frequency, days_of_week: item.days ?? [], start_date: today, due_date: null, anchor_prayer: item.anchor, scheduled_time: item.time ?? null, priority: 2, category_id: categoryId(item.category) });
      }
      setPresetsOpen(false);
      await load();
    } catch (error) { notify(errorText(error, 'Şablon eklenemedi.')); await load(); }
    finally { setBusy(false); }
  }

  const categoryOf = useMemo(() => new Map(categories.map((category) => [category.id, category])), [categories]);
  const visible = useMemo(() => routines.filter((routine) => filter === 'all' || routine.category_id === filter), [routines, filter]);
  const assignmentLogs = data?.assignmentLogs ?? [];
  const assignments = filter !== 'all' ? [] : (data?.assignments ?? []).filter((assignment) => assignment.start_date <= today && (!assignment.due_date || assignment.due_date >= today) && !(assignment.cadence === 'once' && assignmentLogs.filter((log) => log.assignment_id === assignment.id && log.date < today).reduce((sum, log) => sum + log.amount, 0) >= assignment.target));
  const intention = plans.find((plan) => plan.date === today)?.note ?? '';

  if (loading || (session.user && !loaded && !loadError)) return <div className="planner"><div className="planner-skeleton" /></div>;
  if (!session.user) return null;
  if (loadError) return <div className="planner"><div className="empty-state"><p>{loadError}</p><button className="button" onClick={() => void load()}>Yeniden dene</button></div></div>;

  return <section className="planner">
    <Intention note={intention} busy={busy} onSave={saveIntention} />

    <div className="planner-toolbar">
      <div className="planner-views" role="tablist" aria-label="Görünüm">
        <button role="tab" aria-selected={view === 'day'} className={view === 'day' ? 'active' : ''} onClick={() => setView('day')}>Gün</button>
        <button role="tab" aria-selected={view === 'calendar'} className={view === 'calendar' ? 'active' : ''} onClick={() => setView('calendar')}>Takvim</button>
      </div>
      <div className="planner-filters" role="group" aria-label="Kategori">
        <button className={`chip${filter === 'all' ? ' is-active' : ''}`} aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>Tümü</button>
        {categories.map((category) => <button key={category.id} className={`chip tone-${category.tone}${filter === category.id ? ' is-active' : ''}`} aria-pressed={filter === category.id} onClick={() => setFilter(filter === category.id ? 'all' : category.id)}><i className="tone-dot" />{category.name}</button>)}
        <button className="icon-button planner-tags" onClick={() => setCategoriesOpen(true)} aria-label="Kategorileri düzenle" title="Kategoriler"><Tags size={16} /></button>
      </div>
      <div className="planner-actions">
        <button className="button secondary" onClick={() => setPresetsOpen(true)}>Şablonlar</button>
        <button className="button" onClick={() => setEditing({ date: today })}><Plus size={16} /> Yeni iş</button>
      </div>
    </div>

    {view === 'day'
      ? <DayBoard today={today} routines={visible.filter((routine) => scheduled(routine, today))} logs={logs} prayerLogs={prayerLogs} assignments={assignments} assignmentLogs={assignmentLogs} categoryOf={categoryOf} busy={busy}
          onPrayer={(prayer) => void togglePrayer(prayer)}
          onToggle={(routine) => void toggle(routine, today)}
          onEdit={(routine) => setEditing({ routine, date: routine.start_date })}
          onLog={(assignment, amount) => void teacher({ action: 'log_assignment', assignment_id: assignment.id, date: today, amount }, 'Vazife kaydı saklanamadı.')}
          onMove={(assignment, slot, time) => void teacher({ action: 'move_assignment', assignment_id: assignment.id, prayer_slot: slot, scheduled_time: time }, 'Vazifenin vakti değiştirilemedi.')} />
      : <CalendarView today={today} routines={visible} logs={logs} categoryOf={categoryOf} busy={busy}
          onToggle={(routine, date) => void toggle(routine, date)}
          onEdit={(routine) => setEditing({ routine, date: routine.start_date })}
          onArchive={(routine) => void archive(routine)}
          onAdd={(date) => setEditing({ date })} />}

    <WeekSummary today={today} prayerLogs={prayerLogs} logs={logs} wirdLogs={data?.wirdLogs ?? []} assignmentLogs={assignmentLogs} />

    {editing && <RoutineDialog routine={editing.routine} date={editing.date} categories={categories} onClose={() => setEditing(null)} onArchive={(routine) => void archive(routine)} onSaved={async () => { setEditing(null); await load(); }} />}
    {presetsOpen && <PresetsDialog existing={routines.map((routine) => routine.title)} busy={busy} onClose={() => setPresetsOpen(false)} onAdd={(items) => void addPresets(items)} />}
    {categoriesOpen && <CategoriesDialog categories={categories} onClose={() => setCategoriesOpen(false)} onChanged={load} onRemoved={(id) => { if (filter === id) setFilter('all'); }} />}
  </section>;
}

function Intention({ note, busy, onSave }: { note: string; busy: boolean; onSave: (note: string) => Promise<boolean> }) {
  const [editing, setEditing] = useState(!note);
  const [value, setValue] = useState(note);
  useEffect(() => { setValue(note); setEditing(!note); }, [note]);
  if (!editing) return <section className="planner-niyet">
    <p className="planner-label">Günün niyeti</p>
    <blockquote>{note}</blockquote>
    <button className="button ghost" onClick={() => setEditing(true)}>Değiştir</button>
  </section>;
  return <form className="planner-niyet is-editing" onSubmit={async (event) => { event.preventDefault(); const next = value.trim(); if (next === note) { setEditing(!note); return; } if (await onSave(next)) setEditing(!next); }}>
    <label className="planner-label" htmlFor="planner-niyet">Günün niyeti</label>
    <div className="planner-niyet-row">
      <input id="planner-niyet" className="input" value={value} onChange={(event) => setValue(event.target.value)} maxLength={500} placeholder="Niyetini yaz" />
      <button className="button" disabled={busy}>Kaydet</button>
      {note && <button type="button" className="button ghost" onClick={() => { setValue(note); setEditing(false); }}>Vazgeç</button>}
    </div>
  </form>;
}

type BoardProps = {
  today: string; routines: Routine[]; logs: RoutineLog[]; prayerLogs: Prayer[]; assignments: Assignment[]; assignmentLogs: AssignmentLog[]; categoryOf: Map<string, Category>; busy: boolean;
  onPrayer: (prayer: PrayerName) => void; onToggle: (routine: Routine) => void; onEdit: (routine: Routine) => void;
  onLog: (assignment: Assignment, amount: number) => void; onMove: (assignment: Assignment, slot: PrayerSlot, time: string | null) => void;
};

function DayBoard({ today, routines, logs, prayerLogs, assignments, assignmentLogs, categoryOf, busy, onPrayer, onToggle, onEdit, onLog, onMove }: BoardProps) {
  const current = currentLane();
  const assignmentDone = (assignment: Assignment) => assignmentLogs.filter((log) => log.assignment_id === assignment.id && (assignment.cadence === 'once' || log.date === today)).reduce((sum, log) => sum + log.amount, 0) >= assignment.target;
  return <div className="planner-board">
    {LANES.map((lane) => {
      const items = routines.filter((routine) => routine.anchor_prayer === lane.id).sort((a, b) => Number(completedFor(logs, a.id, today)) - Number(completedFor(logs, b.id, today)) || byPlan(a, b));
      const tasks = assignments.filter((assignment) => (assignment.prayer_slot ?? 'none') === lane.id);
      const total = items.length + tasks.length;
      const done = items.filter((routine) => completedFor(logs, routine.id, today)).length + tasks.filter(assignmentDone).length;
      const prayed = lane.id !== 'none' && prayerLogs.some((entry) => entry.date === today && entry.prayer === lane.id && entry.completed);
      return <section key={lane.id} className={`planner-lane${lane.id === current ? ' is-current' : ''}`} aria-label={lane.title}>
        <header>
          {lane.id === 'none'
            ? <span className="prayer-mark is-blank" aria-hidden="true" />
            : <button className={`prayer-mark${prayed ? ' done' : ''}`} disabled={busy} aria-pressed={prayed} aria-label={`${lane.title} namazı`} title={prayed ? 'Kılındı' : 'Kılındı olarak işaretle'} onClick={() => onPrayer(lane.id as PrayerName)}><Check size={14} /></button>}
          <div><h3>{lane.title}</h3><small>{lane.until}</small></div>
          {total > 0 && <span className="planner-lane-count">{done}/{total}</span>}
        </header>
        {total > 0 && <ul>
          {items.map((routine) => <RoutineItem key={routine.id} routine={routine} category={routine.category_id ? categoryOf.get(routine.category_id) : undefined} complete={completedFor(logs, routine.id, today)} busy={busy} onToggle={() => onToggle(routine)} onEdit={() => onEdit(routine)} />)}
          {tasks.map((assignment) => <AssignmentItem key={assignment.id} assignment={assignment} today={today} logs={assignmentLogs} busy={busy} onLog={(amount) => onLog(assignment, amount)} onMove={(slot, time) => onMove(assignment, slot, time)} />)}
        </ul>}
      </section>;
    })}
  </div>;
}

function RoutineItem({ routine, category, complete, busy, onToggle, onEdit }: { routine: Routine; category?: Category; complete: boolean; busy: boolean; onToggle: () => void; onEdit: () => void }) {
  const meta = [routine.scheduled_time?.slice(0, 5), category?.name, routine.priority === 1 ? 'Önemli' : null].filter(Boolean).join(' · ');
  return <li className={`planner-item${complete ? ' is-done' : ''}${category ? ` tone-${category.tone}` : ''}`}>
    <button className="planner-check" onClick={onToggle} disabled={busy} aria-pressed={complete} aria-label={routine.title}><Check size={14} /></button>
    <div className="planner-item-copy">
      <strong>{routine.title}</strong>
      {meta && <span>{meta}</span>}
      {routine.description && <small>{routine.description}</small>}
    </div>
    <button className="planner-item-edit" onClick={onEdit} aria-label={`${routine.title}: düzenle`}><Pencil size={14} /></button>
  </li>;
}

function AssignmentItem({ assignment, today, logs, busy, onLog, onMove }: { assignment: Assignment; today: string; logs: AssignmentLog[]; busy: boolean; onLog: (amount: number) => void; onMove: (slot: PrayerSlot, time: string | null) => void }) {
  const [amount, setAmount] = useState('');
  const [open, setOpen] = useState(false);
  const own = logs.filter((log) => log.assignment_id === assignment.id);
  const todayAmount = own.filter((log) => log.date === today).reduce((sum, log) => sum + log.amount, 0);
  const earlier = assignment.cadence === 'once' ? own.filter((log) => log.date !== today).reduce((sum, log) => sum + log.amount, 0) : 0;
  const progress = earlier + todayAmount;
  const complete = progress >= assignment.target;
  return <li className={`planner-item is-vazife${complete ? ' is-done' : ''}`}>
    <button className="planner-check" disabled={busy} aria-pressed={complete} aria-label={assignment.title} onClick={() => onLog(complete ? 0 : Math.max(0, assignment.target - earlier))}><Check size={14} /></button>
    <div className="planner-item-copy">
      <strong>{assignment.title}</strong>
      <span>Vazife · {progress}/{assignment.target} {assignment.unit}{assignment.scheduled_time ? ` · ${assignment.scheduled_time.slice(0, 5)}` : ''}</span>
      {assignment.description && <small>{assignment.description}</small>}
      {!complete && <div className="planner-amount">
        <input type="number" min="0" max={assignment.target} value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="Bugün" aria-label={`${assignment.title}: bugün yapılan`} />
        <button type="button" className="button ghost" disabled={busy || !amount} onClick={() => { onLog(Math.max(0, Number(amount))); setAmount(''); }}>Kaydet</button>
      </div>}
      {open && <div className="planner-move">
        <label>Vakit<select value={assignment.prayer_slot ?? 'none'} onChange={(event) => onMove(event.target.value as PrayerSlot, assignment.scheduled_time)}>{LANES.map((lane) => <option key={lane.id} value={lane.id}>{lane.title}</option>)}</select></label>
        <label>Saat<input type="time" value={assignment.scheduled_time?.slice(0, 5) ?? ''} onChange={(event) => onMove(assignment.prayer_slot ?? 'none', event.target.value || null)} /></label>
      </div>}
    </div>
    <button className="planner-item-edit" onClick={() => setOpen((value) => !value)} aria-expanded={open} aria-label={`${assignment.title}: vaktini değiştir`}><Pencil size={14} /></button>
  </li>;
}

function CalendarView({ today, routines, logs, categoryOf, busy, onToggle, onEdit, onArchive, onAdd }: { today: string; routines: Routine[]; logs: RoutineLog[]; categoryOf: Map<string, Category>; busy: boolean; onToggle: (routine: Routine, date: string) => void; onEdit: (routine: Routine) => void; onArchive: (routine: Routine) => void; onAdd: (date: string) => void }) {
  const [span, setSpan] = useState<Span>('week');
  const [anchor, setAnchor] = useState(today);
  const [selected, setSelected] = useState(today);
  const range = useMemo(() => rangeFor(anchor, span), [anchor, span]);
  const days = useMemo(() => rangeDays(range.start, range.end), [range]);
  const dayItems = routines.filter((routine) => scheduled(routine, selected)).sort(byPlan);
  const period = span === 'week'
    ? `${formatDate(range.start, { day: 'numeric', month: 'long' })} – ${formatDate(range.end, { day: 'numeric', month: 'long' })}`
    : new Intl.DateTimeFormat('tr-TR', { month: 'long', year: 'numeric' }).format(dateFromKey(anchor));
  const go = (next: string) => { setAnchor(next); setSelected(next); };
  return <div className="planner-calendar">
    <div className="planner-calendar-main">
      <div className="planner-calendar-head">
        <div className="planner-views is-small" role="tablist" aria-label="Takvim aralığı">
          <button role="tab" aria-selected={span === 'week'} className={span === 'week' ? 'active' : ''} onClick={() => setSpan('week')}>Hafta</button>
          <button role="tab" aria-selected={span === 'month'} className={span === 'month' ? 'active' : ''} onClick={() => setSpan('month')}>Ay</button>
        </div>
        <div className="planner-period">
          <button className="icon-button" onClick={() => go(shiftAnchor(anchor, span, -1))} aria-label="Önceki"><ChevronLeft size={18} /></button>
          <strong>{period}</strong>
          <button className="icon-button" onClick={() => go(shiftAnchor(anchor, span, 1))} aria-label="Sonraki"><ChevronRight size={18} /></button>
          {selected !== today && <button className="button ghost" onClick={() => go(today)}>Bugün</button>}
        </div>
      </div>
      <div className="planner-weekdays" aria-hidden="true">{WEEKDAYS.map((day) => <span key={day}>{day}</span>)}</div>
      <div className={`planner-grid is-${span}`}>
        {days.map((date) => {
          const active = routines.filter((routine) => scheduled(routine, date));
          const done = active.filter((routine) => completedFor(logs, routine.id, date)).length;
          const outside = span === 'month' && date.slice(0, 7) !== anchor.slice(0, 7);
          return <button key={date} className={`planner-day${date === today ? ' is-today' : ''}${date === selected ? ' is-selected' : ''}${outside ? ' is-outside' : ''}${active.length && done === active.length ? ' is-complete' : ''}`} aria-pressed={date === selected} aria-label={formatDate(date, { weekday: 'long', day: 'numeric', month: 'long' })} onClick={() => setSelected(date)}>
            <time>{dateFromKey(date).getDate()}</time>
            {active.length > 0 && <small>{done}/{active.length}</small>}
          </button>;
        })}
      </div>
    </div>
    <div className="planner-side">
      <section className="planner-day-list">
        <header><h3>{formatDate(selected, { weekday: 'long', day: 'numeric', month: 'long' })}</h3><button className="button ghost" onClick={() => onAdd(selected)}><Plus size={15} /> Ekle</button></header>
        {dayItems.length
          ? <ul>{dayItems.map((routine) => <RoutineItem key={routine.id} routine={routine} category={routine.category_id ? categoryOf.get(routine.category_id) : undefined} complete={completedFor(logs, routine.id, selected)} busy={busy} onToggle={() => onToggle(routine, selected)} onEdit={() => onEdit(routine)} />)}</ul>
          : <p className="muted">Bu gün için iş yok.</p>}
      </section>
      <section className="planner-all">
        <header><h3>Tüm işler</h3><span className="muted">{routines.length}</span></header>
        {routines.length
          ? <ul>{[...routines].sort(byPlan).map((routine) => {
              const category = routine.category_id ? categoryOf.get(routine.category_id) : undefined;
              const meta = [FREQUENCY_LABELS[routine.frequency], routine.anchor_prayer !== 'none' ? routine.anchor_prayer : null, routine.scheduled_time?.slice(0, 5), category?.name].filter(Boolean).join(' · ');
              return <li key={routine.id} className={`planner-plan${category ? ` tone-${category.tone}` : ''}`}>
                <div><strong>{routine.title}</strong><span>{meta}</span></div>
                <button className="icon-button" onClick={() => onEdit(routine)} aria-label={`${routine.title}: düzenle`}><Pencil size={15} /></button>
                <button className="icon-button" onClick={() => onArchive(routine)} aria-label={`${routine.title}: kaldır`}><Trash2 size={15} /></button>
              </li>;
            })}</ul>
          : <p className="muted">Henüz iş yok.</p>}
      </section>
    </div>
  </div>;
}

function WeekSummary({ today, prayerLogs, logs, wirdLogs, assignmentLogs }: { today: string; prayerLogs: Prayer[]; logs: RoutineLog[]; wirdLogs: WirdLog[]; assignmentLogs: AssignmentLog[] }) {
  const start = mondayOf(today);
  const end = addDays(start, 6);
  const inWeek = (date: string) => date >= start && date <= end;
  const rows: Array<[string, number, string]> = [
    ['Namaz', prayerLogs.filter((entry) => inWeek(entry.date) && entry.completed).length, 'vakit'],
    ['İş', logs.filter((log) => inWeek(log.date) && log.completed).length, 'tamamlandı'],
    ['Vird', new Set(wirdLogs.filter((log) => inWeek(log.date)).map((log) => log.date)).size, 'gün'],
    ['Vazife', new Set(assignmentLogs.filter((log) => inWeek(log.date) && log.amount > 0).map((log) => `${log.assignment_id}:${log.date}`)).size, 'kayıt'],
  ];
  return <section className="planner-week" aria-label="Bu hafta">
    <h3>Bu hafta <small>{formatDate(start, { day: 'numeric', month: 'long' })} – {formatDate(end, { day: 'numeric', month: 'long' })}</small></h3>
    <dl>{rows.map(([label, count, unit]) => <div key={label}><dt>{label}</dt><dd>{count} <small>{unit}</small></dd></div>)}</dl>
  </section>;
}

function RoutineDialog({ routine, date, categories, onClose, onSaved, onArchive }: { routine?: Routine; date: string; categories: Category[]; onClose: () => void; onSaved: () => Promise<void>; onArchive: (routine: Routine) => void }) {
  const [title, setTitle] = useState(routine?.title ?? '');
  const [description, setDescription] = useState(routine?.description ?? '');
  const [categoryId, setCategoryId] = useState(routine?.category_id ?? '');
  const [anchor, setAnchor] = useState<PrayerSlot>(routine?.anchor_prayer ?? 'none');
  const [time, setTime] = useState(routine?.scheduled_time?.slice(0, 5) ?? '');
  const [frequency, setFrequency] = useState<Frequency>(routine?.frequency ?? 'once');
  const [days, setDays] = useState<number[]>(routine?.days_of_week ?? []);
  const [startDate, setStartDate] = useState(routine?.start_date ?? date);
  const [dueDate, setDueDate] = useState(routine?.due_date ?? '');
  const [priority, setPriority] = useState(String(routine?.priority ?? 2));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const frequencies: Frequency[] = ['once', 'daily', 'weekly', 'monthly', ...(routine?.frequency === 'weekdays' ? ['weekdays' as const] : [])];

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (frequency === 'weekly' && !days.length) { setError('En az bir gün seç.'); return; }
    setSaving(true); setError('');
    const payload = {
      title: title.trim(), description: description.trim(), kind: frequency === 'once' ? 'task' : 'habit', frequency,
      days_of_week: frequency === 'weekly' ? days : [], start_date: startDate, due_date: frequency === 'once' ? null : dueDate || null,
      anchor_prayer: anchor, scheduled_time: time || null, priority: Number(priority), category_id: categoryId || null,
    };
    try {
      await apiRequest('/api/routines', routine ? 'PATCH' : 'POST', routine ? { action: 'update', id: routine.id, ...payload } : { action: 'create', ...payload });
      await onSaved();
    } catch (err) { setError(errorText(err, 'Kaydedilemedi.')); }
    finally { setSaving(false); }
  }

  return <Dialog title={routine ? 'İşi düzenle' : 'Yeni iş'} onClose={onClose} wide>
    <form className="planner-form" onSubmit={submit}>
      {error && <p className="planner-form-error" role="alert">{error}</p>}
      <div className="field"><label htmlFor="pf-title">Başlık</label><input id="pf-title" className="input" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={160} required /></div>
      <div className="field-row">
        <div className="field"><label htmlFor="pf-category">Kategori</label><select id="pf-category" className="input" value={categoryId} onChange={(event) => setCategoryId(event.target.value)}><option value="">Kategorisiz</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></div>
        <div className="field"><label htmlFor="pf-priority">Öncelik</label><select id="pf-priority" className="input" value={priority} onChange={(event) => setPriority(event.target.value)}><option value="1">Önemli</option><option value="2">Normal</option><option value="3">Bekleyebilir</option></select></div>
      </div>
      <div className="field-row">
        <div className="field"><label htmlFor="pf-anchor">Vakit</label><select id="pf-anchor" className="input" value={anchor} onChange={(event) => setAnchor(event.target.value as PrayerSlot)}>{LANES.map((lane) => <option key={lane.id} value={lane.id}>{lane.id === 'none' ? 'Esnek' : `${lane.title} – ${lane.until.toLocaleLowerCase('tr')}`}</option>)}</select></div>
        <div className="field"><label htmlFor="pf-time">Saat <small>isteğe bağlı</small></label><input id="pf-time" className="input" type="time" value={time} onChange={(event) => setTime(event.target.value)} /></div>
      </div>
      <div className="field-row">
        <div className="field"><label htmlFor="pf-frequency">Tekrar</label><select id="pf-frequency" className="input" value={frequency} onChange={(event) => setFrequency(event.target.value as Frequency)}>{frequencies.map((value) => <option key={value} value={value}>{FREQUENCY_LABELS[value]}</option>)}</select></div>
        <div className="field"><label htmlFor="pf-start">{frequency === 'once' ? 'Tarih' : 'Başlangıç'}</label><input id="pf-start" className="input" type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} required /></div>
      </div>
      {frequency === 'weekly' && <div className="field"><span className="planner-field-label">Günler</span><div className="planner-days" role="group" aria-label="Günler">{WEEKDAYS.map((label, index) => { const day = DAY_NUMBERS[index]; const on = days.includes(day); return <button type="button" key={label} className={`chip${on ? ' is-active' : ''}`} aria-pressed={on} onClick={() => setDays((current) => on ? current.filter((item) => item !== day) : [...current, day].sort())}>{label}</button>; })}</div></div>}
      {frequency !== 'once' && <div className="field"><label htmlFor="pf-end">Bitiş <small>isteğe bağlı</small></label><input id="pf-end" className="input" type="date" value={dueDate} min={startDate} onChange={(event) => setDueDate(event.target.value)} /></div>}
      <div className="field"><label htmlFor="pf-note">Not <small>isteğe bağlı</small></label><textarea id="pf-note" className="input" value={description} onChange={(event) => setDescription(event.target.value)} maxLength={2000} rows={2} /></div>
      <div className="dialog-actions">
        {routine && <button type="button" className="button ghost planner-remove" onClick={() => onArchive(routine)}><Trash2 size={15} /> Kaldır</button>}
        <button type="button" className="button secondary" onClick={onClose}>Vazgeç</button>
        <button className="button" disabled={saving}>{saving ? 'Kaydediliyor…' : routine ? 'Kaydet' : 'Ekle'}</button>
      </div>
    </form>
  </Dialog>;
}

function PresetsDialog({ existing, busy, onClose, onAdd }: { existing: string[]; busy: boolean; onClose: () => void; onAdd: (items: PresetItem[]) => void }) {
  const [tab, setTab] = useState<'evrad' | 'gundelik'>('evrad');
  const [picked, setPicked] = useState<string[]>([]);
  const has = new Set(existing.map((title) => title.toLocaleLowerCase('tr')));
  const all = PRESET_GROUPS.flatMap((group) => group.items);
  const group = PRESET_GROUPS.find((item) => item.id === tab) ?? PRESET_GROUPS[0];
  const sections = tab === 'evrad' ? [{ name: '', items: group.items }] : Array.from(new Set(group.items.map((item) => item.category))).map((name) => ({ name, items: group.items.filter((item) => item.category === name) }));
  const detail = (item: PresetItem) => [item.frequency === 'weekly' ? null : FREQUENCY_LABELS[item.frequency], item.anchor !== 'none' ? item.anchor : null, item.description].filter(Boolean).join(' · ');
  return <Dialog title="Şablonlar" onClose={onClose}>
    <div className="planner-views is-small planner-preset-tabs" role="tablist" aria-label="Şablon türü">
      {PRESET_GROUPS.map((item) => <button key={item.id} role="tab" aria-selected={tab === item.id} className={tab === item.id ? 'active' : ''} onClick={() => setTab(item.id)}>{item.title}</button>)}
    </div>
    {sections.map((section) => <div key={section.name || 'all'} className="planner-preset-section">
      {section.name && <p className="planner-label">{section.name}</p>}
      <ul className="planner-evrad">
        {section.items.map((item) => {
          const added = has.has(item.title.toLocaleLowerCase('tr'));
          const on = picked.includes(item.key);
          return <li key={item.key}>
            <label className={added ? 'is-added' : ''}>
              <input type="checkbox" checked={added || on} disabled={added || busy} onChange={() => setPicked((current) => on ? current.filter((key) => key !== item.key) : [...current, item.key])} />
              <span><strong>{item.title}</strong><small>{added ? 'Ekli' : detail(item)}</small></span>
            </label>
          </li>;
        })}
      </ul>
    </div>)}
    <div className="dialog-actions">
      <button type="button" className="button secondary" onClick={onClose}>Vazgeç</button>
      <button className="button" disabled={busy || !picked.length} onClick={() => onAdd(all.filter((item) => picked.includes(item.key)))}>{busy ? 'Ekleniyor…' : picked.length ? `Ekle (${picked.length})` : 'Ekle'}</button>
    </div>
  </Dialog>;
}

function CategoriesDialog({ categories, onClose, onChanged, onRemoved }: { categories: Category[]; onClose: () => void; onChanged: () => Promise<void>; onRemoved: (id: string) => void }) {
  const [name, setName] = useState('');
  const [tone, setTone] = useState<Tone>('forest');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function call(body: Record<string, unknown>, fallback: string) {
    setBusy(true); setError('');
    try { await apiRequest('/api/routines', 'POST', body); await onChanged(); return true; }
    catch (err) { setError(errorText(err, fallback)); return false; }
    finally { setBusy(false); }
  }
  async function remove(category: Category) {
    if (!await confirmDialog(`“${category.name}” silinsin mi? İşleri kategorisiz kalır.`)) return;
    if (await call({ action: 'category_delete', id: category.id }, 'Kategori silinemedi.')) onRemoved(category.id);
  }
  return <Dialog title="Kategoriler" onClose={onClose}>
    {error && <p className="planner-form-error" role="alert">{error}</p>}
    <ul className="planner-categories">
      {categories.map((category) => <li key={category.id} className={`tone-${category.tone}`}>
        <i className="tone-dot" />
        <input className="input" defaultValue={category.name} maxLength={40} aria-label="Kategori adı" disabled={busy}
          onBlur={(event) => { const next = event.target.value.trim(); if (next && next !== category.name) void call({ action: 'category_update', id: category.id, name: next }, 'Kategori güncellenemedi.'); else event.target.value = category.name; }} />
        <select className="input" value={category.tone} aria-label="Renk" disabled={busy} onChange={(event) => void call({ action: 'category_update', id: category.id, tone: event.target.value }, 'Kategori güncellenemedi.')}>
          {(Object.keys(TONE_LABELS) as Tone[]).map((value) => <option key={value} value={value}>{TONE_LABELS[value]}</option>)}
        </select>
        <button type="button" className="icon-button" onClick={() => void remove(category)} disabled={busy} aria-label={`${category.name}: sil`}><Trash2 size={15} /></button>
      </li>)}
    </ul>
    <form className={`planner-category-add tone-${tone}`} onSubmit={async (event) => { event.preventDefault(); if (name.trim() && await call({ action: 'category_create', name: name.trim(), tone }, 'Kategori eklenemedi.')) setName(''); }}>
      <i className="tone-dot" />
      <input className="input" value={name} onChange={(event) => setName(event.target.value)} maxLength={40} placeholder="Yeni kategori" aria-label="Yeni kategori adı" />
      <select className="input" value={tone} onChange={(event) => setTone(event.target.value as Tone)} aria-label="Renk">{(Object.keys(TONE_LABELS) as Tone[]).map((value) => <option key={value} value={value}>{TONE_LABELS[value]}</option>)}</select>
      <button className="button" disabled={busy || !name.trim()}>Ekle</button>
    </form>
  </Dialog>;
}
