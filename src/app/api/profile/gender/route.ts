import { NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { databaseRole, verifiedUser } from '@/lib/server/auth';
import { apiError, json, readJsonMutation } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

// Haremlik-selamlık: üye cinsiyetini bir kez seçer; sonradan yalnızca yönetici düzeltir.
const schema = z.object({
  gender: z.enum(['kadin', 'erkek']),
  user_id: z.string().uuid().optional(),
}).strict();

export async function POST(request: NextRequest) {
  const limited = rateLimit(request, 'gender', 10, 10 * 60_000);
  if (limited) return limited;
  const body = await readJsonMutation(request, 1_024);
  if (!body.ok) return body.response;
  const parsed = schema.safeParse(body.body);
  if (!parsed.success) return apiError('Seçim geçersiz.', 400);
  const client = await createSupabaseServerClient();
  if (!client) return apiError('Supabase bağlantısı yapılandırılmamış.', 503);
  const user = await verifiedUser(client);
  if (!user) return apiError('Önce giriş yap.', 401);
  if (parsed.data.user_id && parsed.data.user_id !== user.id) {
    if (await databaseRole(client, user.id) !== 'admin') return apiError('Bunu yalnızca yönetici değiştirebilir.', 403);
    const result = await client.rpc('admin_set_gender', { _user: parsed.data.user_id, _gender: parsed.data.gender });
    if (result.error) return apiError('Değiştirilemedi.', 400);
    return json({ ok: true });
  }
  const result = await client.rpc('set_my_gender', { _gender: parsed.data.gender });
  if (result.error) return apiError(result.error.message.includes('already set') ? 'Seçimin zaten kayıtlı; değişiklik için bize yaz.' : 'Kaydedilemedi.', 400);
  return json({ ok: true });
}
