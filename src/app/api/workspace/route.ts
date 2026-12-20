import { NextRequest } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { verifiedUser } from '@/lib/server/auth';
import { apiError, json } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';
import type { WorkspaceData } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(request: NextRequest) {
  const limited = rateLimit(request, 'workspace', 60, 60_000);
  if (limited) return limited;
  const client = await createSupabaseServerClient();
  if (!client) return apiError('Supabase bağlantısı yapılandırılmamış.', 503);
  const user = await verifiedUser(client);
  if (!user) return apiError('Oturum açmanız gerekiyor.', 401);

  // Personal history is loaded for roughly three years; older entries stay in
  // the database and remain available through the JSON export.
  const cutoff = new Date(Date.now() - 1100 * 86_400_000).toISOString().slice(0, 10);
  const results = await Promise.all([
    client.from('mood_entries').select('id,user_id,mood,note,recorded_at').eq('user_id', user.id).gte('recorded_at', cutoff).order('recorded_at', { ascending: false }).limit(5000),
    client.from('prayer_entries').select('id,user_id,date,prayer,completed').eq('user_id', user.id).gte('date', cutoff).order('date', { ascending: false }).limit(6000),
    client.from('worship_entries').select('id,user_id,date,name,category,amount,note').eq('user_id', user.id).gte('date', cutoff).order('date', { ascending: false }).limit(5000),
    client.from('wirds').select('id,user_id,name,target,start_date,end_date,description,frequency').eq('user_id', user.id).order('created_at', { ascending: false }),
    client.from('wird_logs').select('id,user_id,wird_id,date,amount').eq('user_id', user.id).gte('date', cutoff).order('date', { ascending: false }).limit(5000),
    client.from('dreams').select('id,user_id,title,narrative,date,waking_feeling,dream_feeling,personal_notes').eq('user_id', user.id).order('date', { ascending: false }).limit(2000),
    client.from('self_reflections').select('id,user_id,date,answers,note').eq('user_id', user.id).order('date', { ascending: false }).limit(2000),
    client.from('reflection_questions').select('id,user_id,question').eq('user_id', user.id).order('created_at', { ascending: true }),
    client.from('teachers').select('id,display_name,bio,approved').eq('approved', true).order('display_name', { ascending: true }),
    client.from('teacher_students').select('id,teacher_id,student_id,active').eq('student_id', user.id).eq('active', true).limit(1).maybeSingle(),
    client.from('privacy_permissions').select('id,owner_id,teacher_id,module,record_id').eq('owner_id', user.id).order('created_at', { ascending: false }),
    client.from('assignments').select('id,teacher_id,student_id,title,description,target,total_target,start_date,due_date,cadence,unit,assignment_type,prayer_slot,scheduled_time').eq('student_id', user.id).order('created_at', { ascending: false }),
    client.from('assignment_logs').select('id,user_id,assignment_id,date,amount').eq('user_id', user.id).gte('date', cutoff).order('date', { ascending: false }).limit(5000),
  ]);
  const [moods, prayers, worships, wirds, wirdLogs, dreams, reflections, questions, teachers, connection, permissions, assignments, assignmentLogs] = results;
  const failedResult = results.find((result) => result.error);
  if (failedResult?.error?.code === '42501') return apiError('Kişisel veriler için veritabanı yetkileri hazır değil. Supabase RLS ve grant ayarlarını kontrol edin.', 503);
  if (failedResult?.error?.code === 'PGRST205' || failedResult?.error?.code === '42P01') return apiError('Kişisel kayıt migration’ları henüz tamamlanmamış. Supabase migration otomasyonunun bitmesini bekleyin.', 503);
  if (failedResult?.error) return apiError('Kişisel veriler yüklenemedi. Lütfen yeniden deneyin.', 503);
  // Collections are independent modules. A missing optional migration must
  // not hide the approved-teacher directory or the active connection.
  const workspace: WorkspaceData = {
    moods: moods.data ?? [], prayers: prayers.data ?? [], worships: worships.data ?? [], wirds: wirds.data ?? [],
    wirdLogs: wirdLogs.data ?? [], dreams: dreams.data ?? [], reflections: reflections.data ?? [], questions: questions.data ?? [],
    teachers: teachers.data ?? [], connection: connection.data ?? null, permissions: permissions.data ?? [],
    assignments: assignments.data ?? [], assignmentLogs: assignmentLogs.data ?? [],
  } as WorkspaceData;
  return json(workspace);
}
