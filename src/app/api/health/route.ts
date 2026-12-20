import { getSupabaseConfig } from '@/lib/supabase/config';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { isMissingSchemaError, json } from '@/lib/server/http';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const requiredTables = ['profiles', 'roles', 'routines', 'routine_logs', 'daily_plans', 'routine_starts', 'teacher_requests', 'teacher_applications', 'teacher_students', 'assignments'];

export async function GET() {
  const configured = Boolean(getSupabaseConfig().config);
  if (!configured) return json({ ok: false, status: 'configuration_missing', database: false }, 503);
  const client = await createSupabaseServerClient();
  if (!client) return json({ ok: false, status: 'client_unavailable', database: false }, 503);
  // Probes run as an anonymous visitor, so permission errors are expected and
  // mean the table exists. Only "relation does not exist" counts as missing.
  const probes = await Promise.all(requiredTables.map((table) => client.from(table).select('*', { head: true }).limit(1)));
  const missing = probes.flatMap((result, index) => isMissingSchemaError(result.error) ? [requiredTables[index]] : []);
  if (missing.length) return json({ ok: false, status: 'schema_incomplete', database: true, missing }, 503);
  return json({ ok: true, status: 'ready', database: true, schema: 'guidance-ready' });
}
