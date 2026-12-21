'use client';

import { PrincipleMirror, WeeklyPrinciple } from '@/features/principles';
import { useEffect, useMemo, useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Bell, Check, ChevronLeft, ChevronRight, GripVertical, LocateFixed, Pencil, Plus, Tags, Trash2, X } from 'lucide-react';
import { CITIES, PRAYER_SLOTS, formatTime, prayerTimes, type PrayerTimes } from '@/lib/prayer-times';
import { apiRequest, useWorkspace, confirmDialog } from '@/components/providers';
import { YoutubeLink, YoutubePlayer } from '@/components/youtube-player';
import { addDays, dateFromKey, formatDate, localDateKey, mondayOf, rangeDays } from '@/features/personal/utils';
import type { Assignment, AssignmentLog, PrayerSlot, WirdLog } from '@/lib/types';
import './planner.css';

type Frequency = 'once' | 'daily' | 'weekdays' | 'weekly' | 'monthly';
type Tone = 'forest' | 'gold' | 'stone' | 'plum' | 'blue';
type PrayerName = 'Sabah' | 'Öğle' | 'İkindi' | 'Akşam' | 'Yatsı';
type Category = { id: string; name: string; tone: Tone; position: number };
type Routine = { id: string; title: string; description: string; kind: 'task' | 'habit'; frequency: Frequency; days_of_week: number[]; start_date: string; due_date: string | null; anchor_prayer: PrayerSlot; scheduled_time: string | null; remind_minutes?: number | null; priority: 1 | 2 | 3; category_id: string | null };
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

type TemplateKind = 'evrad' | 'gundelik';
type Template = { id: string; owner_id: string | null; kind: TemplateKind; title: string; description: string; frequency: Frequency; days_of_week: number[]; anchor_prayer: SlotChoice; category: string; position: number };
type SlotChoice = PrayerSlot | 'Beş vakit';
type Draft = { description: string; anchor: SlotChoice; frequency: Frequency; days: number[] };
const TEMPLATE_KINDS: Array<{ id: TemplateKind; title: string }> = [{ id: 'evrad', title: 'Evrad' }, { id: 'gundelik', title: 'Gündelik' }];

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
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [view, setView] = useState<View>('day');
  const [filter, setFilter] = useState('all');
  const [editing, setEditing] = useState<{ routine?: Routine; date: string } | null>(null);
  const [presetsOpen, setPresetsOpen] = useState(false);
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [remindersOpen, setRemindersOpen] = useState(false);
  const [vakit, setVakit] = useState<ReminderSettings | null>(null);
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
      setTemplates(result.templates ?? []);
      setLoaded(true);
      apiRequest('/api/reminders', 'GET').then((r) => setVakit(r.settings ?? null)).catch(() => undefined);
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
  async function addTemplates(items: Array<{ template: Template; draft: Draft }>) {
    const categoryId = (name: string) => categories.find((category) => category.name.toLocaleLowerCase('tr') === name.toLocaleLowerCase('tr'))?.id ?? null;
    setBusy(true);
    try {
      for (const { template, draft } of items) {
        await apiRequest('/api/routines', 'POST', { action: 'create', title: template.title, description: draft.description, kind: draft.frequency === 'once' ? 'task' : 'habit', frequency: draft.frequency, days_of_week: draft.frequency === 'weekly' ? draft.days : [], start_date: today, due_date: null, anchor_prayer: draft.anchor, scheduled_time: null, priority: 2, category_id: categoryId(template.category) });
      }
      setPresetsOpen(false);
      await load();
    } catch (error) { notify(errorText(error, 'Şablon eklenemedi.')); await load(); }
    finally { setBusy(false); }
  }
  async function moveRoutine(routine: Routine, slot: PrayerSlot) {
    if (routine.anchor_prayer === slot) return;
    setRoutines((current) => current.map((item) => item.id === routine.id ? { ...item, anchor_prayer: slot } : item));
    try { await apiRequest('/api/routines', 'PATCH', { action: 'update', id: routine.id, anchor_prayer: slot }); }
    catch (error) { notify(errorText(error, 'Vakit değiştirilemedi.')); await load(); }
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
    <DayOpening today={today} />
    <WeeklyPrinciple compact onAdded={() => void load()} />
    <Intention note={intention} busy={busy} onSave={saveIntention} />

    {loaded && <PrayerStrip settings={vakit} today={today} onOpen={() => setRemindersOpen(true)} />}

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
      ? <DayBoard times={vakit?.latitude != null && vakit?.longitude != null ? prayerTimes(Number(vakit.latitude), Number(vakit.longitude), today) : null} timezone={vakit?.timezone ?? 'Europe/Istanbul'} today={today} routines={visible.filter((routine) => scheduled(routine, today))} logs={logs} prayerLogs={prayerLogs} assignments={assignments} assignmentLogs={assignmentLogs} categoryOf={categoryOf} busy={busy}
          onPrayer={(prayer) => void togglePrayer(prayer)}
          onToggle={(routine) => void toggle(routine, today)}
          onEdit={(routine) => setEditing({ routine, date: routine.start_date })}
          onMoveRoutine={(routine, slot) => void moveRoutine(routine, slot)}
          onLog={(assignment, amount) => void teacher({ action: 'log_assignment', assignment_id: assignment.id, date: today, amount }, 'Vazife kaydı saklanamadı.')}
          onMove={(assignment, slot, time) => void teacher({ action: 'move_assignment', assignment_id: assignment.id, prayer_slot: slot, scheduled_time: time }, 'Vazifenin vakti değiştirilemedi.')} />
      : <CalendarView today={today} routines={visible} logs={logs} categoryOf={categoryOf} busy={busy}
          onToggle={(routine, date) => void toggle(routine, date)}
          onEdit={(routine) => setEditing({ routine, date: routine.start_date })}
          onArchive={(routine) => void archive(routine)}
          onAdd={(date) => setEditing({ date })} />}

    <WeekSummary today={today} prayerLogs={prayerLogs} logs={logs} wirdLogs={data?.wirdLogs ?? []} assignmentLogs={assignmentLogs} />
    <PrincipleMirror />

    {editing && <RoutineDialog routine={editing.routine} date={editing.date} categories={categories} onClose={() => setEditing(null)} onArchive={(routine) => void archive(routine)} onSaved={async () => { setEditing(null); await load(); }} />}
    {presetsOpen && <TemplatesDialog templates={templates} categories={categories} me={session.user?.id ?? ''} isAdmin={session.role === 'admin'} existing={routines.map((routine) => routine.title)} busy={busy} onClose={() => setPresetsOpen(false)} onAdd={(items) => void addTemplates(items)} onChanged={load} />}
    {remindersOpen && <RemindersDialog settings={vakit} onClose={() => setRemindersOpen(false)} onSaved={(next) => setVakit(next)} />}
    {categoriesOpen && <CategoriesDialog categories={categories} onClose={() => setCategoriesOpen(false)} onChanged={load} onRemoved={(id) => { if (filter === id) setFilter('all'); }} />}
  </section>;
}

type OpeningVideo = { id: string; title: string; category: string; source: string; video_id: string };

// Güne başlarken: hocanın o güne ayırdığı sohbet (YouTube). "Bugünlük kapat" yalnızca bu cihazda, o gün için gizler.
function DayOpening({ today }: { today: string }) {
  const [video, setVideo] = useState<OpeningVideo | null>(null);
  const [closed, setClosed] = useState(true);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    setClosed(window.localStorage.getItem('ahde-opening-closed') === today);
    apiRequest(`/api/content?kind=today&date=${today}`, 'GET').then((result) => setVideo(result.item ?? null)).catch(() => setVideo(null));
  }, [today]);
  if (!video || closed) return null;
  return <section className={`day-opening${playing ? ' is-playing' : ''}`} aria-label="Güne başlarken">
    <YoutubePlayer id={video.video_id} title={video.title} compact={!playing} onPlay={() => setPlaying(true)} />
    <div className="day-opening-copy">
      <p className="planner-label">Güne başlarken</p>
      <h2>{video.title}</h2>
      {(video.category || video.source) && <span className="muted">{[video.category, video.source].filter(Boolean).join(' · ')}</span>}
      <div className="day-opening-actions">
        <YoutubeLink id={video.video_id} />
        <button type="button" className="button ghost small" onClick={() => { window.localStorage.setItem('ahde-opening-closed', today); setClosed(true); }}>Bugünlük kapat</button>
      </div>
    </div>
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
  times: PrayerTimes | null; timezone: string;
  today: string; routines: Routine[]; logs: RoutineLog[]; prayerLogs: Prayer[]; assignments: Assignment[]; assignmentLogs: AssignmentLog[]; categoryOf: Map<string, Category>; busy: boolean;
  onPrayer: (prayer: PrayerName) => void; onToggle: (routine: Routine) => void; onEdit: (routine: Routine) => void; onMoveRoutine: (routine: Routine, slot: PrayerSlot) => void;
  onLog: (assignment: Assignment, amount: number) => void; onMove: (assignment: Assignment, slot: PrayerSlot, time: string | null) => void;
};
type Drag = { kind: 'routine' | 'assignment'; id: string; title: string; from: PrayerSlot; x: number; y: number; over: PrayerSlot | null };

// Sürükle-bırak: tutamaçtan basılı tutulan iş, imleç (veya parmak) hangi vaktin üzerinde bırakılırsa oraya taşınır.
function useLaneDrag(onDrop: (drag: Drag, slot: PrayerSlot) => void) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const dropRef = useRef(onDrop);
  dropRef.current = onDrop;
  useEffect(() => {
    if (!drag) return;
    const laneAt = (x: number, y: number) => (document.elementFromPoint(x, y)?.closest('[data-lane]')?.getAttribute('data-lane') ?? null) as PrayerSlot | null;
    const move = (event: PointerEvent) => {
      event.preventDefault();
      if (event.clientY < 70) window.scrollBy(0, -14);
      else if (event.clientY > window.innerHeight - 70) window.scrollBy(0, 14);
      const next = { ...dragRef.current!, x: event.clientX, y: event.clientY, over: laneAt(event.clientX, event.clientY) };
      dragRef.current = next; setDrag(next);
    };
    const end = (event: PointerEvent) => {
      const current = dragRef.current;
      const slot = laneAt(event.clientX, event.clientY);
      dragRef.current = null; setDrag(null);
      if (current && slot && slot !== current.from) dropRef.current(current, slot);
    };
    const cancel = (event: KeyboardEvent) => { if (event.key === 'Escape') { dragRef.current = null; setDrag(null); } };
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    window.addEventListener('keydown', cancel);
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end); window.removeEventListener('keydown', cancel); };
  }, [drag !== null]); // eslint-disable-line react-hooks/exhaustive-deps
  const start = (event: ReactPointerEvent, item: Omit<Drag, 'x' | 'y' | 'over'>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    const next = { ...item, x: event.clientX, y: event.clientY, over: item.from };
    dragRef.current = next; setDrag(next);
  };
  return { drag, start };
}

function DayBoard({ times, timezone, today, routines, logs, prayerLogs, assignments, assignmentLogs, categoryOf, busy, onPrayer, onToggle, onEdit, onMoveRoutine, onLog, onMove }: BoardProps) {
  const current = currentLane();
  const assignmentDone = (assignment: Assignment) => assignmentLogs.filter((log) => log.assignment_id === assignment.id && (assignment.cadence === 'once' || log.date === today)).reduce((sum, log) => sum + log.amount, 0) >= assignment.target;
  const { drag, start } = useLaneDrag((item, slot) => {
    if (item.kind === 'routine') { const routine = routines.find((entry) => entry.id === item.id); if (routine) onMoveRoutine(routine, slot); }
    else { const assignment = assignments.find((entry) => entry.id === item.id); if (assignment) onMove(assignment, slot, assignment.scheduled_time); }
  });
  return <div className={`planner-board${drag ? ' is-dragging' : ''}`}>
    {LANES.map((lane) => {
      const items = routines.filter((routine) => routine.anchor_prayer === lane.id).sort((a, b) => Number(completedFor(logs, a.id, today)) - Number(completedFor(logs, b.id, today)) || byPlan(a, b));
      const tasks = assignments.filter((assignment) => (assignment.prayer_slot ?? 'none') === lane.id);
      const total = items.length + tasks.length;
      const done = items.filter((routine) => completedFor(logs, routine.id, today)).length + tasks.filter(assignmentDone).length;
      const prayed = lane.id !== 'none' && prayerLogs.some((entry) => entry.date === today && entry.prayer === lane.id && entry.completed);
      const isDrop = drag && drag.over === lane.id && drag.from !== lane.id;
      return <section key={lane.id} data-lane={lane.id} className={`planner-lane${lane.id === current ? ' is-current' : ''}${isDrop ? ' is-drop' : ''}`} aria-label={lane.title}>
        <header>
          {lane.id === 'none'
            ? <span className="prayer-mark is-blank" aria-hidden="true" />
            : <button className={`prayer-mark${prayed ? ' done' : ''}`} disabled={busy} aria-pressed={prayed} aria-label={`${lane.title} namazı`} title={prayed ? 'Kılındı' : 'Kılındı olarak işaretle'} onClick={() => onPrayer(lane.id as PrayerName)}><Check size={14} /></button>}
          <div><h3>{lane.title}</h3><small>{times && lane.id !== 'none' ? `≈ ${formatTime(times[lane.id as keyof PrayerTimes], timezone)}` : lane.until}</small></div>
          {total > 0 && <span className="planner-lane-count">{done}/{total}</span>}
        </header>
        {total > 0 && <ul>
          {items.map((routine) => <RoutineItem key={routine.id} routine={routine} category={routine.category_id ? categoryOf.get(routine.category_id) : undefined} complete={completedFor(logs, routine.id, today)} busy={busy} dragging={drag?.id === routine.id} onGrab={(event) => start(event, { kind: 'routine', id: routine.id, title: routine.title, from: lane.id })} onToggle={() => onToggle(routine)} onEdit={() => onEdit(routine)} />)}
          {tasks.map((assignment) => <AssignmentItem key={assignment.id} assignment={assignment} today={today} logs={assignmentLogs} busy={busy} dragging={drag?.id === assignment.id} onGrab={(event) => start(event, { kind: 'assignment', id: assignment.id, title: assignment.title, from: lane.id })} onLog={(amount) => onLog(assignment, amount)} onMove={(slot, time) => onMove(assignment, slot, time)} />)}
        </ul>}
      </section>;
    })}
    {drag && createPortal(<div className="planner-ghost" style={{ left: drag.x, top: drag.y }} aria-hidden="true">{drag.title}</div>, document.body)}
  </div>;
}

function Grip({ title, onGrab }: { title: string; onGrab: (event: ReactPointerEvent) => void }) {
  return <span className="planner-grip" onPointerDown={onGrab} title="Sürükleyip başka vakte bırak" aria-label={`${title}: taşı`} role="button" tabIndex={-1}><GripVertical size={14} /></span>;
}

function RoutineItem({ routine, category, complete, busy, dragging = false, onGrab, onToggle, onEdit }: { routine: Routine; category?: Category; complete: boolean; busy: boolean; dragging?: boolean; onGrab?: (event: ReactPointerEvent) => void; onToggle: () => void; onEdit: () => void }) {
  const meta = [routine.scheduled_time?.slice(0, 5), category?.name, routine.priority === 1 ? 'Önemli' : null].filter(Boolean).join(' · ');
  return <li className={`planner-item${complete ? ' is-done' : ''}${category ? ` tone-${category.tone}` : ''}${onGrab ? ' has-grip' : ''}${dragging ? ' is-lifted' : ''}`}>
    {onGrab && <Grip title={routine.title} onGrab={onGrab} />}
    <button className="planner-check" onClick={onToggle} disabled={busy} aria-pressed={complete} aria-label={routine.title}><Check size={14} /></button>
    <div className="planner-item-copy">
      <strong>{routine.title}</strong>
      {meta && <span>{meta}</span>}
      {routine.description && <small>{routine.description}</small>}
    </div>
    <button className="planner-item-edit" onClick={onEdit} aria-label={`${routine.title}: düzenle`}><Pencil size={14} /></button>
  </li>;
}

function AssignmentItem({ assignment, today, logs, busy, dragging = false, onGrab, onLog, onMove }: { assignment: Assignment; today: string; logs: AssignmentLog[]; busy: boolean; dragging?: boolean; onGrab?: (event: ReactPointerEvent) => void; onLog: (amount: number) => void; onMove: (slot: PrayerSlot, time: string | null) => void }) {
  const [amount, setAmount] = useState('');
  const [open, setOpen] = useState(false);
  const own = logs.filter((log) => log.assignment_id === assignment.id);
  const todayAmount = own.filter((log) => log.date === today).reduce((sum, log) => sum + log.amount, 0);
  const earlier = assignment.cadence === 'once' ? own.filter((log) => log.date !== today).reduce((sum, log) => sum + log.amount, 0) : 0;
  const progress = earlier + todayAmount;
  const complete = progress >= assignment.target;
  return <li className={`planner-item is-vazife${complete ? ' is-done' : ''}${onGrab ? ' has-grip' : ''}${dragging ? ' is-lifted' : ''}`}>
    {onGrab && <Grip title={assignment.title} onGrab={onGrab} />}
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
  const [anchor, setAnchor] = useState<SlotChoice>(routine?.anchor_prayer ?? 'none');
  const [time, setTime] = useState(routine?.scheduled_time?.slice(0, 5) ?? '');
  const [frequency, setFrequency] = useState<Frequency>(routine?.frequency ?? 'once');
  const [days, setDays] = useState<number[]>(routine?.days_of_week ?? []);
  const [startDate, setStartDate] = useState(routine?.start_date ?? date);
  const [dueDate, setDueDate] = useState(routine?.due_date ?? '');
  const [priority, setPriority] = useState(String(routine?.priority ?? 2));
  const [remind, setRemind] = useState(routine?.remind_minutes == null ? '' : String(routine.remind_minutes));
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
      remind_minutes: remind === '' ? null : Number(remind),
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
        <div className="field"><label htmlFor="pf-anchor">Vakit</label><select id="pf-anchor" className="input" value={anchor} onChange={(event) => { const next = event.target.value as SlotChoice; setAnchor(next); if (next === 'Beş vakit') { setTime(''); if (frequency === 'once') setFrequency('daily'); } }}>{!routine && <option value="Beş vakit">Beş vakit sonrası</option>}{LANES.map((lane) => <option key={lane.id} value={lane.id}>{lane.id === 'none' ? 'Esnek' : `${lane.title} – ${lane.until.toLocaleLowerCase('tr')}`}</option>)}</select></div>
        <div className="field"><label htmlFor="pf-time">Saat <small>isteğe bağlı</small></label><input id="pf-time" className="input" type="time" value={time} disabled={anchor === 'Beş vakit'} onChange={(event) => setTime(event.target.value)} /></div>
      </div>
      <div className="field-row">
        <div className="field"><label htmlFor="pf-frequency">Tekrar</label><select id="pf-frequency" className="input" value={frequency} onChange={(event) => setFrequency(event.target.value as Frequency)}>{frequencies.map((value) => <option key={value} value={value}>{FREQUENCY_LABELS[value]}</option>)}</select></div>
        <div className="field"><label htmlFor="pf-start">{frequency === 'once' ? 'Tarih' : 'Başlangıç'}</label><input id="pf-start" className="input" type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} required /></div>
      </div>
      {frequency === 'weekly' && <div className="field"><span className="planner-field-label">Günler</span><div className="planner-days" role="group" aria-label="Günler">{WEEKDAYS.map((label, index) => { const day = DAY_NUMBERS[index]; const on = days.includes(day); return <button type="button" key={label} className={`chip${on ? ' is-active' : ''}`} aria-pressed={on} onClick={() => setDays((current) => on ? current.filter((item) => item !== day) : [...current, day].sort())}>{label}</button>; })}</div></div>}
      {frequency !== 'once' && <div className="field"><label htmlFor="pf-end">Bitiş <small>isteğe bağlı</small></label><input id="pf-end" className="input" type="date" value={dueDate} min={startDate} onChange={(event) => setDueDate(event.target.value)} /></div>}
      <div className="field"><label htmlFor="pf-remind">Hatırlat</label><select id="pf-remind" className="input" value={remind} onChange={(event) => setRemind(event.target.value)}>
        <option value="">Kapalı</option><option value="0">Vaktinde</option>{[5, 10, 15, 30, 60].map((value) => <option key={value} value={value}>{value} dk önce</option>)}{[5, 10, 15, 30, 60].map((value) => <option key={-value} value={-value}>{value} dk sonra</option>)}
      </select>{remind !== '' && anchor === 'none' && !time && <small>Saat ya da vakit seç.</small>}{remind !== '' && !time && anchor !== 'none' && <small>Vakte göre hatırlatma için yukarıdaki vakitler şeridinden ilini seç.</small>}</div>
      <div className="field"><label htmlFor="pf-note">Not <small>isteğe bağlı</small></label><textarea id="pf-note" className="input" value={description} onChange={(event) => setDescription(event.target.value)} maxLength={2000} rows={2} /></div>
      <div className="dialog-actions">
        {routine && <button type="button" className="button ghost planner-remove" onClick={() => onArchive(routine)}><Trash2 size={15} /> Kaldır</button>}
        <button type="button" className="button secondary" onClick={onClose}>Vazgeç</button>
        <button className="button" disabled={saving}>{saving ? 'Kaydediliyor…' : routine ? 'Kaydet' : 'Ekle'}</button>
      </div>
    </form>
  </Dialog>;
}

function draftOf(template: Template): Draft {
  return { description: template.description, anchor: template.anchor_prayer, frequency: template.frequency, days: template.days_of_week };
}
function templateDetail(template: { frequency: Frequency; days_of_week: number[]; anchor_prayer: SlotChoice; description: string }) {
  const days = template.frequency === 'weekly' ? DAY_NUMBERS.filter((day) => template.days_of_week.includes(day)).map((day) => WEEKDAYS[DAY_NUMBERS.indexOf(day)]).join(', ') : FREQUENCY_LABELS[template.frequency];
  return [days, template.anchor_prayer !== 'none' ? template.anchor_prayer : null, template.description].filter(Boolean).join(' · ');
}

function DaysPicker({ days, onChange }: { days: number[]; onChange: (days: number[]) => void }) {
  return <div className="planner-days" role="group" aria-label="Günler">{WEEKDAYS.map((label, index) => { const day = DAY_NUMBERS[index]; const on = days.includes(day); return <button type="button" key={label} className={`chip${on ? ' is-active' : ''}`} aria-pressed={on} onClick={() => onChange(on ? days.filter((item) => item !== day) : [...days, day].sort())}>{label}</button>; })}</div>;
}

function DraftEditor({ draft, onChange }: { draft: Draft; onChange: (draft: Draft) => void }) {
  return <div className="planner-draft">
    <input className="input" value={draft.description} onChange={(event) => onChange({ ...draft, description: event.target.value })} maxLength={500} placeholder="Adet veya not" aria-label="Adet veya not" />
    <select className="input" value={draft.anchor} onChange={(event) => onChange({ ...draft, anchor: event.target.value as SlotChoice })} aria-label="Vakit"><option value="Beş vakit">Beş vakit sonrası</option>{LANES.map((lane) => <option key={lane.id} value={lane.id}>{lane.title}</option>)}</select>
    <select className="input" value={draft.frequency} onChange={(event) => onChange({ ...draft, frequency: event.target.value as Frequency })} aria-label="Tekrar">{(['daily', 'weekdays', 'weekly', 'monthly', 'once'] as Frequency[]).map((value) => <option key={value} value={value}>{FREQUENCY_LABELS[value]}</option>)}</select>
    {draft.frequency === 'weekly' && <DaysPicker days={draft.days} onChange={(days) => onChange({ ...draft, days })} />}
  </div>;
}

function TemplatesDialog({ templates, categories, me, isAdmin, existing, busy, onClose, onAdd, onChanged }: { templates: Template[]; categories: Category[]; me: string; isAdmin: boolean; existing: string[]; busy: boolean; onClose: () => void; onAdd: (items: Array<{ template: Template; draft: Draft }>) => void; onChanged: () => Promise<void> }) {
  const [tab, setTab] = useState<TemplateKind>('evrad');
  const [picked, setPicked] = useState<Record<string, Draft>>({});
  const [editing, setEditing] = useState<Template | 'new' | null>(null);
  const has = new Set(existing.map((title) => title.toLocaleLowerCase('tr')));
  const list = templates.filter((template) => template.kind === tab).sort((a, b) => Number(a.owner_id !== null) - Number(b.owner_id !== null) || a.position - b.position);
  const sections = tab === 'evrad' ? [{ name: '', items: list }] : Array.from(new Set(list.map((item) => item.category || 'Diğer'))).map((name) => ({ name, items: list.filter((item) => (item.category || 'Diğer') === name) }));
  const count = Object.keys(picked).length;
  const invalid = Object.values(picked).some((draft) => draft.frequency === 'weekly' && !draft.days.length);
  const canEdit = (template: Template) => template.owner_id === me || (template.owner_id === null && isAdmin);

  if (editing) return <Dialog title={editing === 'new' ? 'Yeni şablon' : 'Şablonu düzenle'} onClose={onClose}>
    <TemplateEditor template={editing === 'new' ? undefined : editing} kind={tab} categories={categories} isAdmin={isAdmin} onBack={() => setEditing(null)} onSaved={async () => { setEditing(null); await onChanged(); }} />
  </Dialog>;

  return <Dialog title="Şablonlar" onClose={onClose}>
    <div className="planner-views is-small planner-preset-tabs" role="tablist" aria-label="Şablon türü">
      {TEMPLATE_KINDS.map((item) => <button key={item.id} role="tab" aria-selected={tab === item.id} className={tab === item.id ? 'active' : ''} onClick={() => setTab(item.id)}>{item.title}</button>)}
    </div>
    {!list.length && <p className="muted">Bu listede şablon yok.</p>}
    {sections.map((section) => <div key={section.name || 'all'} className="planner-preset-section">
      {section.name && <p className="planner-label">{section.name}</p>}
      <ul className="planner-evrad">
        {section.items.map((template) => {
          const added = has.has(template.title.toLocaleLowerCase('tr'));
          const draft = picked[template.id];
          return <li key={template.id}>
            <div className={`planner-template${added ? ' is-added' : ''}`}>
              <label>
                <input type="checkbox" checked={added || Boolean(draft)} disabled={added || busy} onChange={() => setPicked((current) => { const next = { ...current }; if (next[template.id]) delete next[template.id]; else next[template.id] = draftOf(template); return next; })} />
                <span><strong>{template.title}{template.owner_id && <em className="planner-own">Senin</em>}</strong><small>{added ? 'Ekli' : templateDetail(template)}</small></span>
              </label>
              {canEdit(template) && <button type="button" className="icon-button" onClick={() => setEditing(template)} aria-label={`${template.title}: şablonu düzenle`}><Pencil size={14} /></button>}
            </div>
            {draft && !added && <DraftEditor draft={draft} onChange={(next) => setPicked((current) => ({ ...current, [template.id]: next }))} />}
          </li>;
        })}
      </ul>
    </div>)}
    <div className="dialog-actions">
      <button type="button" className="button ghost planner-remove-left" onClick={() => setEditing('new')}><Plus size={15} /> Yeni şablon</button>
      <button type="button" className="button secondary" onClick={onClose}>Vazgeç</button>
      <button className="button" disabled={busy || !count || invalid} onClick={() => onAdd(templates.filter((template) => picked[template.id]).map((template) => ({ template, draft: picked[template.id] })))}>{busy ? 'Ekleniyor…' : count ? `Ekle (${count})` : 'Ekle'}</button>
    </div>
  </Dialog>;
}

function TemplateEditor({ template, kind, categories, isAdmin, onBack, onSaved }: { template?: Template; kind: TemplateKind; categories: Category[]; isAdmin: boolean; onBack: () => void; onSaved: () => Promise<void> }) {
  const [title, setTitle] = useState(template?.title ?? '');
  const [description, setDescription] = useState(template?.description ?? '');
  const [templateKind, setTemplateKind] = useState<TemplateKind>(template?.kind ?? kind);
  const [category, setCategory] = useState(template?.category ?? (kind === 'evrad' ? 'İbadet' : ''));
  const [anchor, setAnchor] = useState<SlotChoice>(template?.anchor_prayer ?? 'none');
  const [frequency, setFrequency] = useState<Frequency>(template?.frequency ?? 'daily');
  const [days, setDays] = useState<number[]>(template?.days_of_week ?? []);
  const [shared, setShared] = useState(template ? template.owner_id === null : false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const categoryNames = Array.from(new Set([...categories.map((item) => item.name), ...(category ? [category] : [])]));

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (frequency === 'weekly' && !days.length) { setError('En az bir gün seç.'); return; }
    setSaving(true); setError('');
    const fields = { kind: templateKind, title: title.trim(), description: description.trim(), frequency, days_of_week: frequency === 'weekly' ? days : [], anchor_prayer: anchor, category };
    try {
      await apiRequest('/api/routines', 'POST', template ? { action: 'template_update', id: template.id, shared, ...fields } : { action: 'template_create', shared, ...fields });
      await onSaved();
    } catch (err) { setError(errorText(err, 'Şablon saklanamadı.')); }
    finally { setSaving(false); }
  }
  async function remove() {
    if (!template || !await confirmDialog(`“${template.title}” şablonu silinsin mi?${template.owner_id === null ? ' Herkesin listesinden kalkar.' : ''}`)) return;
    setSaving(true); setError('');
    try { await apiRequest('/api/routines', 'POST', { action: 'template_delete', id: template.id, shared: template.owner_id === null }); await onSaved(); }
    catch (err) { setError(errorText(err, 'Şablon silinemedi.')); }
    finally { setSaving(false); }
  }

  return <form className="planner-form" onSubmit={submit}>
    <button type="button" className="button ghost planner-back" onClick={onBack}><ArrowLeft size={15} /> Şablonlar</button>
    {error && <p className="planner-form-error" role="alert">{error}</p>}
    <div className="field"><label htmlFor="tf-title">Ad</label><input id="tf-title" className="input" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={160} required /></div>
    <div className="field"><label htmlFor="tf-note">Adet veya not <small>isteğe bağlı</small></label><input id="tf-note" className="input" value={description} onChange={(event) => setDescription(event.target.value)} maxLength={500} /></div>
    <div className="field-row">
      <div className="field"><label htmlFor="tf-kind">Liste</label><select id="tf-kind" className="input" value={templateKind} onChange={(event) => setTemplateKind(event.target.value as TemplateKind)}>{TEMPLATE_KINDS.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></div>
      <div className="field"><label htmlFor="tf-category">Kategori</label><select id="tf-category" className="input" value={category} onChange={(event) => setCategory(event.target.value)}><option value="">Kategorisiz</option>{categoryNames.map((name) => <option key={name} value={name}>{name}</option>)}</select></div>
    </div>
    <div className="field-row">
      <div className="field"><label htmlFor="tf-anchor">Vakit</label><select id="tf-anchor" className="input" value={anchor} onChange={(event) => setAnchor(event.target.value as SlotChoice)}><option value="Beş vakit">Beş vakit sonrası</option>{LANES.map((lane) => <option key={lane.id} value={lane.id}>{lane.title}</option>)}</select></div>
      <div className="field"><label htmlFor="tf-frequency">Tekrar</label><select id="tf-frequency" className="input" value={frequency} onChange={(event) => setFrequency(event.target.value as Frequency)}>{(['daily', 'weekdays', 'weekly', 'monthly', 'once'] as Frequency[]).map((value) => <option key={value} value={value}>{FREQUENCY_LABELS[value]}</option>)}</select></div>
    </div>
    {frequency === 'weekly' && <div className="field"><span className="planner-field-label">Günler</span><DaysPicker days={days} onChange={setDays} /></div>}
    {isAdmin && !template && <label className="planner-shared"><input type="checkbox" checked={shared} onChange={(event) => setShared(event.target.checked)} /> Herkes için (ortak liste)</label>}
    {template && template.owner_id === null && <p className="muted planner-shared-note">Ortak şablon: değişiklik herkesin listesinde görünür.</p>}
    <div className="dialog-actions">
      {template && <button type="button" className="button ghost planner-remove" onClick={() => void remove()} disabled={saving}><Trash2 size={15} /> Sil</button>}
      <button type="button" className="button secondary" onClick={onBack}>Vazgeç</button>
      <button className="button" disabled={saving}>{saving ? 'Kaydediliyor…' : 'Kaydet'}</button>
    </div>
  </form>;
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


// ---------------------------------------------------------------------------
// Vakitler ve hatırlatıcılar: konum (il ya da cihaz konumu, yaklaşık) ve ezandan önce haber.
export type ReminderSettings = { place: string; latitude: number | string | null; longitude: number | string | null; timezone: string; prayer_minutes: Partial<Record<typeof PRAYER_SLOTS[number], number>> };

export function RemindersDialog({ settings, onClose, onSaved }: { settings: ReminderSettings | null; onClose: () => void; onSaved: (settings: ReminderSettings) => void }) {
  const { notify } = useWorkspace();
  const [place, setPlace] = useState(settings?.place ?? '');
  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(settings?.latitude != null && settings?.longitude != null ? { lat: Number(settings.latitude), lon: Number(settings.longitude) } : null);
  const [timezone, setTimezone] = useState(settings?.timezone ?? 'Europe/Istanbul');
  const [minutes, setMinutes] = useState<Record<string, string>>(() => Object.fromEntries(PRAYER_SLOTS.map((slot) => [slot, settings?.prayer_minutes?.[slot] == null ? '' : String(settings.prayer_minutes[slot])])));
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);
  const today = localDateKey(new Date());
  const times = coords ? prayerTimes(coords.lat, coords.lon, today) : null;

  function chooseCity(name: string) {
    const city = CITIES.find(([cityName]) => cityName === name);
    setPlace(name);
    setTimezone('Europe/Istanbul');
    setCoords(city ? { lat: city[1], lon: city[2] } : null);
  }
  function useDevice() {
    if (!navigator.geolocation) { notify('Bu cihaz konum vermiyor.'); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition((position) => {
      setCoords({ lat: Math.round(position.coords.latitude * 100) / 100, lon: Math.round(position.coords.longitude * 100) / 100 });
      setPlace('Bulunduğum yer');
      setTimezone(Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Istanbul');
      setLocating(false);
    }, () => { notify('Konum alınamadı; listeden il seç.'); setLocating(false); }, { maximumAge: 3_600_000, timeout: 15_000 });
  }
  async function save() {
    setSaving(true);
    try {
      const prayer_minutes = Object.fromEntries(Object.entries(minutes).filter(([, value]) => value !== '').map(([slot, value]) => [slot, Number(value)]));
      const result = await apiRequest('/api/reminders', 'PUT', { place, latitude: coords?.lat ?? null, longitude: coords?.lon ?? null, timezone, prayer_minutes });
      onSaved(result.settings);
      notify('Kaydedildi.');
      onClose();
    } catch (error) { notify(errorText(error, 'Kaydedilemedi.')); }
    finally { setSaving(false); }
  }

  const anyOn = Object.values(minutes).some((value) => value !== '');
  return <Dialog title="Vakitler ve hatırlatıcılar" onClose={onClose}>
    <div className="planner-form reminder-form">
      <div className="field-row">
        <div className="field"><label htmlFor="rm-city">İl</label><select id="rm-city" className="input" value={CITIES.some(([name]) => name === place) ? place : ''} onChange={(event) => chooseCity(event.target.value)}>
          <option value="">{place && !CITIES.some(([name]) => name === place) ? place : 'Seç'}</option>{CITIES.map(([name]) => <option key={name} value={name}>{name}</option>)}
        </select></div>
        <div className="field"><span className="planner-field-label">&nbsp;</span><button type="button" className="button secondary" disabled={locating} onClick={useDevice}><LocateFixed size={15} />{locating ? 'Bulunuyor…' : 'Konumumu kullan'}</button></div>
      </div>
      <ul className="reminder-list">{PRAYER_SLOTS.map((slot) => <li key={slot}>
        <span><strong>{slot}</strong>{times && <small> ≈ {formatTime(times[slot], timezone)}</small>}</span>
        <select className="input" value={minutes[slot]} aria-label={`${slot} hatırlatması`} onChange={(event) => setMinutes({ ...minutes, [slot]: event.target.value })}>
          <option value="">Kapalı</option><option value="0">Ezan vaktinde</option>{[5, 10, 15, 20, 30, 45].map((value) => <option key={value} value={value}>{value} dk önce</option>)}
        </select>
      </li>)}</ul>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <button type="button" className="button ghost small" onClick={() => setMinutes(Object.fromEntries(PRAYER_SLOTS.map((slot) => [slot, '15'])))}>Hepsi 15 dk önce</button>
        {anyOn && <button type="button" className="button ghost small" onClick={() => setMinutes(Object.fromEntries(PRAYER_SLOTS.map((slot) => [slot, ''])))}>Hepsini kapat</button>}
      </div>
      <small className="muted">Vakitler yaklaşıktır; kesin vakit için Diyanet takvimi esastır. Telefona gelmesi için Bildirimlerim’den telefon bildirimlerini aç.</small>
      <div className="dialog-actions">
        <button type="button" className="button secondary" onClick={onClose}>Vazgeç</button>
        <button type="button" className="button" disabled={saving || (anyOn && !coords)} onClick={() => void save()}>{saving ? 'Kaydediliyor…' : 'Kaydet'}</button>
      </div>
    </div>
  </Dialog>;
}

/** Günün ezan saatleri, sıradaki vakte kalan süre ve hatırlatıcıların durumu. */
function PrayerStrip({ settings, today, onOpen }: { settings: ReminderSettings | null; today: string; onOpen: () => void }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 30_000); return () => window.clearInterval(timer); }, []);
  if (settings?.latitude == null || settings?.longitude == null) {
    return <section className="prayer-strip is-empty" aria-label="Ezan saatleri">
      <div><h2>Ezan saatleri</h2><p>İlini seç; saatler burada dursun, istersen ezandan önce haber verelim.</p></div>
      <button type="button" className="button" onClick={onOpen}><Bell size={16} /> İlini seç</button>
    </section>;
  }
  const lat = Number(settings.latitude);
  const lon = Number(settings.longitude);
  const times = prayerTimes(lat, lon, today);
  const upcoming = PRAYER_SLOTS.find((slot) => times[slot].getTime() > now);
  const target = upcoming ? times[upcoming] : prayerTimes(lat, lon, addDays(today, 1)).Sabah;
  const left = Math.max(0, Math.ceil((target.getTime() - now) / 60_000));
  const remaining = [left >= 60 ? `${Math.floor(left / 60)} sa` : '', left % 60 || left < 60 ? `${left % 60} dk` : ''].filter(Boolean).join(' ');
  const anyOn = PRAYER_SLOTS.some((slot) => settings.prayer_minutes?.[slot] != null);
  return <section className="prayer-strip" aria-label="Ezan saatleri">
    <header>
      <div><h2>{upcoming ?? 'Sabah'} ezanına {remaining}</h2><p>{settings.place || 'Konumun'} · yaklaşık saatler</p></div>
      <button type="button" className={`button${anyOn ? ' secondary' : ''}`} onClick={onOpen}><Bell size={16} /> {anyOn ? 'Hatırlatıcılar' : 'Hatırlatıcı kur'}</button>
    </header>
    <ol>{PRAYER_SLOTS.map((slot) => {
      const minutes = settings.prayer_minutes?.[slot];
      return <li key={slot} className={slot === upcoming ? 'is-next' : ''}>
        <span>{slot}</span><strong>{formatTime(times[slot], settings.timezone)}</strong>
        <small>{minutes == null ? 'Kapalı' : <><Bell size={11} aria-hidden="true" /> {minutes === 0 ? 'Vaktinde' : `${minutes} dk önce`}</>}</small>
      </li>;
    })}</ol>
  </section>;
}
