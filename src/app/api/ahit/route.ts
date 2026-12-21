import { NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { verifiedUser } from '@/lib/server/auth';
import { apiError, json, readJsonMutation } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

// Ahit: üyenin kendine verdiği söz. İsterse süre dolunca açılacak bir mektup bırakır. Yalnız sahibi görür.
const principle = z.enum(['vefa', 'ilim', 'irfan', 'edep', 'muhabbet', 'tezkiye', 'istikamet', 'hizmet']);
const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const schema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('create'),
    principle,
    title: z.string().trim().min(2).max(160),
    intention: z.string().trim().max(2000).default(''),
    starts_on: dateKey,
    days: z.number().int().min(1).max(365),
    letter: z.string().trim().max(5000).default(''),
  }).strict(),
  z.object({ action: z.literal('status'), id: z.string().uuid(), status: z.enum(['active', 'kept', 'released']) }).strict(),
  z.object({ action: z.literal('delete'), id: z.string().uuid() }).strict(),
]);

function addDays(key: string, days: number) {
  const date = new Date(`${key}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export async function GET(request: NextRequest) {
  const limited = rateLimit(request, 'ahit-read', 60, 60_000);
  if (limited) return limited;
  const client = await createSupabaseServerClient();
  if (!client) return json({ items: [] });
  const user = await verifiedUser(client);
  if (!user) return apiError('Önce giriş yap.', 401);
  const result = await client.from('ahits').select('id,principle,title,intention,starts_on,ends_on,letter_id,status,created_at').order('created_at', { ascending: false }).limit(100);
  if (result.error) return apiError('Ahitler yüklenemedi.', 503);
  return json({ items: result.data ?? [] });
}

export async function POST(request: NextRequest) {
  const limited = rateLimit(request, 'ahit', 30, 10 * 60_000);
  if (limited) return limited;
  const body = await readJsonMutation(request, 12_000);
  if (!body.ok) return body.response;
  const parsed = schema.safeParse(body.body);
  if (!parsed.success) return apiError('Ahit bilgileri geçersiz.', 400);
  const client = await createSupabaseServerClient();
  if (!client) return apiError('Supabase bağlantısı yapılandırılmamış.', 503);
  const user = await verifiedUser(client);
  if (!user) return apiError('Önce giriş yap.', 401);
  const input = parsed.data;

  if (input.action === 'create') {
    const endsOn = addDays(input.starts_on, input.days);
    let letterId: string | null = null;
    if (input.letter) {
      const letter = await client.from('letters').insert({
        sender_id: user.id, recipient_id: user.id, title: input.title, subject: input.title, body: input.letter,
        deliver_at: new Date(`${endsOn}T06:00:00Z`).toISOString(), status: 'sent',
      }).select('id').single();
      if (letter.error) return apiError('Mektup mühürlenemedi.', 400);
      letterId = letter.data.id;
    }
    const result = await client.from('ahits').insert({
      owner_id: user.id, principle: input.principle, title: input.title, intention: input.intention,
      starts_on: input.starts_on, ends_on: endsOn, letter_id: letterId,
    }).select('id').single();
    if (result.error) return apiError('Ahit kaydedilemedi.', 400);
    return json({ id: result.data.id }, 201);
  }
  if (input.action === 'status') {
    const result = await client.from('ahits').update({ status: input.status }).eq('id', input.id).select('id').maybeSingle();
    if (result.error || !result.data) return apiError('Güncellenemedi.', 400);
    return json({ ok: true });
  }
  const result = await client.from('ahits').delete().eq('id', input.id).select('id').maybeSingle();
  if (result.error || !result.data) return apiError('Silinemedi.', 400);
  return json({ ok: true });
}
