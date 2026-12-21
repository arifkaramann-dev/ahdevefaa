'use client';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Bell, Check, CirclePlus, ClipboardList, MessageCircle, Moon, Pencil, Pin, ShieldCheck, Trash2, UserMinus, UsersRound, X } from 'lucide-react';
import { apiRequest, useWorkspace } from '@/components/providers';
import { MakamHeader } from '@/components/makam';
import { localDateKey } from '@/features/personal/utils';
import type { AssignmentCadence, AssignmentType, PrayerEntry, WorshipEntry, Wird, WirdLog } from '@/lib/types';

type Student = { student_id: string; active: boolean };
type Profile = { id: string; full_name: string; username: string; avatar_path?: string | null };
type Note = { id: string; student_id: string; title: string; body: string; category: string; reminder_date: string | null; is_completed: boolean; is_pinned: boolean; created_at: string };
type Assignment = { id: string; teacher_id: string; student_id: string; title: string; description: string; target: number; total_target: number | null; due_date: string | null; start_date: string; cadence: AssignmentCadence; unit: string; assignment_type: AssignmentType };
type SharedDream = { id: string; user_id: string; title: string; narrative: string; date: string; waking_feeling: string; dream_feeling: string };
type SharedMood = { id: string; user_id: string; mood: string; note: string; recorded_at: string };
type SharedReflection = { id: string; user_id: string; date: string; answers: Record<string, unknown>; note: string };
type MyConnection = { teacher_id: string; created_at: string; teacher: { id: string; display_name?: string; bio?: string } | null };
type AssignmentLog = { id: string; user_id: string; assignment_id: string; date: string; amount: number };
type Checkin = { id: string; student_id: string; meeting_date: string; summary: string; next_step: string };
type IncomingApplication = { id: string; student_id: string; status: string; message?: string; created_at: string };
type Payload = { teacherRequest?: { id: string; bio: string; status: 'pending' | 'approved' | 'rejected' } | null; teachers?: Array<{ id: string; display_name?: string; bio?: string }>; applications?: Array<{ id: string; teacher_id?: string; status: string; message?: string }>; myConnection?: MyConnection | null; sharedDreams?: SharedDream[]; sharedMoods?: SharedMood[]; sharedReflections?: SharedReflection[]; incomingApplications?: IncomingApplication[]; students?: Student[]; studentProfiles?: Profile[]; notes?: Note[]; assignments?: Assignment[]; assignmentLogs?: AssignmentLog[]; checkins?: Checkin[]; studentPrayers?: PrayerEntry[]; studentWorships?: WorshipEntry[]; studentWirds?: Wird[]; studentWirdLogs?: WirdLog[]; isTeacher?: boolean };
const categoryLabels: Record<string, string> = { health: 'Sağlık', family: 'Aile', joy: 'Güzel haber', concern: 'Dert / hassasiyet', follow_up: 'Takip edilecek mesele', other: 'Diğer' };
const assignmentTypeLabels: Record<AssignmentType, string> = { general: 'Genel vazife', wird: 'Vird görevi', nafile: 'Nafile namaz', lesson: 'Ders' };
function Notice({ text }: { text: string }) { return <div className="schema-alert" role="status">{text}</div>; }

export function TeacherPage() {
  const { session, loading, notify, confirm, refresh } = useWorkspace();
  const [data, setData] = useState<Payload>({});
  // Hem hoca hem derviş olan biri iki görünüm arasında geçer.
  const [side, setSide] = useState<'dervisler' | 'hocam'>('dervisler');
  const [editingAssignment, setEditingAssignment] = useState<Assignment | null>(null);
  const [message, setMessage] = useState('');
  const [teacherBio, setTeacherBio] = useState('');
  const [busy, setBusy] = useState(false);
  const [noteDialog, setNoteDialog] = useState<Note | 'new' | null>(null);
  const [selectedStudent, setSelectedStudent] = useState('');
  const [assignmentTitle, setAssignmentTitle] = useState('');
  const [assignmentDescription, setAssignmentDescription] = useState('');
  const [assignmentTarget, setAssignmentTarget] = useState('1');
  const [assignmentTotalTarget, setAssignmentTotalTarget] = useState('1');
  const [assignmentUnit, setAssignmentUnit] = useState('adet');
  const [assignmentStart, setAssignmentStart] = useState(localDateKey());
  const [assignmentCadence, setAssignmentCadence] = useState<AssignmentCadence>('daily');
  const [assignmentDue, setAssignmentDue] = useState('');
  const [assignmentType, setAssignmentType] = useState<AssignmentType>('general');
  const [assignmentDialogOpen, setAssignmentDialogOpen] = useState(false);

  async function load() {
    if (!session.user) return;
    try {
      const result = await apiRequest('/api/teacher', 'GET');
      setData(result);
      if (result.teacherRequest?.bio) setTeacherBio(result.teacherRequest.bio);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Hoca alanı yüklenemedi.');
    }
  }
  useEffect(() => { void load(); }, [session.user]);
  async function act(body: Record<string, unknown>) {
    setBusy(true); setMessage('');
    try {
      await apiRequest('/api/teacher', 'POST', body);
      notify('Tamam.');
      await load();
      if (body.action === 'decide_application' || body.action === 'end_connection') void refresh();
      return true;
    }
    catch (error) { setMessage(error instanceof Error ? error.message : 'İşlem tamamlanamadı.'); return false; }
    finally { setBusy(false); }
  }
  if (loading) return <Notice text="Bir saniye…" />;
  if (!session.user) return <section className="readable-page teacher-entry-page"><MakamHeader room="/teacher" /><div className="teacher-entry-actions"><Link className="button" href="/login">Giriş yap</Link><Link className="button secondary" href="/register">Hesap aç</Link></div></section>;

  const profiles = data.studentProfiles ?? [];
  const notes = data.notes ?? [];
  const assignments = data.assignments ?? [];
  const assignmentLogs = data.assignmentLogs ?? [];
  const checkins = data.checkins ?? [];
  const studentPrayers = data.studentPrayers ?? [];
  const studentWorships = data.studentWorships ?? [];
  const studentWirds = data.studentWirds ?? [];
  const studentWirdLogs = data.studentWirdLogs ?? [];
  const activeStudent = selectedStudent || profiles[0]?.id || '';
  const profileName = (id: string) => profiles.find((profile) => profile.id === id)?.full_name ?? 'Derviş';
  const today = localDateKey();
  const dueNotes = notes.filter((note) => !note.is_completed && note.reminder_date && note.reminder_date <= today);
  const upcomingNotes = notes.filter((note) => !note.is_completed && note.reminder_date && note.reminder_date > today);
  const teacherRequest = data.teacherRequest;
  const incomingApplications = data.incomingApplications ?? [];

  return <section className="readable-page teacher-page teacher-shell"><MakamHeader room="/teacher" title={data.isTeacher && side === 'dervisler' ? 'Dervişlerin' : 'Hocam'} />{data.isTeacher && data.myConnection && <div className="chip-row" role="tablist" aria-label="Görünüm"><button role="tab" aria-selected={side === 'dervisler'} className={`chip${side === 'dervisler' ? ' is-active' : ''}`} onClick={() => setSide('dervisler')}>Dervişlerin</button><button role="tab" aria-selected={side === 'hocam'} className={`chip${side === 'hocam' ? ' is-active' : ''}`} onClick={() => setSide('hocam')}>Hocam</button></div>}{message && <Notice text={message} />}{data.isTeacher && side === 'dervisler' && <div className="teacher-kpis"><div className="teacher-kpi"><UsersRound size={18} /><strong>{profiles.length}</strong><span>aktif derviş</span></div><div className="teacher-kpi teacher-kpi-alert"><Bell size={18} /><strong>{dueNotes.length}</strong><span>bugün takip</span></div><div className="teacher-kpi"><ClipboardList size={18} /><strong>{assignments.filter((item) => item.start_date <= today && (!item.due_date || item.due_date >= today)).length}</strong><span>bugünün vazifesi</span></div><div className="teacher-kpi"><ShieldCheck size={18} /><strong>{checkins.length}</strong><span>görüşme kaydı</span></div></div>}
    {data.isTeacher && side === 'dervisler' ? <><section className="card teacher-applications-inbox"><div className="teacher-notes-heading"><div><p className="eyebrow">BAĞLANTI KUYRUĞU</p><h2>Gelen derviş başvuruları</h2><p className="muted">Kabul etmek defterleri açmaz; onu derviş seçer.</p></div><strong>{incomingApplications.length}</strong></div>{incomingApplications.length ? incomingApplications.map((application) => <article className="teacher-incoming-application" key={application.id}><div><strong>{profileName(application.student_id)}</strong><p>{application.message || 'Bağlantı için başvuru gönderdi.'}</p><small>{new Intl.DateTimeFormat('tr-TR', { dateStyle: 'medium' }).format(new Date(application.created_at))}</small></div><div className="teacher-dialog-actions"><button className="button secondary" disabled={busy} onClick={() => void act({ action: 'decide_application', application_id: application.id, approve: false })}>Reddet</button><button className="button" disabled={busy} onClick={() => void act({ action: 'decide_application', application_id: application.id, approve: true })}>Bağlantıyı onayla</button></div></article>) : <p className="muted">Bekleyen bağlantı başvurusu yok.</p>}</section><section className="card teacher-notes-card"><div className="teacher-notes-heading"><div><h2>Dervişler ve hatırlatıcılar</h2><p className="muted">Bir dervişin sağlığı, derdi, güzel haberi veya takip edilmesi gereken meselesi unutulmasın.</p></div><button className="button" onClick={() => setNoteDialog('new')}><CirclePlus size={16} /> Yeni not</button></div>{dueNotes.length > 0 && <div className="teacher-due-banner"><Bell size={17} /><div><strong>Bugün ilgilenilmesi gereken {dueNotes.length} not var.</strong><span>Bir hâl hatır sormak da yeter.</span></div></div>}<div className="student-strip">{profiles.length ? profiles.map((profile) => <button className={`student-chip${activeStudent === profile.id ? ' selected' : ''}`} key={profile.id} onClick={() => setSelectedStudent(profile.id)} type="button"><span>{profile.full_name.slice(0, 1).toUpperCase()}</span><strong>{profile.full_name}</strong></button>) : <p className="muted">Henüz bağlı derviş yok.</p>}</div>{activeStudent && <section className="teacher-guidance-card"><p className="eyebrow">TALEBE DETAYI</p><div className="row spread"><h2 style={{ margin: 0 }}>{profileName(activeStudent)}</h2><div className="row"><Link className="button secondary small" href="/messages"><MessageCircle size={14} />Mesaj yaz</Link><button type="button" className="button secondary small danger" disabled={busy} onClick={async () => { if (await confirm({ title: 'Rehberlik bağlantısını sonlandır', message: `${profileName(activeStudent)} ile bağlantın sona erecek. Paylaşım izinleri kalkar; vazifeler ve notlar kalır.`, confirmLabel: 'Bağlantıyı sonlandır', danger: true })) { await act({ action: 'end_connection', other_user_id: activeStudent }); setSelectedStudent(''); } }}><UserMinus size={14} />Bağlantıyı bitir</button></div></div><p className="muted">Vazifeler, ibadet kayıtları ve görüşme notları tek yerde. Bu görünüm yalnızca aktif rehberlik bağlantınız üzerinden açılır.</p><div className="teacher-assignment-launcher"><div><strong>Yeni günlük vazife</strong><span>Kitap, vird, nafile namaz veya ders planı oluştur.</span></div><button type="button" className="button" onClick={() => setAssignmentDialogOpen(true)}><CirclePlus size={16} /> Vazife ver</button></div>{(assignmentDialogOpen || editingAssignment) && <AssignmentDialog key={editingAssignment?.id ?? 'new'} assignment={editingAssignment ?? undefined} studentId={activeStudent} studentName={profileName(activeStudent)} busy={busy} onClose={() => { setAssignmentDialogOpen(false); setEditingAssignment(null); }} onSave={async (body) => { const saved = await act(body); if (saved) { setAssignmentDialogOpen(false); setEditingAssignment(null); } return saved; }} />}{assignments.filter((assignment) => assignment.student_id === activeStudent).map((assignment) => { const todayAmount = assignmentLogs.filter((log) => log.assignment_id === assignment.id && log.date === today).reduce((sum, log) => sum + log.amount, 0); const totalAmount = assignmentLogs.filter((log) => log.assignment_id === assignment.id).reduce((sum, log) => sum + log.amount, 0); return <article className="teacher-assignment" key={assignment.id}><div><span className="personal-soft-badge">{assignmentTypeLabels[assignment.assignment_type] ?? 'Genel vazife'}</span><strong>{assignment.title}</strong><p>{assignment.description || 'Açıklama eklenmedi.'}</p><small>{assignment.cadence === 'daily' ? `Günlük hedef: ${assignment.target} ${assignment.unit}` : `Tek seferlik hedef: ${assignment.target} ${assignment.unit}`} · {assignment.start_date}{assignment.due_date ? ` – ${assignment.due_date}` : ' · süresiz'}</small></div><div className="teacher-assignment-side"><span>{assignment.cadence === 'once' ? `${Math.min(totalAmount, assignment.target)} / ${assignment.target} ${assignment.unit}` : `${Math.min(todayAmount, assignment.target)} / ${assignment.target} ${assignment.unit}`}{assignment.total_target && assignment.cadence === 'daily' ? ` · toplam ${Math.min(totalAmount, assignment.total_target)} / ${assignment.total_target}` : ''}</span><div className="row" style={{ gap: 2, justifyContent: 'flex-end' }}><button type="button" className="icon-button" aria-label="Vazifeyi düzenle" onClick={() => setEditingAssignment(assignment)}><Pencil size={14} /></button><button type="button" className="icon-button" aria-label="Vazifeyi sil" onClick={async () => { if (await confirm({ title: 'Vazifeyi sil', message: `“${assignment.title}” vazifesi ve dervişin bu vazifeye ait ilerleme kayıtları silinecek.`, confirmLabel: 'Sil', danger: true })) void act({ action: 'delete_assignment', id: assignment.id }); }}><Trash2 size={14} /></button></div></div></article>; })}<StudentPracticeSummary studentId={activeStudent} prayers={studentPrayers} worships={studentWorships} wirds={studentWirds} wirdLogs={studentWirdLogs} /><SharedRecords studentId={activeStudent} dreams={data.sharedDreams ?? []} moods={data.sharedMoods ?? []} reflections={data.sharedReflections ?? []} />{checkins.filter((checkin) => checkin.student_id === activeStudent).slice(0, 3).map((checkin) => <article className="teacher-checkin" key={checkin.id}><small>{checkin.meeting_date}</small><p>{checkin.summary}</p>{checkin.next_step && <strong>Sonraki adım: {checkin.next_step}</strong>}</article>)}<CheckinForm studentId={activeStudent} busy={busy} onSave={(body) => void act(body)} /></section>}{notes.length ? <div className="teacher-note-list">{notes.map((note) => <article className={`teacher-note teacher-note-${note.category}${note.is_completed ? ' completed' : ''}`} key={note.id}><div className="teacher-note-top"><span className="teacher-note-category">{categoryLabels[note.category] ?? 'Not'}</span>{note.is_pinned && <Pin size={14} />}<div className="teacher-note-actions"><button className="icon-button" onClick={() => setNoteDialog(note)} aria-label="Notu düzenle"><Pencil size={14} /></button><button className="icon-button" onClick={async () => { if (await confirm({ title: 'Notu sil', message: `“${note.title}” notu kalıcı olarak silinecek.`, confirmLabel: 'Sil', danger: true })) void act({ action: 'delete_note', id: note.id }); }} aria-label="Notu sil"><Trash2 size={14} /></button></div></div><h3>{note.title}</h3><strong className="teacher-note-student">{profileName(note.student_id)}</strong>{note.body && <p>{note.body}</p>}<div className="teacher-note-footer">{note.reminder_date ? <span><Bell size={13} /> {note.reminder_date <= today && !note.is_completed ? 'Bugün / geçmiş' : `Hatırlatma: ${note.reminder_date}`}</span> : <span>Tarihsiz takip</span>}<button className="button secondary" onClick={() => void act({ action: 'complete_note', id: note.id, completed: !note.is_completed })}><Check size={14} />{note.is_completed ? 'Yeniden aç' : 'Tamamlandı'}</button></div></article>)}</div> : <div className="teacher-notes-empty"><Bell size={23} /><strong>Dervişlerini hatırlamak için ilk notu ekle.</strong><p>Örneğin: “6 ay içinde çocuğu olacak — doğumdan önce hâlini sor.”</p><button className="button secondary" onClick={() => setNoteDialog('new')}>İlk notu ekle</button></div>}<div className="teacher-note-summary"><span>{upcomingNotes.length} yaklaşan hatırlatma</span><span>{notes.filter((note) => note.is_completed).length} tamamlanan not</span></div></section></> : <>{!data.isTeacher && <section className="teacher-entry-card"><div><div className="eyebrow">REHBERLİĞE DAVET</div><h2>Hoca olarak eşlik etmek ister misin?</h2><p>Başvurun kısa bir incelemeden geçer.</p></div>{teacherRequest?.status === 'pending' ? <div className="teacher-request-state"><strong>Başvurun inceleniyor.</strong><span>Yönetici onayından sonra bu alan rehberlik çalışma alanına dönüşecek.</span></div> : teacherRequest?.status === 'rejected' ? <div className="teacher-request-state rejected"><strong>Başvurun yeniden değerlendirilebilir.</strong><span>Tanıtımını güncelleyip tekrar gönderebilirsin.</span></div> : <form className="teacher-apply-form" onSubmit={(event) => { event.preventDefault(); void act({ action: 'apply_as_teacher', bio: teacherBio }); }}><label className="field"><span>Kendini ve rehberlik yaklaşımını anlat</span><textarea value={teacherBio} onChange={(event) => setTeacherBio(event.target.value)} maxLength={2000} rows={5} placeholder="Hangi alanlarda eşlik edebilirsin? Mahremiyete ve karşılıklı onaya nasıl önem verirsin?" required /></label><button className="button" disabled={busy}>{busy ? 'Gönderiliyor…' : 'Hoca olmak için başvur'}</button></form>}</section>}{data.myConnection ? <section className="card teacher-student-entry"><p className="eyebrow">REHBERLİK BAĞLANTIN</p><h2>Hocan: {data.myConnection.teacher?.display_name || 'Hocan'}</h2>{data.myConnection.teacher?.bio && <p>{data.myConnection.teacher.bio}</p>}<p className="muted">{new Intl.DateTimeFormat('tr-TR', { dateStyle: 'long' }).format(new Date(data.myConnection.created_at))} tarihinden beri bağlısınız. Hocan yalnızca senin izin verdiğin bölümleri görebilir; izinleri Yolculuğum sayfasındaki defterlerinden yönetebilirsin.</p><div className="row"><Link className="button" href="/messages"><MessageCircle size={15} />Hocama yaz</Link><Link className="button secondary" href="/journey">Vazifelerim</Link><Link className="button secondary" href="/letters">Mektup yaz</Link><button type="button" className="button secondary danger" disabled={busy} onClick={async () => { if (await confirm({ title: 'Bağlantıyı sonlandır', message: 'Bağlantı ve paylaşım izinleri biter; kayıtların sende kalır.', confirmLabel: 'Bağlantıyı sonlandır', danger: true })) void act({ action: 'end_connection', other_user_id: data.myConnection!.teacher_id }); }}><UserMinus size={15} />Bağlantıyı sonlandır</button></div></section> : <section className="card teacher-student-entry"><div><h2>Derviş olarak hoca bul</h2><p className="muted">Onaylı bir hocaya bağlantı başvurusu gönderebilir, paylaşım izinlerini kendi elinde tutabilirsin.</p></div><div className="teacher-directory">{(data.teachers ?? []).length === 0 ? <p className="muted">Henüz listelenecek onaylı hoca yok.</p> : data.teachers?.map((teacher) => <div className="roadmap-row" key={teacher.id}><div><h3>{teacher.display_name || 'Hoca'}</h3><p>{teacher.bio || 'Hoca tanıtımı henüz eklenmedi.'}</p><button className="button secondary" disabled={busy} onClick={() => void act({ action: 'apply', teacher_id: teacher.id, message })}>Bağlantı başvurusu</button></div></div>)}</div><label className="field teacher-application-message"><span>Bağlantı notu (isteğe bağlı)</span><textarea value={message} onChange={(event) => setMessage(event.target.value)} maxLength={1000} rows={3} placeholder="Hocaya kendini tanıtmak istersen…" /></label><div className="teacher-applications"><h3>Başvurularım</h3>{(data.applications ?? []).map((application) => <p key={application.id}><span className={`tag${application.status === 'pending' ? ' gold' : application.status === 'rejected' ? ' alert' : ''}`}>{application.status === 'pending' ? 'İnceleniyor' : application.status === 'approved' ? 'Onaylandı' : 'Reddedildi'}</span> {(data.teachers ?? []).find((teacher) => teacher.id === application.teacher_id)?.display_name ?? 'Hoca'}{application.message ? ` · ${application.message}` : ''}</p>)}{!data.applications?.length && <p className="muted">Henüz başvurun yok.</p>}</div></section>}</>}
    {noteDialog && <NoteDialog mode={noteDialog === 'new' ? 'new' : 'edit'} note={noteDialog === 'new' ? undefined : noteDialog} students={profiles} onClose={() => setNoteDialog(null)} onSaved={async (body) => { setNoteDialog(null); await act(body); }} />}
  </section>;
}
function AssignmentDialog({ assignment, studentId, studentName, busy, onClose, onSave }: { assignment?: Assignment; studentId: string; studentName: string; busy: boolean; onClose: () => void; onSave: (body: Record<string, unknown>) => Promise<boolean> }) {
  const editing = Boolean(assignment);
  const [type, setType] = useState<AssignmentType>(assignment?.assignment_type ?? 'general');
  const [title, setTitle] = useState(assignment?.title ?? '');
  const [description, setDescription] = useState(assignment?.description ?? '');
  const [total, setTotal] = useState(String(assignment?.total_target ?? assignment?.target ?? 1));
  const [unit, setUnit] = useState(assignment?.unit ?? 'adet');
  const [start, setStart] = useState(assignment?.start_date ?? localDateKey());
  const [due, setDue] = useState(assignment?.due_date ?? '');
  const [cadence, setCadence] = useState<AssignmentCadence>(assignment?.cadence ?? 'daily');
  const [error, setError] = useState('');
  async function submit(event: FormEvent) {
    event.preventDefault(); setError('');
    const totalValue = Number(total);
    if (!Number.isInteger(totalValue) || totalValue < 1) { setError('Toplam hedef en az 1 olmalı.'); return; }
    if (due && due < start) { setError('Bitiş tarihi başlangıçtan önce olamaz.'); return; }
    const startDate = new Date(`${start}T12:00:00`);
    const endDate = due ? new Date(`${due}T12:00:00`) : startDate;
    const days = Math.max(1, Math.round((endDate.getTime() - startDate.getTime()) / 86400000) + 1);
    const dailyTarget = cadence === 'daily' ? Math.max(1, Math.ceil(totalValue / days)) : totalValue;
    const fields = { title: title.trim(), description: description.trim(), target: dailyTarget, total_target: totalValue, start_date: start, due_date: due || null, cadence, unit: unit.trim() || 'adet', assignment_type: type };
    try { await onSave(editing ? { action: 'update_assignment', id: assignment!.id, ...fields } : { action: 'create_assignment', student_id: studentId, ...fields }); } catch (err) { setError(err instanceof Error ? err.message : 'Vazife kaydedilemedi.'); }
  }
  return <div className="teacher-dialog-backdrop"><div className="teacher-dialog teacher-assignment-dialog" role="dialog" aria-modal="true"><div className="teacher-dialog-heading"><div><p className="eyebrow">{editing ? 'VAZİFEYİ DÜZENLE' : 'YENİ REHBERLİK VAZİFESİ'}</p><h2>{studentName} için vazife</h2><p className="muted">Toplam hedefi ve tarih aralığını gir; günlük hedef otomatik hesaplansın.</p></div><button type="button" className="icon-button" onClick={onClose} aria-label="Kapat"><X size={18} /></button></div><form onSubmit={submit} className="teacher-note-form teacher-assignment-dialog-form">{error && <p className="form-error">{error}</p>}<label className="field"><span>Vazife türü</span><select value={type} onChange={(event) => setType(event.target.value as AssignmentType)}>{Object.entries(assignmentTypeLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label><label className="field"><span>Başlık</span><input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Örn. 200 sayfalık kitap" maxLength={200} required autoFocus /></label><div className="teacher-form-row"><label className="field"><span>Toplam hedef</span><input type="number" min="1" max="1000000" value={total} onChange={(event) => setTotal(event.target.value)} required /></label><label className="field"><span>Ölçü birimi</span><input value={unit} onChange={(event) => setUnit(event.target.value)} placeholder="sayfa, kez, rekât" maxLength={40} required /></label></div><div className="teacher-form-row"><label className="field"><span>Başlangıç</span><input type="date" value={start} onChange={(event) => setStart(event.target.value)} required /></label><label className="field"><span>Bitiş <small>(boş = süresiz)</small></span><input type="date" min={start} value={due} onChange={(event) => setDue(event.target.value)} /></label></div><label className="field"><span>Plan şekli</span><select value={cadence} onChange={(event) => setCadence(event.target.value as AssignmentCadence)}><option value="daily">Her gün günlük listeye düşsün</option><option value="once">Tek seferlik görev</option></select></label><label className="field"><span>Açıklama / ders metni <small>(isteğe bağlı)</small></span><textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={5000} rows={4} placeholder="Dervişin ne yapacağını açıkça yaz…" /></label><div className="teacher-dialog-actions"><button type="button" className="button ghost" onClick={onClose}>Vazgeç</button><button className="button" disabled={busy}>{busy ? 'Kaydediliyor…' : editing ? 'Değişiklikleri kaydet' : 'Vazifeyi kaydet'}</button></div></form></div></div>;
}

const MOOD_TONE: Record<string, string> = { Huzurlu: '', Mutlu: '', 'Şükür hâlinde': '', Heyecanlı: 'gold', Üzgün: 'alert', Sıkıntılı: 'alert', Öfkeli: 'alert', Huzursuz: 'alert', Yorgun: 'gold', İsteksiz: 'gold', Diğer: '' };
function SharedRecords({ studentId, dreams, moods, reflections }: { studentId: string; dreams: SharedDream[]; moods: SharedMood[]; reflections: SharedReflection[] }) {
  const [tab, setTab] = useState<'moods' | 'dreams' | 'reflections'>('moods');
  const ownDreams = dreams.filter((item) => item.user_id === studentId);
  const ownMoods = moods.filter((item) => item.user_id === studentId);
  const ownReflections = reflections.filter((item) => item.user_id === studentId);
  if (!ownDreams.length && !ownMoods.length && !ownReflections.length) {
    return <section className="teacher-practice-summary"><p className="eyebrow">PAYLAŞILAN DEFTERLER</p><p className="muted">Henüz bir defterini paylaşmadı.</p></section>;
  }
  const date = (value: string) => new Intl.DateTimeFormat('tr-TR', { dateStyle: 'medium' }).format(new Date(value.length === 10 ? `${value}T12:00:00` : value));
  return <section className="teacher-practice-summary">
    <div className="teacher-practice-heading"><div><p className="eyebrow">PAYLAŞILAN DEFTERLER</p><h3>Dervişin seninle paylaştıkları</h3></div><Moon size={18} /></div>
    <div className="chip-row" role="tablist">
      <button type="button" role="tab" className="chip" aria-selected={tab === 'moods'} onClick={() => setTab('moods')}>Hâller ({ownMoods.length})</button>
      <button type="button" role="tab" className="chip" aria-selected={tab === 'dreams'} onClick={() => setTab('dreams')}>Rüyalar ({ownDreams.length})</button>
      <button type="button" role="tab" className="chip" aria-selected={tab === 'reflections'} onClick={() => setTab('reflections')}>Muhasebe ({ownReflections.length})</button>
    </div>
    <div className="stack">
      {tab === 'moods' && ownMoods.slice(0, 20).map((mood) => <div key={mood.id} className="comment-item"><header><span className={`tag ${MOOD_TONE[mood.mood] ?? ''}`}>{mood.mood}</span><time>{date(mood.recorded_at)}</time></header>{mood.note && <div style={{ marginTop: 4 }}>{mood.note}</div>}</div>)}
      {tab === 'dreams' && ownDreams.slice(0, 20).map((dream) => <details key={dream.id} className="comment-item"><summary><strong>{dream.title}</strong> <small className="muted">· {date(dream.date)}</small></summary><p style={{ whiteSpace: 'pre-wrap', marginTop: 6 }}>{dream.narrative}</p>{(dream.dream_feeling || dream.waking_feeling) && <small className="muted">Rüyadaki his: {dream.dream_feeling || '—'} · Uyanınca: {dream.waking_feeling || '—'}</small>}</details>)}
      {tab === 'reflections' && ownReflections.slice(0, 20).map((reflection) => <details key={reflection.id} className="comment-item"><summary><strong>{date(reflection.date)}</strong> muhasebesi</summary><ul style={{ margin: '6px 0', paddingLeft: 18 }}>{Object.entries(reflection.answers ?? {}).map(([question, answer]) => <li key={question}><strong>{question.startsWith('own:') ? 'Kendi sorusu' : question}</strong>: {typeof answer === 'boolean' ? (answer ? 'Evet' : 'Hayır') : String(answer)}</li>)}</ul>{reflection.note && <p style={{ whiteSpace: 'pre-wrap' }}>{reflection.note}</p>}</details>)}
      {((tab === 'moods' && !ownMoods.length) || (tab === 'dreams' && !ownDreams.length) || (tab === 'reflections' && !ownReflections.length)) && <p className="muted">Bu bölüm paylaşılmamış veya kayıt yok.</p>}
    </div>
  </section>;
}

function NoteDialog({ mode, note, students, onClose, onSaved }: { mode: 'new' | 'edit'; note?: Note; students: Profile[]; onClose: () => void; onSaved: (body: Record<string, unknown>) => Promise<void> }) { const [studentId, setStudentId] = useState(note?.student_id ?? students[0]?.id ?? ''); const [title, setTitle] = useState(note?.title ?? ''); const [body, setBody] = useState(note?.body ?? ''); const [category, setCategory] = useState(note?.category ?? 'follow_up'); const [reminderDate, setReminderDate] = useState(note?.reminder_date ?? ''); const [pinned, setPinned] = useState(note?.is_pinned ?? false); const [saving, setSaving] = useState(false); const [error, setError] = useState('');
  async function submit(event: FormEvent) { event.preventDefault(); setSaving(true); setError(''); try { await onSaved(mode === 'new' ? { action: 'create_note', student_id: studentId, title, body, category, reminder_date: reminderDate || null, is_pinned: pinned } : { action: 'update_note', id: note?.id, student_id: studentId, title, body, category, reminder_date: reminderDate || null, is_pinned: pinned }); } catch (err) { setError(err instanceof Error ? err.message : 'Not kaydedilemedi.'); } finally { setSaving(false); } }
  return <div className="teacher-dialog-backdrop"><div className="teacher-dialog" role="dialog" aria-modal="true"><div className="teacher-dialog-heading"><div><div className="eyebrow">EMANETİ HATIRLAMAK</div><h2>{mode === 'new' ? 'Yeni derviş notu' : 'Notu düzenle'}</h2></div><button className="icon-button" onClick={onClose} aria-label="Kapat"><X size={18} /></button></div><form onSubmit={submit} className="teacher-note-form">{error && <p className="form-error">{error}</p>}<label className="field"><span>Derviş</span><select value={studentId} onChange={(event) => setStudentId(event.target.value)} required><option value="">Derviş seç</option>{students.map((student) => <option key={student.id} value={student.id}>{student.full_name}</option>)}</select></label><label className="field"><span>Kısa başlık</span><input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Örn. Yakında doğum bekliyor" maxLength={200} required /></label><label className="field"><span>Not</span><textarea value={body} onChange={(event) => setBody(event.target.value)} placeholder="Hâlini, takip edilecek meseleyi veya hatırlamak istediğin ayrıntıyı yaz…" maxLength={5000} rows={5} /></label><div className="teacher-form-row"><label className="field"><span>Kategori</span><select value={category} onChange={(event) => setCategory(event.target.value)}>{Object.entries(categoryLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label><label className="field"><span>Hatırlatma tarihi</span><input type="date" value={reminderDate} onChange={(event) => setReminderDate(event.target.value)} /></label></div><label className="teacher-pin-choice"><input type="checkbox" checked={pinned} onChange={(event) => setPinned(event.target.checked)} /> Önemli not olarak üstte tut</label><div className="teacher-dialog-actions"><button type="button" className="button ghost" onClick={onClose}>Vazgeç</button><button className="button" disabled={saving || !studentId}>{saving ? 'Kaydediliyor…' : 'Notu kaydet'}</button></div></form></div></div>; }

function StudentPracticeSummary({ studentId, prayers, worships, wirds, wirdLogs }: { studentId: string; prayers: PrayerEntry[]; worships: WorshipEntry[]; wirds: Wird[]; wirdLogs: WirdLog[] }) {
  const today = localDateKey();
  const recentStart = new Date(`${today}T12:00:00`); recentStart.setDate(recentStart.getDate() - 6);
  const recentStartKey = recentStart.toISOString().slice(0, 10);
  const ownPrayers = prayers.filter((item) => item.user_id === studentId);
  const ownWorships = worships.filter((item) => item.user_id === studentId);
  const ownWirds = wirds.filter((item) => item.user_id === studentId);
  const ownLogs = wirdLogs.filter((item) => item.user_id === studentId);
  const todayPrayers = ownPrayers.filter((item) => item.date === today);
  const prayerNames = ['Sabah', 'Öğle', 'İkindi', 'Akşam', 'Yatsı'];
  const completedToday = prayerNames.filter((name) => todayPrayers.some((item) => item.prayer === name && item.completed)).length;
  const recentPrayerRecords = ownPrayers.filter((item) => item.date >= recentStartKey && item.date <= today && item.completed).length;
  const recentWorships = ownWorships.filter((item) => item.date >= recentStartKey && item.date <= today);
  return <section className="teacher-practice-summary"><div className="teacher-practice-heading"><div><p className="eyebrow">İBADET TAKİBİ · SON 7 GÜN</p><h3>Namaz, zikir ve vird kayıtları</h3></div><span className="personal-soft-badge">{completedToday}/5 bugün</span></div><div className="teacher-prayer-today">{prayerNames.map((name) => { const entry = todayPrayers.find((item) => item.prayer === name); return <span key={name} className={entry?.completed ? 'is-complete' : ''}><strong>{entry?.completed ? '✓' : '·'}</strong>{name}</span>; })}</div><div className="teacher-practice-metrics"><span><strong>{recentPrayerRecords}</strong><small> / 35 namaz kaydı</small></span><span><strong>{recentWorships.length}</strong><small> ibadet kaydı</small></span><span><strong>{ownLogs.reduce((sum, item) => sum + (item.date >= recentStartKey && item.date <= today ? item.amount : 0), 0)}</strong><small> vird miktarı</small></span></div>{ownWirds.length ? <div className="teacher-wird-followup"><strong>Virdler</strong>{ownWirds.slice(0, 4).map((wird) => <span key={wird.id}>{wird.name} · {ownLogs.filter((log) => log.wird_id === wird.id && log.date >= recentStartKey && log.date <= today).reduce((sum, log) => sum + log.amount, 0)} / {wird.target}</span>)}</div> : <p className="muted">Bu derviş için kişisel vird kaydı bulunmuyor.</p>}<p className="teacher-practice-note">Kayıt yokluğu bir hüküm değildir.</p></section>;
}

type AdminReport = { id: string; reporter_name: string; target_type: string; target_id: string; target_excerpt: string; reason: string; status: string; created_at: string };
type AdminUser = { id: string; full_name: string; username: string; email: string; role: 'member' | 'dervish' | 'teacher' | 'admin'; suspended: boolean; created_at: string; gender?: 'kadin' | 'erkek' | null };
type AdminRequest = { id: string; user_id: string; name: string; username: string; bio: string; status: string; created_at: string };
const ROLE_LABELS: Record<AdminUser['role'], string> = { member: 'Üye', dervish: 'Derviş', teacher: 'Hoca', admin: 'Yönetici' };
const STAT_LABELS: Record<string, string> = { users: 'Üye', teachers: 'Onaylı hoca', posts: 'Paylaşım', reports: 'Şikâyet', lessons: 'Sohbet', library_items: 'Kaynak' };

export function AdminPage() {
  const { session, notify, confirm } = useWorkspace();
  const [stats, setStats] = useState<Record<string, number>>({});
  const [requests, setRequests] = useState<AdminRequest[]>([]);
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<'reports' | 'requests' | 'users' | 'notifications' | 'dev' | 'feedback'>('reports');
  useEffect(() => { if (new URLSearchParams(window.location.search).get('tab') === 'feedback') setTab('feedback'); }, []);
  const [busy, setBusy] = useState(false);
  async function load(search = query) {
    try {
      const result = await apiRequest(`/api/admin?q=${encodeURIComponent(search)}`, 'GET');
      setStats(result.statistics ?? {});
      setRequests(result.teacher_requests ?? []);
      setReports(result.reports ?? []);
      setUsers(result.users ?? []);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Yönetim verileri yüklenemedi.');
    }
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (session.role === 'admin') void load(''); }, [session.role]);
  async function act(body: Record<string, unknown>, success: string) {
    setBusy(true);
    try { await apiRequest('/api/admin', 'POST', body); notify(success); await load(); }
    catch (error) { notify(error instanceof Error ? error.message : 'İşlem tamamlanamadı.'); }
    finally { setBusy(false); }
  }
  if (session.role !== 'admin') return <section className="readable-page"><h1>Yönetim</h1><p>Bu alan yalnızca yetkili yöneticilere açıktır.</p></section>;
  const pendingRequests = requests.filter((request) => request.status === 'pending');
  const openReports = reports.filter((report) => report.status === 'open' || report.status === 'reviewing');
  const targetLabel = (type: string) => (type === 'post' ? 'Paylaşım' : type === 'comment' ? 'Yorum' : type === 'user' ? 'Üye' : type);
  return <section className="readable-page" style={{ maxWidth: 1080 }}>
    <div className="eyebrow">EMANETİ KORUMAK</div>
    <h1>Yönetim alanı.</h1>
    <p>Defterler ve özel mesajlar burada görünmez. Her işlem kayda geçer.</p>
    <div className="stat-grid" style={{ margin: '18px 0' }}>{Object.entries(STAT_LABELS).map(([key, label]) => <div className="stat" key={key}><strong>{stats[key] ?? 0}</strong><span>{label}</span></div>)}</div>
    <div className="chip-row" role="tablist">
      <button type="button" role="tab" className="chip" aria-selected={tab === 'feedback'} onClick={() => setTab('feedback')}>Bize yazılanlar</button>
      <button type="button" role="tab" className="chip" aria-selected={tab === 'reports'} onClick={() => setTab('reports')}>Şikâyetler ({openReports.length})</button>
      <button type="button" role="tab" className="chip" aria-selected={tab === 'requests'} onClick={() => setTab('requests')}>Hoca başvuruları ({pendingRequests.length})</button>
      <button type="button" role="tab" className="chip" aria-selected={tab === 'users'} onClick={() => setTab('users')}>Üyeler</button>
      <button type="button" role="tab" className="chip" aria-selected={tab === 'notifications'} onClick={() => setTab('notifications')}>Duyuru ve özel günler</button>
      <button type="button" role="tab" className="chip" aria-selected={tab === 'dev'} onClick={() => setTab('dev')}>Geliştirme</button>
    </div>
    {tab === 'dev' && <><DeploymentsPanel /><DevRequestsPanel /></>}
    {tab === 'notifications' && <AnnouncementsPanel />}
    {tab === 'feedback' && <FeedbackInbox />}

    {tab === 'reports' && <section className="stack">
      {openReports.map((report) => <article className="card" key={report.id}>
        <div className="row spread"><span className="row"><span className="tag alert">{targetLabel(report.target_type)}</span>{report.status === 'reviewing' && <span className="tag gold">İnceleniyor</span>}</span><small className="muted">{report.reporter_name} · {new Intl.DateTimeFormat('tr-TR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(report.created_at))}</small></div>
        <p style={{ margin: '10px 0 4px' }}><strong>Sebep:</strong> {report.reason}</p>
        <blockquote className="comment-item" style={{ margin: '8px 0' }}>{report.target_excerpt || 'İçerik bulunamadı (silinmiş olabilir).'}</blockquote>
        <div className="row">
          {report.status === 'open' && <button className="button secondary small" disabled={busy} onClick={() => void act({ action: 'resolveReport', report_id: report.id, status: 'reviewing' }, 'İncelemeye alındı.')}>İncelemeye al</button>}
          <button className="button secondary small" disabled={busy} onClick={() => void act({ action: 'resolveReport', report_id: report.id, status: 'dismissed' }, 'Şikâyet reddedildi.')}>Sorun yok, kapat</button>
          <button className="button small danger" disabled={busy} onClick={async () => { if (await confirm({ title: report.target_type === 'user' ? 'Üyeyi askıya al' : 'İçeriği kaldır', message: report.target_type === 'user' ? 'Bu üye askıya alınacak ve şikâyet çözüldü olarak kapanacak.' : 'İçerik yayından kaldırılacak ve şikâyet çözüldü olarak kapanacak.', confirmLabel: 'Onayla', danger: true })) void act({ action: 'resolveReport', report_id: report.id, status: 'resolved', remove_target: true }, report.target_type === 'user' ? 'Üye askıya alındı.' : 'İçerik kaldırıldı.'); }}>{report.target_type === 'user' ? 'Üyeyi askıya al' : 'İçeriği kaldır'}</button>
        </div>
      </article>)}
      {!openReports.length && <div className="empty-state">Bekleyen şikâyet yok.</div>}
    </section>}

    {tab === 'requests' && <section className="stack">
      {pendingRequests.map((request) => <article className="teacher-incoming-application card" key={request.id}><div><strong>{request.name}</strong>{request.username && <small className="muted"> @{request.username}</small>}<p>{request.bio}</p><small>{new Intl.DateTimeFormat('tr-TR', { dateStyle: 'medium' }).format(new Date(request.created_at))}</small></div><div className="teacher-dialog-actions"><button className="button secondary" disabled={busy} onClick={() => void act({ action: 'approveTeacher', request_id: request.id, approve: false }, 'Hoca başvurusu reddedildi.')}>Reddet</button><button className="button" disabled={busy} onClick={() => void act({ action: 'approveTeacher', request_id: request.id, approve: true }, 'Hoca başvurusu onaylandı.')}>Hoca olarak onayla</button></div></article>)}
      {!pendingRequests.length && <div className="empty-state">Bekleyen hoca başvurusu yok.</div>}
    </section>}

    {tab === 'users' && <section className="card">
      <form className="row" style={{ marginBottom: 12 }} onSubmit={(event) => { event.preventDefault(); void load(query); }}><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Ad veya kullanıcı adı ara…" style={{ flex: 1 }} aria-label="Üye ara" /><button className="button secondary">Ara</button></form>
      <div className="table-scroll"><table className="data-table"><thead><tr><th>Üye</th><th>E-posta</th><th>Rol</th><th>Taraf</th><th>Durum</th><th /></tr></thead><tbody>
        {users.map((user) => <tr key={user.id}>
          <td><strong>{user.full_name}</strong><br /><small className="muted">@{user.username}</small></td>
          <td><small>{user.email}</small></td>
          <td><select value={user.role} disabled={busy || user.id === session.user?.id} aria-label="Rol" onChange={async (event) => { const role = event.target.value as AdminUser['role']; if (await confirm({ title: 'Rolü değiştir', message: `${user.full_name} adlı üyenin rolü “${ROLE_LABELS[role]}” olacak.`, confirmLabel: 'Değiştir' })) void act({ action: 'setRole', user_id: user.id, role }, 'Rol güncellendi.'); }} style={{ minHeight: 34, padding: '4px 8px' }}>{Object.entries(ROLE_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></td>
          <td><select value={user.gender ?? ''} disabled={busy} aria-label="Haremlik-selamlık" onChange={async (event) => { const gender = event.target.value; if (!gender) return; try { await apiRequest('/api/profile/gender', 'POST', { gender, user_id: user.id }); setUsers((list) => list.map((u) => u.id === user.id ? { ...u, gender: gender as 'kadin' | 'erkek' } : u)); } catch (error) { notify(error instanceof Error ? error.message : 'Değiştirilemedi.'); } }}><option value="">Seçilmedi</option><option value="kadin">Hanım</option><option value="erkek">Bey</option></select></td>
          <td>{user.suspended ? <span className="tag alert">Askıda</span> : <span className="tag">Aktif</span>}</td>
          <td>{user.id !== session.user?.id && <button className="button secondary small" disabled={busy} onClick={async () => { if (await confirm({ title: user.suspended ? 'Askıyı kaldır' : 'Üyeyi askıya al', message: user.suspended ? `${user.full_name} yeniden paylaşım yapabilecek.` : `${user.full_name} askıya alınacak; paylaşım ve yorum yapamayacak.`, confirmLabel: 'Onayla', danger: !user.suspended })) void act({ action: 'setSuspension', user_id: user.id, suspended: !user.suspended }, user.suspended ? 'Askı kaldırıldı.' : 'Üye askıya alındı.'); }}>{user.suspended ? 'Askıyı kaldır' : 'Askıya al'}</button>}</td>
        </tr>)}
      </tbody></table></div>
      {!users.length && <p className="muted">Sonuç yok.</p>}
    </section>}
  </section>;
}

function CheckinForm({ studentId, busy, onSave }: { studentId: string; busy: boolean; onSave: (body: Record<string, unknown>) => void }) {
  const [date, setDate] = useState(localDateKey()); const [summary, setSummary] = useState(''); const [nextStep, setNextStep] = useState('');
  return <form className="teacher-checkin-form" onSubmit={(event) => { event.preventDefault(); onSave({ action: 'create_checkin', student_id: studentId, meeting_date: date, summary, next_step: nextStep }); setSummary(''); setNextStep(''); }}><div className="teacher-form-row"><label className="field"><span>Görüşme tarihi</span><input type="date" value={date} onChange={(event) => setDate(event.target.value)} required /></label><label className="field"><span>Bir sonraki adım</span><input value={nextStep} onChange={(event) => setNextStep(event.target.value)} maxLength={2000} placeholder="Hâl hatır sormak…" /></label></div><label className="field"><span>Görüşme notu</span><textarea value={summary} onChange={(event) => setSummary(event.target.value)} maxLength={5000} rows={3} placeholder="Konuşulanlar ve dikkat edilecek nokta…" required /></label><button className="button secondary" disabled={busy}>Görüşme notunu kaydet</button></form>;
}

type DevRequest = { number: number; title: string; body: string; status: 'queued' | 'working' | 'awaiting_approval' | 'published' | 'failed' | 'closed'; created_at: string; updated_at: string; url: string; pull: { number: number; url: string } | null; comments: Array<{ body: string; created_at: string; fromAdmin: boolean }> };
const DEV_STATUS: Record<DevRequest['status'], { label: string; tone: string }> = {
  queued: { label: 'Sırada', tone: '' },
  working: { label: 'Claude çalışıyor', tone: 'gold' },
  awaiting_approval: { label: 'Onay bekliyor', tone: 'gold' },
  published: { label: 'Yayında', tone: '' },
  failed: { label: 'Tamamlanamadı', tone: 'alert' },
  closed: { label: 'Kapatıldı', tone: '' },
};

type SpecialDay = { id: string; day: string; slot: 'morning' | 'evening'; title: string; message: string; enabled: boolean; sent_at: string | null };
type SpecialDayDraft = { id: string | null; day: string; slot: 'morning' | 'evening'; title: string; message: string; enabled: boolean };

function AnnouncementsPanel() {
  const { notify, confirm } = useWorkspace();
  const [days, setDays] = useState<SpecialDay[]>([]);
  const [ready, setReady] = useState(true);
  const [pushEnabled, setPushEnabled] = useState(true);
  const [busy, setBusy] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [draft, setDraft] = useState<SpecialDayDraft | null>(null);
  async function load() {
    try {
      const result = await apiRequest('/api/admin', 'GET') as { special_days?: SpecialDay[]; special_days_ready?: boolean; push_enabled?: boolean };
      setDays(result.special_days ?? []);
      setReady(result.special_days_ready !== false);
      setPushEnabled(result.push_enabled !== false);
    } catch (error) { notify(error instanceof Error ? error.message : 'Özel günler yüklenemedi.'); }
  }
  useEffect(() => { void load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  async function act(payload: Record<string, unknown>, success: (result: unknown) => string) {
    setBusy(true);
    try {
      const response = await apiRequest('/api/admin', 'POST', payload) as { result?: unknown };
      notify(success(response.result));
      await load();
      return true;
    } catch (error) { notify(error instanceof Error ? error.message : 'İşlem tamamlanamadı.'); return false; }
    finally { setBusy(false); }
  }
  async function sendBroadcast(event: FormEvent) {
    event.preventDefault();
    if (!(await confirm({ title: 'Duyuruyu gönder', message: `“${title.trim()}” duyurusu tüm üyelere bildirim olarak gidecek. Gönderilen duyuru geri alınamaz.`, confirmLabel: 'Herkese gönder' }))) return;
    if (await act({ action: 'broadcast', title, body }, (count) => `Duyuru ${Number(count) || 0} üyeye gönderildi.`)) { setTitle(''); setBody(''); }
  }
  const dateLabel = (day: string) => new Intl.DateTimeFormat('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${day}T12:00:00Z`));
  return <section className="stack">
    {!pushEnabled && <div className="card"><p className="muted" style={{ margin: 0 }}>Telefon bildirimleri kapalı; duyurular yalnız zil simgesinde görünür.</p></div>}
    <form className="card stack" onSubmit={(event) => void sendBroadcast(event)}>
      <div><h2 style={{ marginTop: 0 }}>Herkese duyuru</h2><p className="muted">Duyuruları kapatmamış herkese gider.</p></div>
      <label className="field"><span>Başlık</span><input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} required placeholder="Örneğin: Cuma akşamı sohbetimiz" /></label>
      <label className="field"><span>Metin</span><textarea value={body} onChange={(event) => setBody(event.target.value)} maxLength={500} rows={3} placeholder="Kısa ve sakin bir duyuru metni" /></label>
      <div><button className="button" disabled={busy || !title.trim()}>Duyuruyu gönder</button></div>
    </form>
    <section className="card stack">
      <div className="row spread">
        <div><h2 style={{ marginTop: 0 }}>Mübarek gün ve gece tebrikleri</h2><p className="muted">Listelenen günlerde tüm üyelere tebrik bildirimi gider: kandil ve gece tebrikleri saat 16.00’dan, bayram ve gündüz tebrikleri 07.00’dan sonra (Türkiye saati).</p></div>
        <div className="row">
          <button type="button" className="button secondary small" disabled={busy || !ready} onClick={() => void act({ action: 'suggestSpecialDays' }, (count) => Number(count) ? `${Number(count)} gün eklendi. Tarihleri Diyanet takvimiyle karşılaştır.` : 'Eklenecek yeni gün bulunamadı.')}>Önümüzdeki yılın günlerini ekle</button>
          <button type="button" className="button small" disabled={busy || !ready} onClick={() => setDraft({ id: null, day: new Date().toISOString().slice(0, 10), slot: 'evening', title: '', message: '', enabled: true })}><CirclePlus size={14} /> Yeni gün</button>
        </div>
      </div>
      {!ready && <p className="muted">Bu bölüm için veritabanı güncellemesi henüz uygulanmamış.</p>}
      {ready && <p className="muted" style={{ fontSize: 13 }}>Önerilen tarihler Ümmü’l-Kurâ hicrî takviminden hesaplanır; Diyanet takvimi bazen bir gün farklıdır. Göndermeden önce tarihlere bir bak.</p>}
      {days.map((day) => <article className="roadmap-row" key={day.id} style={{ opacity: day.enabled ? 1 : 0.6 }}>
        <div style={{ flex: 1 }}>
          <div className="row"><strong>{day.title}</strong><span className="tag">{day.slot === 'evening' ? 'Akşam · gece' : 'Sabah · gündüz'}</span>{day.sent_at ? <span className="tag gold">Gönderildi</span> : !day.enabled ? <span className="tag">Kapalı</span> : null}</div>
          <small className="muted">{dateLabel(day.day)}</small>
          <p style={{ margin: '6px 0 0' }}>{day.message}</p>
        </div>
        <div className="row" style={{ gap: 2 }}>
          <button type="button" className="icon-button" aria-label="Düzenle" disabled={busy} onClick={() => setDraft({ id: day.id, day: day.day, slot: day.slot, title: day.title, message: day.message, enabled: day.enabled })}><Pencil size={14} /></button>
          <button type="button" className="icon-button" aria-label="Sil" disabled={busy} onClick={async () => { if (await confirm({ title: 'Özel günü sil', message: `“${day.title}” listeden kaldırılacak.`, confirmLabel: 'Sil', danger: true })) void act({ action: 'deleteSpecialDay', id: day.id }, () => 'Silindi.'); }}><Trash2 size={14} /></button>
        </div>
      </article>)}
      {ready && !days.length && <div className="empty-state">Henüz özel gün yok. “Önümüzdeki yılın günlerini ekle” ile hepsini bir seferde ekleyebilirsin.</div>}
    </section>
    {draft && <div className="dialog-backdrop" role="presentation" onClick={() => !busy && setDraft(null)}>
      <form className="dialog stack" role="dialog" aria-modal="true" aria-label="Özel gün" onClick={(event) => event.stopPropagation()} onSubmit={async (event) => { event.preventDefault(); if (await act({ action: 'saveSpecialDay', ...draft }, () => 'Kaydedildi.')) setDraft(null); }}>
        <div className="row spread"><h2 style={{ margin: 0 }}>{draft.id ? 'Özel günü düzenle' : 'Yeni özel gün'}</h2><button type="button" className="icon-button" aria-label="Kapat" onClick={() => setDraft(null)}><X size={16} /></button></div>
        <label className="field"><span>Ad</span><input value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} maxLength={120} required placeholder="Örneğin: Berat Kandili 1448" /></label>
        <label className="field"><span>Tarih</span><input type="date" value={draft.day} onChange={(event) => setDraft({ ...draft, day: event.target.value })} required /></label>
        <label className="field"><span>Gönderim zamanı</span><select value={draft.slot} onChange={(event) => setDraft({ ...draft, slot: event.target.value as 'morning' | 'evening' })}><option value="evening">Akşam (kandil, gece) · 16.00’dan sonra</option><option value="morning">Sabah (bayram, gündüz) · 07.00’dan sonra</option></select></label>
        <label className="field"><span>Tebrik metni</span><textarea value={draft.message} onChange={(event) => setDraft({ ...draft, message: event.target.value })} maxLength={500} rows={4} required /></label>
        <label className="check-label"><input type="checkbox" checked={draft.enabled} onChange={(event) => setDraft({ ...draft, enabled: event.target.checked })} /><span>Bu tebrik gönderilsin</span></label>
        <div className="row"><button className="button" disabled={busy}>Kaydet</button><button type="button" className="button secondary" onClick={() => setDraft(null)}>Vazgeç</button></div>
      </form>
    </div>}
  </section>;
}

type DeployCommit = { sha: string; url: string; title: string; author: string; date: string | null; state: 'live' | 'pending' | 'past' | 'unknown' };

function DeploymentsPanel() {
  const { notify, confirm } = useWorkspace();
  const [commits, setCommits] = useState<DeployCommit[]>([]);
  const [live, setLive] = useState<string | null>(null);
  const [hookConfigured, setHookConfigured] = useState(true);
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [deployedAt, setDeployedAt] = useState<number | null>(null);
  async function load() {
    try {
      const result = await apiRequest('/api/deploys', 'GET') as { commits?: DeployCommit[]; live?: string | null; hookConfigured?: boolean };
      setCommits(result.commits ?? []);
      setLive(result.live ?? null);
      setHookConfigured(result.hookConfigured !== false);
    } catch (error) { notify(error instanceof Error ? error.message : 'Geliştirme geçmişi yüklenemedi.'); }
  }
  useEffect(() => {
    void load();
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void load(); }, 60_000);
    return () => window.clearInterval(timer);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const pending = commits.filter((commit) => commit.state === 'pending');
  const liveCommit = commits.find((commit) => commit.state === 'live');
  async function deploy() {
    if (!(await confirm({ title: 'Render’da yayınla', message: pending.length ? `Son ${pending.length} değişiklik yayına alınacak; birkaç dakika sürer.` : 'Son sürüm zaten yayında görünüyor. Yine de yeniden yayınlansın mı?', confirmLabel: 'Yayınla' }))) return;
    setBusy(true);
    try { await apiRequest('/api/deploys', 'POST', { action: 'deploy' }); setDeployedAt(Date.now()); notify('Yayın başlatıldı. Birkaç dakika içinde yeni sürüm açılır.'); }
    catch (error) { notify(error instanceof Error ? error.message : 'Yayın başlatılamadı.'); }
    finally { setBusy(false); }
  }
  const when = (date: string | null) => date ? new Intl.DateTimeFormat('tr-TR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(date)) : '';
  const shown = expanded ? commits : commits.slice(0, 8);
  return <section className="card stack" style={{ marginBottom: 16 }}>
    <div className="row spread">
      <div>
        <h2 style={{ marginTop: 0 }}>Yayın ve geliştirme geçmişi</h2>
        <p className="muted" style={{ margin: 0 }}>{liveCommit ? <>Yayındaki sürüm: <strong>{liveCommit.title}</strong> · {when(liveCommit.date)}</> : live ? `Yayındaki sürüm: ${live.slice(0, 7)}` : 'Yayındaki sürüm bilgisi alınamadı.'}{pending.length ? ` · ${pending.length} değişiklik yayın bekliyor` : liveCommit ? ' · Güncel' : ''}</p>
      </div>
      <button type="button" className="button" disabled={busy || !hookConfigured} onClick={() => void deploy()}>{busy ? 'Başlatılıyor…' : 'Render’da yayınla'}</button>
    </div>
    {!hookConfigured && <p className="muted" style={{ margin: 0 }}>Yayın düğmesinin çalışması için Render’daki “Deploy Hook” adresi sunucuya RENDER_DEPLOY_HOOK_URL olarak eklenmeli.</p>}
    {deployedAt && <p className="muted" style={{ margin: 0 }}>Yayın {new Intl.DateTimeFormat('tr-TR', { timeStyle: 'short' }).format(deployedAt)} itibarıyla başlatıldı; tamamlanınca bu liste kendiliğinden güncellenir.</p>}
    <div className="deploy-list">
      {shown.map((commit) => <a key={commit.sha} className={`deploy-row deploy-${commit.state}`} href={commit.url} target="_blank" rel="noreferrer">
        <span className="deploy-dot" aria-hidden="true" />
        <span className="deploy-text"><strong>{commit.title}</strong><small>{commit.author} · {when(commit.date)} · {commit.sha.slice(0, 7)}</small></span>
        {commit.state === 'live' && <span className="tag gold">Yayında</span>}
        {commit.state === 'pending' && <span className="tag">Yayın bekliyor</span>}
      </a>)}
    </div>
    {commits.length > 8 && <button type="button" className="button secondary small" onClick={() => setExpanded(!expanded)}>{expanded ? 'Daha az göster' : `Tümünü göster (${commits.length})`}</button>}
  </section>;
}

function DevRequestsPanel() {
  const { notify, confirm } = useWorkspace();
  const [configured, setConfigured] = useState(true);
  const [requests, setRequests] = useState<DevRequest[]>([]);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [followUps, setFollowUps] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  async function load() {
    try { const result = await apiRequest('/api/dev-requests', 'GET'); setConfigured(result.configured); setRequests(result.requests ?? []); }
    catch (error) { notify(error instanceof Error ? error.message : 'İstekler yüklenemedi.'); }
  }
  useEffect(() => {
    void load();
    // Requests take minutes; refresh while the tab is open.
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void load(); }, 30_000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  async function act(payload: Record<string, unknown>, success: string) {
    setBusy(true);
    try { await apiRequest('/api/dev-requests', 'POST', payload); notify(success); await load(); return true; }
    catch (error) { notify(error instanceof Error ? error.message : 'İşlem tamamlanamadı.'); return false; }
    finally { setBusy(false); }
  }
  if (!configured) return <section className="card"><h2>Geliştirme istekleri</h2><p className="muted">Bu bölümün çalışması için sunucuda GitHub bağlantısı (AHDE_GITHUB_TOKEN) tanımlanmalı. Kurulum adımları README dosyasında.</p></section>;
  return <section className="stack">
    <form className="card" onSubmit={async (event) => { event.preventDefault(); if (await act({ action: 'create', title, body }, 'İstek Claude\'a iletildi. Birkaç dakika içinde durumu burada.')) { setTitle(''); setBody(''); } }}>
      <h2 style={{ fontSize: 26 }}>Claude'a geliştirme isteği gönder</h2>
      <p className="muted">Bir hatayı ya da istediğin değişikliği anlat. Veritabanına dokunmayan değişiklikler testlerden geçerse otomatik yayınlanır; veritabanı değişiklikleri onayını bekler. İstekler GitHub deposunda issue olarak saklanır{' '}<strong>— kişisel bilgi ya da şifre yazma.</strong></p>
      <div className="field"><label htmlFor="dev-title">Kısa başlık</label><input id="dev-title" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} required placeholder="Ör. Mektuplar sayfasında tarih yanlış görünüyor" /></div>
      <div className="field"><label htmlFor="dev-body">Ne olmalı?</label><textarea id="dev-body" value={body} onChange={(event) => setBody(event.target.value)} maxLength={6000} rows={6} required placeholder="Hangi sayfada, ne oluyor, ne olsun istiyorsun?" /></div>
      <button className="button" disabled={busy}>{busy ? 'Gönderiliyor…' : 'İsteği gönder'}</button>
    </form>
    {requests.map((item) => <article className="card" key={item.number}>
      <div className="row spread">
        <button type="button" className="text-link" style={{ fontSize: 17, fontWeight: 600, textAlign: 'left' }} onClick={() => setOpen(open === item.number ? null : item.number)}>#{item.number} · {item.title}</button>
        <span className={`tag ${DEV_STATUS[item.status].tone}`}>{DEV_STATUS[item.status].label}</span>
      </div>
      <small className="muted">{new Intl.DateTimeFormat('tr-TR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(item.created_at))}</small>
      {item.status === 'awaiting_approval' && <div className="schema-alert" style={{ marginTop: 10 }}>
        Bu değişiklik veritabanını da etkiliyor. Onayladığınızda migration canlı veritabanına uygulanır ve yeni sürüm yayınlanır.
        <div className="row" style={{ marginTop: 8 }}>
          <button className="button small" disabled={busy} onClick={async () => { if (await confirm({ title: 'Onayla ve yayınla', message: `#${item.number} numaralı değişiklik veritabanıyla birlikte canlıya alınacak. Emin misin?`, confirmLabel: 'Onayla ve yayınla' })) void act({ action: 'approve', number: item.number }, 'Onaylandı; yayına alınıyor.'); }}>Onayla ve yayınla</button>
          {item.pull && <a className="text-link" href={item.pull.url} target="_blank" rel="noreferrer">Değişikliği GitHub'da incele</a>}
        </div>
      </div>}
      {open === item.number && <div style={{ marginTop: 12 }}>
        <p style={{ whiteSpace: 'pre-wrap' }}>{item.body}</p>
        <div className="stack" style={{ gap: 8 }}>
          {item.comments.map((comment, index) => <div key={index} className="comment-item"><header><strong>{comment.fromAdmin ? 'Siz' : 'Claude / sistem'}</strong><time>{new Intl.DateTimeFormat('tr-TR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(comment.created_at))}</time></header><div style={{ whiteSpace: 'pre-wrap', marginTop: 4 }}>{comment.fromAdmin ? comment.body.replace(/^@claude\s*/, '') : comment.body}</div></div>)}
        </div>
        {item.status !== 'closed' && <form className="comment-form" onSubmit={async (event) => { event.preventDefault(); const text = followUps[item.number]?.trim(); if (text && await act({ action: 'comment', number: item.number, body: text }, 'Mesajın Claude\'a iletildi.')) setFollowUps({ ...followUps, [item.number]: '' }); }}>
          <input value={followUps[item.number] ?? ''} onChange={(event) => setFollowUps({ ...followUps, [item.number]: event.target.value })} placeholder="Claude'a ek açıklama veya düzeltme yaz…" maxLength={4000} aria-label="Ek mesaj" />
          <button className="button secondary small" disabled={busy}>Gönder</button>
        </form>}
        <div className="row" style={{ marginTop: 10 }}>
          <a className="text-link" href={item.url} target="_blank" rel="noreferrer">GitHub'da aç</a>
          {item.status !== 'published' && item.status !== 'closed' && <button className="text-link" onClick={async () => { if (await confirm({ title: 'İsteği iptal et', message: 'Bu istek kapatılacak ve bekleyen değişiklik yayınlanmayacak.', confirmLabel: 'İptal et', danger: true })) void act({ action: 'cancel', number: item.number }, 'İstek iptal edildi.'); }}>İsteği iptal et</button>}
        </div>
      </div>}
    </article>)}
    {!requests.length && <div className="empty-state">Henüz bir geliştirme isteği gönderilmedi.</div>}
  </section>;
}

type FeedbackItem = { id: string; kind: 'oneri' | 'sikayet' | 'hata' | 'gelistirme'; message: string; page: string; contact: string; status: 'new' | 'read' | 'done'; created_at: string; name: string | null; username: string };
const FEEDBACK_KIND: Record<FeedbackItem['kind'], { label: string; tone: string }> = {
  oneri: { label: 'Öneri', tone: '' }, sikayet: { label: 'Şikâyet', tone: 'alert' }, hata: { label: 'Hata', tone: 'alert' }, gelistirme: { label: 'Geliştirme isteği', tone: 'gold' },
};

// "Bize yaz" ile gelen mesajlar. Yeni olanlar üstte; okundu / tamamlandı olarak işaretlenir.
function FeedbackInbox() {
  const { notify } = useWorkspace();
  const [items, setItems] = useState<FeedbackItem[]>([]);
  const [filter, setFilter] = useState<'open' | 'done'>('open');
  const [loaded, setLoaded] = useState(false);
  const load = useCallback(async () => {
    try { setItems((await apiRequest('/api/feedback', 'GET')).items ?? []); }
    catch (error) { notify(error instanceof Error ? error.message : 'Mesajlar yüklenemedi.'); }
    finally { setLoaded(true); }
  }, [notify]);
  useEffect(() => { void load(); }, [load]);
  async function mark(item: FeedbackItem, status: FeedbackItem['status']) {
    setItems((current) => current.map((entry) => entry.id === item.id ? { ...entry, status } : entry));
    try { await apiRequest('/api/feedback', 'PATCH', { id: item.id, status }); }
    catch (error) { notify(error instanceof Error ? error.message : 'Güncellenemedi.'); await load(); }
  }
  const shown = items.filter((item) => filter === 'done' ? item.status === 'done' : item.status !== 'done');
  const fresh = items.filter((item) => item.status === 'new').length;
  return <section className="stack" style={{ marginTop: 14 }}>
    <div className="chip-row" role="tablist">
      <button type="button" role="tab" className="chip" aria-selected={filter === 'open'} onClick={() => setFilter('open')}>Bekleyen{fresh ? ` (${fresh} yeni)` : ''}</button>
      <button type="button" role="tab" className="chip" aria-selected={filter === 'done'} onClick={() => setFilter('done')}>Tamamlanan</button>
    </div>
    {shown.map((item) => <article className={`card feedback-item${item.status === 'new' ? ' is-new' : ''}`} key={item.id}>
      <div className="row spread">
        <span className="row" style={{ gap: 8 }}><span className={`tag ${FEEDBACK_KIND[item.kind].tone}`}>{FEEDBACK_KIND[item.kind].label}</span>{item.status === 'new' && <span className="tag">Yeni</span>}</span>
        <small className="muted">{item.name ? `${item.name}${item.username ? ` (@${item.username})` : ''}` : 'İsimsiz'} · {new Date(item.created_at).toLocaleString('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}</small>
      </div>
      <p style={{ whiteSpace: 'pre-wrap', margin: '10px 0 6px' }}>{item.message}</p>
      <small className="muted">{[item.page && `Sayfa: ${item.page}`, item.contact && `İletişim: ${item.contact}`].filter(Boolean).join(' · ')}</small>
      <div className="row" style={{ marginTop: 10 }}>
        {item.status === 'new' && <button className="button secondary small" onClick={() => void mark(item, 'read')}>Okundu</button>}
        {item.status !== 'done' ? <button className="button small" onClick={() => void mark(item, 'done')}>Tamamlandı</button> : <button className="button secondary small" onClick={() => void mark(item, 'read')}>Geri aç</button>}
      </div>
    </article>)}
    {loaded && !shown.length && <div className="empty-state">{filter === 'done' ? 'Henüz tamamlanan yok.' : 'Bekleyen mesaj yok.'}</div>}
  </section>;
}
