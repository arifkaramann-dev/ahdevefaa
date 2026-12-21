import { after, NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { verifiedUser } from '@/lib/server/auth';
import { apiError, json, readJsonMutation } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';
import { dispatchPush } from '@/lib/server/push';

export const dynamic = 'force-dynamic';

const uuid = z.string().uuid();
const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const todayKey = () => new Date().toISOString().slice(0, 10);
const category = z.enum(['health', 'family', 'joy', 'concern', 'follow_up', 'other']);
const assignmentType = z.enum(['general', 'wird', 'nafile', 'lesson']);
const assignmentCadence = z.enum(['daily', 'once']);
const prayerSlot = z.enum(['none', 'Sabah', 'Öğle', 'İkindi', 'Akşam', 'Yatsı']);
const scheduledTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable();

// Field definitions without defaults; create schemas add defaults explicitly so
// partial updates never overwrite stored values with defaults.
const noteFields = {
  student_id: uuid,
  title: z.string().trim().min(1).max(200),
  body: z.string().trim().max(5000),
  category,
  reminder_date: dateKey.nullable(),
  is_pinned: z.boolean(),
};
const assignmentFields = {
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(5000),
  target: z.number().int().min(1).max(1_000_000),
  total_target: z.number().int().min(1).max(1_000_000).nullable(),
  start_date: dateKey,
  due_date: dateKey.nullable(),
  cadence: assignmentCadence,
  unit: z.string().trim().min(1).max(40),
  assignment_type: assignmentType,
  prayer_slot: prayerSlot,
  scheduled_time: scheduledTime,
};

const actionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('apply'), teacher_id: uuid, message: z.string().trim().max(1000).default('') }).strict(),
  z.object({ action: z.literal('apply_as_teacher'), bio: z.string().trim().min(1).max(2000) }).strict(),
  z.object({ action: z.literal('decide_application'), application_id: uuid, approve: z.boolean() }).strict(),
  z.object({ action: z.literal('end_connection'), other_user_id: uuid }).strict(),
  z.object({
    action: z.literal('create_note'),
    ...noteFields,
    body: noteFields.body.default(''),
    category: category.default('follow_up'),
    reminder_date: noteFields.reminder_date.default(null),
    is_pinned: noteFields.is_pinned.default(false),
  }).strict(),
  z.object({ action: z.literal('update_note'), id: uuid, ...z.object(noteFields).partial().shape }).strict(),
  z.object({ action: z.literal('complete_note'), id: uuid, completed: z.boolean() }).strict(),
  z.object({ action: z.literal('delete_note'), id: uuid }).strict(),
  z.object({
    action: z.literal('create_assignment'),
    student_id: uuid,
    ...assignmentFields,
    description: assignmentFields.description.default(''),
    target: assignmentFields.target.default(1),
    total_target: assignmentFields.total_target.default(null),
    start_date: dateKey.default(todayKey),
    due_date: assignmentFields.due_date.default(null),
    cadence: assignmentCadence.default('daily'),
    unit: assignmentFields.unit.default('adet'),
    assignment_type: assignmentType.default('general'),
    prayer_slot: prayerSlot.default('none'),
    scheduled_time: scheduledTime.default(null),
  }).strict(),
  z.object({ action: z.literal('update_assignment'), id: uuid, ...z.object(assignmentFields).partial().shape }).strict(),
  z.object({ action: z.literal('delete_assignment'), id: uuid }).strict(),
  z.object({ action: z.literal('move_assignment'), assignment_id: uuid, prayer_slot: prayerSlot, scheduled_time: scheduledTime.default(null) }).strict(),
  z.object({ action: z.literal('log_assignment'), assignment_id: uuid, date: dateKey, amount: z.number().int().min(0).max(1_000_000) }).strict(),
  z.object({ action: z.literal('create_checkin'), student_id: uuid, meeting_date: dateKey, summary: z.string().trim().max(5000).default(''), next_step: z.string().trim().max(2000).default('') }).strict(),
]);

function schemaMessage(error: { code?: string; message?: string } | null | undefined, fallback: string) {
  if (!error) return fallback;
  if (error.code === '42501') return 'Bunun için yetkin yok.';
  if (error.code === 'PGRST205' || error.code === '42P01') return 'Hoca bölümü birazdan hazır.';
  if (error.code === 'PGRST204' || error.code === '42703') return 'Birazdan tekrar dene.';
  if (error.code === '23514') return 'Girilen tarih veya hedef değerleri geçersiz.';
  return fallback;
}

const definedOnly = (value: Record<string, unknown>) => Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined));

export async function GET() {
  const client = await createSupabaseServerClient();
  if (!client) return apiError('Supabase bağlantısı yapılandırılmamış.', 503);
  const user = await verifiedUser(client);
  if (!user) return apiError('Önce giriş yap.', 401);
  const [teachers, applications, incomingApplications, students, teacherProfile, teacherRequest, myConnection] = await Promise.all([
    client.from('teachers').select('id,display_name,bio').eq('approved', true),
    client.from('teacher_applications').select('id,teacher_id,status,message,created_at').eq('student_id', user.id).order('created_at', { ascending: false }),
    client.from('teacher_applications').select('id,student_id,teacher_id,status,message,created_at,decided_at').eq('teacher_id', user.id).eq('status', 'pending').order('created_at', { ascending: false }),
    client.from('teacher_students').select('student_id,active,created_at').eq('teacher_id', user.id).eq('active', true),
    client.from('teachers').select('id,approved').eq('id', user.id).maybeSingle(),
    client.from('teacher_requests').select('id,bio,status').eq('user_id', user.id).maybeSingle(),
    client.from('teacher_students').select('teacher_id,created_at').eq('student_id', user.id).eq('active', true).maybeSingle(),
  ]);
  const coreError = teachers.error || applications.error || incomingApplications.error || students.error || teacherProfile.error || teacherRequest.error || myConnection.error;
  if (coreError) {
    return apiError(schemaMessage(coreError, 'Hoca başvuruları ve bağlantılar yüklenemedi.'), coreError.code === '42501' ? 403 : 503);
  }
  const isTeacher = Boolean(teacherProfile.data?.approved);
  const studentIds = (students.data ?? []).map((student) => student.student_id);
  const incomingStudentIds = (incomingApplications.data ?? []).map((application) => application.student_id);
  const profileIds = [...new Set([...studentIds, ...incomingStudentIds])];
  const profiles = profileIds.length ? await client.rpc('public_profiles', { _ids: profileIds }) : { data: [], error: null };

  const [notes, assignments, checkins, progress, shared] = await Promise.all([
    isTeacher ? client.from('teacher_student_notes').select('id,teacher_id,student_id,title,body,category,reminder_date,is_completed,is_pinned,created_at,updated_at,completed_at').eq('teacher_id', user.id).order('is_completed', { ascending: true }).order('reminder_date', { ascending: true, nullsFirst: false }) : Promise.resolve({ data: [], error: null }),
    client.from('assignments').select('id,teacher_id,student_id,title,description,target,total_target,start_date,due_date,cadence,unit,assignment_type,prayer_slot,scheduled_time,created_at,updated_at').or(`student_id.eq.${user.id},teacher_id.eq.${user.id}`).order('created_at', { ascending: false }),
    isTeacher && studentIds.length ? client.from('teacher_checkins').select('id,teacher_id,student_id,meeting_date,summary,next_step,created_at,updated_at').eq('teacher_id', user.id).order('meeting_date', { ascending: false }).limit(100) : Promise.resolve({ data: [], error: null }),
    // RLS returns only rows the dervish explicitly shared with this teacher.
    studentIds.length ? Promise.all([
      client.from('prayer_entries').select('id,user_id,date,prayer,completed').in('user_id', studentIds).order('date', { ascending: false }).limit(1000),
      client.from('worship_entries').select('id,user_id,date,name,category,amount,note').in('user_id', studentIds).order('date', { ascending: false }).limit(1000),
      client.from('wirds').select('id,user_id,name,target,start_date,end_date,description,frequency').in('user_id', studentIds).order('start_date', { ascending: false }).limit(500),
      client.from('wird_logs').select('id,user_id,wird_id,date,amount').in('user_id', studentIds).order('date', { ascending: false }).limit(1000),
    ]) : Promise.resolve(null),
    studentIds.length ? Promise.all([
      client.from('dreams').select('id,user_id,title,narrative,date,waking_feeling,dream_feeling,personal_notes').in('user_id', studentIds).order('date', { ascending: false }).limit(200),
      client.from('mood_entries').select('id,user_id,mood,note,recorded_at').in('user_id', studentIds).order('recorded_at', { ascending: false }).limit(300),
      client.from('self_reflections').select('id,user_id,date,answers,note').in('user_id', studentIds).order('date', { ascending: false }).limit(200),
    ]) : Promise.resolve(null),
  ]);
  const assignmentIds = (assignments.data ?? []).map((assignment) => assignment.id);
  const assignmentLogs = assignmentIds.length ? await client.from('assignment_logs').select('id,user_id,assignment_id,date,amount,created_at,updated_at').in('assignment_id', assignmentIds).order('date', { ascending: false }) : { data: [], error: null };
  const pick = <T,>(result: { data: T[] | null; error: unknown } | undefined) => (result && !result.error ? result.data ?? [] : []);
  const [studentPrayers, studentWorships, studentWirds, studentWirdLogs] = progress ?? [];
  const [sharedDreams, sharedMoods, sharedReflections] = shared ?? [];
  // Haremlik-selamlık: yalnızca aynı taraftaki hocalar listelenir.
  const teacherIds = (teachers.data ?? []).map((teacher) => teacher.id);
  const sameSideResult = teacherIds.length ? await client.rpc('same_side_ids', { _ids: teacherIds }) : { data: [] };
  const sameSide = new Set(((sameSideResult.data ?? []) as Array<string | { same_side_ids: string }>).map((row) => (typeof row === 'string' ? row : row.same_side_ids)));
  const myTeacher = myConnection.data ? (teachers.data ?? []).find((teacher) => teacher.id === myConnection.data?.teacher_id) ?? null : null;

  // Notes, assignments and check-ins enrich the panel but are optional. Their
  // absence must not hide the directory, applications or active connections.
  return json({
    teacherRequest: teacherRequest.data ?? null,
    teachers: (teachers.data ?? []).filter((teacher) => teacher.id !== user.id && sameSide.has(teacher.id)),
    applications: applications.data ?? [],
    incomingApplications: incomingApplications.data ?? [],
    students: students.data ?? [],
    studentProfiles: profiles.data ?? [],
    myConnection: myConnection.data ? { teacher_id: myConnection.data.teacher_id, created_at: myConnection.data.created_at, teacher: myTeacher } : null,
    notes: notes.data ?? [],
    assignments: assignments.data ?? [],
    assignmentLogs: assignmentLogs.data ?? [],
    checkins: checkins.data ?? [],
    studentPrayers: pick(studentPrayers),
    studentWorships: pick(studentWorships),
    studentWirds: pick(studentWirds),
    studentWirdLogs: pick(studentWirdLogs),
    sharedDreams: pick(sharedDreams),
    sharedMoods: pick(sharedMoods),
    sharedReflections: pick(sharedReflections),
    isTeacher,
  });
}

export async function POST(request: NextRequest) {
  after(() => dispatchPush());
  const limited = rateLimit(request, 'teacher', 30, 60_000);
  if (limited) return limited;
  const body = await readJsonMutation(request, 20_000);
  if (!body.ok) return body.response;
  const parsed = actionSchema.safeParse(body.body);
  if (!parsed.success) return apiError('Hoca işlemi veya alanları geçersiz.', 400);
  const client = await createSupabaseServerClient();
  if (!client) return apiError('Supabase bağlantısı yapılandırılmamış.', 503);
  const user = await verifiedUser(client);
  if (!user) return apiError('Önce giriş yap.', 401);
  const input = parsed.data;

  switch (input.action) {
    case 'apply_as_teacher': {
      const result = await client.rpc('apply_as_teacher', { _bio: input.bio });
      if (result.error) {
        const message = result.error.message?.includes('already teacher') ? 'Zaten onaylı bir hocasın.' : schemaMessage(result.error, 'Hoca başvurusu gönderilemedi.');
        return apiError(message, result.error.code === 'PGRST202' ? 503 : 400);
      }
      return json({ teacherRequest: result.data }, 201);
    }
    case 'apply': {
      const result = await client.rpc('apply_teacher', { _teacher_id: input.teacher_id, _message: input.message });
      if (result.error) {
        const text = result.error.message ?? '';
        const message = text.includes('pending application') ? 'Bu hocaya bekleyen bir başvurun var.'
          : text.includes('active teacher connection') ? 'Zaten bir hocaya bağlısın.'
            : schemaMessage(result.error, 'Başvuru gönderilemedi.');
        return apiError(message, 400);
      }
      return json({ application: result.data }, 201);
    }
    case 'decide_application': {
      const result = await client.rpc('decide_teacher_application', { _application_id: input.application_id, _approve: input.approve });
      if (result.error) return apiError(result.error.message?.includes('already decided') ? 'Bu başvuru daha önce sonuçlandırılmış.' : 'Başvuru kararı kaydedilemedi.', 400);
      return json({ application: result.data });
    }
    case 'end_connection': {
      const result = await client.rpc('end_teacher_connection', { _other: input.other_user_id });
      if (result.error) return apiError(result.error.message?.includes('not found') ? 'Aktif bir bağlantı bulunamadı.' : 'Bağlantı sonlandırılamadı.', 400);
      return json({ ended: true });
    }
    case 'create_note': {
      const { action: _action, ...data } = input;
      const result = await client.from('teacher_student_notes').insert({ ...data, teacher_id: user.id }).select().single();
      if (result.error) return apiError(schemaMessage(result.error, 'Derviş notu kaydedilemedi.'), 400);
      return json({ note: result.data }, 201);
    }
    case 'update_note': {
      const { action: _action, id, ...data } = input;
      const changes = definedOnly(data);
      const result = await client.from('teacher_student_notes').update({ ...changes, updated_at: new Date().toISOString() }).eq('id', id).eq('teacher_id', user.id).select().maybeSingle();
      if (result.error) return apiError(schemaMessage(result.error, 'Derviş notu güncellenemedi.'), 400);
      if (!result.data) return apiError('Not bulunamadı.', 404);
      return json({ note: result.data });
    }
    case 'complete_note': {
      const result = await client.from('teacher_student_notes').update({ is_completed: input.completed, completed_at: input.completed ? new Date().toISOString() : null, updated_at: new Date().toISOString() }).eq('id', input.id).eq('teacher_id', user.id).select().maybeSingle();
      if (result.error) return apiError('Not durumu güncellenemedi.', 503);
      if (!result.data) return apiError('Not bulunamadı.', 404);
      return json({ note: result.data });
    }
    case 'delete_note': {
      const result = await client.from('teacher_student_notes').delete().eq('id', input.id).eq('teacher_id', user.id).select('id').maybeSingle();
      if (result.error) return apiError('Not silinemedi.', 503);
      if (!result.data) return apiError('Not bulunamadı.', 404);
      return json({ ok: true });
    }
    case 'create_assignment': {
      const { action: _action, ...data } = input;
      if (data.due_date && data.due_date < data.start_date) return apiError('Bitiş tarihi başlangıçtan önce olamaz.', 400);
      const teacher = await client.from('teachers').select('id').eq('id', user.id).eq('approved', true).maybeSingle();
      if (teacher.error || !teacher.data) return apiError('Onaylı hoca yetkisi gerekiyor.', 403);
      const connection = await client.from('teacher_students').select('id').eq('teacher_id', user.id).eq('student_id', data.student_id).eq('active', true).maybeSingle();
      if (connection.error || !connection.data) return apiError('Bu dervişle bağlantın yok.', 403);
      // The student notification is created by a database trigger.
      const result = await client.from('assignments').insert({ ...data, teacher_id: user.id }).select().single();
      if (result.error) return apiError(schemaMessage(result.error, 'Vazife oluşturulamadı.'), result.error.code === '42501' ? 403 : 400);
      return json({ assignment: result.data }, 201);
    }
    case 'update_assignment': {
      const { action: _action, id, ...data } = input;
      const changes = definedOnly(data);
      if (!Object.keys(changes).length) return apiError('Güncellenecek alan yok.', 400);
      const result = await client.from('assignments').update({ ...changes, updated_at: new Date().toISOString() }).eq('id', id).eq('teacher_id', user.id).select().maybeSingle();
      if (result.error) return apiError(schemaMessage(result.error, 'Vazife güncellenemedi.'), 400);
      if (!result.data) return apiError('Vazife bulunamadı.', 404);
      return json({ assignment: result.data });
    }
    case 'delete_assignment': {
      const result = await client.from('assignments').delete().eq('id', input.id).eq('teacher_id', user.id).select('id').maybeSingle();
      if (result.error) return apiError(schemaMessage(result.error, 'Vazife silinemedi.'), 400);
      if (!result.data) return apiError('Vazife bulunamadı.', 404);
      return json({ ok: true });
    }
    case 'move_assignment': {
      const result = await client.rpc('move_assignment_schedule', { _assignment_id: input.assignment_id, _prayer_slot: input.prayer_slot, _scheduled_time: input.scheduled_time });
      if (result.error) return apiError(schemaMessage(result.error, 'Vazifenin vakti değiştirilemedi.'), result.error.code === '42501' ? 403 : 400);
      return json({ assignment: result.data });
    }
    case 'log_assignment': {
      const result = await client.rpc('log_assignment_progress', { _assignment_id: input.assignment_id, _date: input.date, _amount: input.amount });
      if (result.error) {
        const message = result.error.message?.includes('assignment_not_found') ? 'Bu vazifenin ilerlemesini yalnızca vazifenin bağlı olduğu derviş kaydedebilir.' : schemaMessage(result.error, 'Vazife ilerlemesi saklanamadı.');
        return apiError(message, 400);
      }
      return json({ log: result.data });
    }
    case 'create_checkin': {
      const { action: _action, ...data } = input;
      const result = await client.from('teacher_checkins').insert({ ...data, teacher_id: user.id }).select().single();
      if (result.error) return apiError(schemaMessage(result.error, 'Görüşme notu kaydedilemedi.'), 400);
      return json({ checkin: result.data }, 201);
    }
  }
}
