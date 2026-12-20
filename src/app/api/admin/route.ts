import { NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { databaseRole, verifiedUser } from '@/lib/server/auth';
import { apiError, json, readJsonMutation } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';

export const dynamic = 'force-dynamic';

async function adminSession() {
  const client = await createSupabaseServerClient();
  if (!client) return { error: apiError('Supabase bağlantısı yapılandırılmamış.', 503) } as const;
  const user = await verifiedUser(client);
  if (!user || (await databaseRole(client, user.id)) !== 'admin') return { error: apiError('Yönetici yetkisi gerekiyor.', 403) } as const;
  return { client, user } as const;
}

export async function GET(request: NextRequest) {
  const limited = rateLimit(request, 'admin-read', 60, 60_000);
  if (limited) return limited;
  const auth = await adminSession();
  if ('error' in auth) return auth.error;
  const { client } = auth;
  const query = (request.nextUrl.searchParams.get('q') ?? '').trim().slice(0, 80);
  const [stats, requests, reports, users] = await Promise.all([
    client.rpc('admin_statistics'),
    client.from('teacher_requests').select('id,user_id,bio,status,created_at,decided_at').order('created_at', { ascending: false }).limit(100),
    client.rpc('admin_report_queue'),
    client.rpc('admin_users', { _query: query }),
  ]);
  if (stats.error || requests.error) return apiError('Yönetim verileri yüklenemedi.', 503);
  const requesterIds = [...new Set((requests.data ?? []).map((row) => row.user_id))];
  const profiles = requesterIds.length ? await client.rpc('public_profiles', { _ids: requesterIds }) : { data: [] };
  const names = new Map(((profiles.data ?? []) as Array<{ id: string; full_name: string; username: string }>).map((profile) => [profile.id, profile]));
  return json({
    statistics: stats.data,
    teacher_requests: (requests.data ?? []).map((row) => ({ ...row, name: names.get(row.user_id)?.full_name ?? '—', username: names.get(row.user_id)?.username ?? '' })),
    reports: reports.error ? [] : reports.data ?? [],
    users: users.error ? [] : users.data ?? [],
  });
}

const schema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('approveTeacher'), request_id: z.string().uuid(), approve: z.boolean() }).strict(),
  z.object({ action: z.literal('setRole'), user_id: z.string().uuid(), role: z.enum(['member', 'dervish', 'teacher', 'admin']) }).strict(),
  z.object({ action: z.literal('setSuspension'), user_id: z.string().uuid(), suspended: z.boolean() }).strict(),
  z.object({ action: z.literal('resolveReport'), report_id: z.string().uuid(), status: z.enum(['reviewing', 'resolved', 'dismissed']), remove_target: z.boolean().default(false) }).strict(),
]);

export async function POST(request: NextRequest) {
  const limited = rateLimit(request, 'admin', 30, 60_000);
  if (limited) return limited;
  const body = await readJsonMutation(request, 8192);
  if (!body.ok) return body.response;
  const parsed = schema.safeParse(body.body);
  if (!parsed.success) return apiError('Yönetim işlemi geçersiz.', 400);
  const auth = await adminSession();
  if ('error' in auth) return auth.error;
  const { client, user } = auth;
  const input = parsed.data;
  if ((input.action === 'setRole' || input.action === 'setSuspension') && input.user_id === user.id) {
    return apiError('Kendi rolünüzü veya hesap durumunuzu buradan değiştiremezsiniz.', 400);
  }
  const result = input.action === 'approveTeacher'
    ? await client.rpc('approve_teacher', { _request_id: input.request_id, _approve: input.approve })
    : input.action === 'setRole'
      ? await client.rpc('admin_set_role', { _user_id: input.user_id, _role: input.role })
      : input.action === 'setSuspension'
        ? await client.rpc('admin_set_suspension', { _user_id: input.user_id, _suspended: input.suspended })
        : await client.rpc('admin_resolve_report', { _report_id: input.report_id, _status: input.status, _remove_target: input.remove_target });
  if (result.error) return apiError('Yönetim işlemi tamamlanamadı.', 400);
  return json({ result: result.data });
}
