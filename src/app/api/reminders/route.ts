import { NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { verifiedUser } from '@/lib/server/auth';
import { apiError, json, readJsonMutation } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

// Konum (yaklaşık) ve vakit hatırlatıcıları. Yalnız sahibi okur ve değiştirir.
const minutes = z.number().int().min(0).max(180);
const schema = z.object({
  place: z.string().trim().max(80),
  latitude: z.number().min(-66).max(66).nullable(),
  longitude: z.number().min(-180).max(180).nullable(),
  timezone: z.string().trim().min(3).max(60),
  prayer_minutes: z.object({ Sabah: minutes, Öğle: minutes, İkindi: minutes, Akşam: minutes, Yatsı: minutes }).partial().strict(),
}).strict();

export async function GET(request: NextRequest) {
  const limited = rateLimit(request, 'reminders-read', 60, 60_000);
  if (limited) return limited;
  const client = await createSupabaseServerClient();
  if (!client) return json({ settings: null });
  const user = await verifiedUser(client);
  if (!user) return apiError('Önce giriş yap.', 401);
  const result = await client.from('reminder_settings').select('place,latitude,longitude,timezone,prayer_minutes').eq('user_id', user.id).maybeSingle();
  if (result.error) return apiError('Ayarlar yüklenemedi.', 503);
  return json({ settings: result.data });
}

export async function PUT(request: NextRequest) {
  const limited = rateLimit(request, 'reminders', 30, 60_000);
  if (limited) return limited;
  const body = await readJsonMutation(request, 2_000);
  if (!body.ok) return body.response;
  const parsed = schema.safeParse(body.body);
  if (!parsed.success) return apiError('Ayarlar geçersiz.', 400);
  const client = await createSupabaseServerClient();
  if (!client) return apiError('Supabase bağlantısı yapılandırılmamış.', 503);
  const user = await verifiedUser(client);
  if (!user) return apiError('Önce giriş yap.', 401);
  const input = parsed.data;
  // Konum yaklaşık tutulur (iki ondalık ≈ 1 km).
  const round = (value: number | null) => (value === null ? null : Math.round(value * 100) / 100);
  const result = await client.from('reminder_settings').upsert({
    user_id: user.id, place: input.place, latitude: round(input.latitude), longitude: round(input.longitude),
    timezone: input.timezone, prayer_minutes: input.prayer_minutes, updated_at: new Date().toISOString(),
  }).select('place,latitude,longitude,timezone,prayer_minutes').single();
  if (result.error) return apiError('Kaydedilemedi.', 400);
  return json({ settings: result.data });
}
