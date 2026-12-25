import { after, NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { verifiedUser } from '@/lib/server/auth';
import { apiError, json, readJsonMutation } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';
import { dispatchPush } from '@/lib/server/push';

export const dynamic = 'force-dynamic';

const uuid = z.string().uuid();
const schema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('invite'), user_id: uuid }).strict(),
  z.object({ action: z.literal('respond'), game_id: uuid, accept: z.boolean() }).strict(),
  z.object({ action: z.literal('leave'), game_id: uuid }).strict(),
  z.object({ action: z.enum(['roll', 'show', 'next']), game_id: uuid, moves: z.number().int().min(0) }).strict(),
]);

async function session() {
  const client = await createSupabaseServerClient();
  if (!client) return { error: apiError('Supabase bağlantısı yapılandırılmamış.', 503) } as const;
  const user = await verifiedUser(client);
  if (!user) return { error: apiError('Önce giriş yap.', 401) } as const;
  return { client, user } as const;
}

export async function GET(request: NextRequest) {
  const limited = rateLimit(request, 'satranc-read', 120, 60_000);
  if (limited) return limited;
  const auth = await session();
  if ('error' in auth) return auth.error;
  const { client, user } = auth;

  const id = request.nextUrl.searchParams.get('id');
  if (id !== null) {
    if (!uuid.safeParse(id).success) return apiError('Oyun bulunamadı.', 404);
    const { data, error } = await client.rpc('satranc_state', { _id: id });
    if (error) return apiError('Oyun yüklenemedi.', 503);
    return json({ game: data ?? null });
  }

  const [games, friendships] = await Promise.all([
    client.rpc('my_satranc_games'),
    client.from('friendships').select('requester_id,addressee_id').eq('status', 'accepted'),
  ]);
  if (games.error || friendships.error) return apiError('Oyunlar yüklenemedi.', 503);
  const ids = (friendships.data ?? []).map((row) => (row.requester_id === user.id ? row.addressee_id : row.requester_id)).slice(0, 100);
  const profiles = ids.length ? await client.rpc('public_profiles', { _ids: ids }) : { data: [] };
  return json({
    games: games.data ?? [],
    friends: ((profiles.data ?? []) as Array<{ id: string; full_name: string }>).map((p) => ({ id: p.id, name: p.full_name })),
  });
}

export async function POST(request: NextRequest) {
  after(() => dispatchPush());
  const limited = rateLimit(request, 'satranc', 90, 60_000);
  if (limited) return limited;
  const body = await readJsonMutation(request, 1_024);
  if (!body.ok) return body.response;
  const parsed = schema.safeParse(body.body);
  if (!parsed.success) return apiError('Oyun isteği geçersiz.', 400);
  const auth = await session();
  if ('error' in auth) return auth.error;
  const { client } = auth;
  const input = parsed.data;
  const result = input.action === 'invite' ? await client.rpc('satranc_invite', { _other: input.user_id })
    : input.action === 'respond' ? await client.rpc('satranc_respond', { _id: input.game_id, _accept: input.accept })
      : input.action === 'leave' ? await client.rpc('satranc_leave', { _id: input.game_id })
        : await client.rpc('satranc_play', { _id: input.game_id, _action: input.action, _moves: input.moves });
  if (result.error) {
    const text = result.error.message ?? '';
    if (text.includes('not allowed')) return apiError('Yalnız arkadaşlarınla oynayabilirsin.', 403);
    if (text.includes('game not found')) return apiError('Bu oyun kapanmış.', 404);
    if (text.includes('too many games')) return apiError('Önce açık oyunlarından birini bitir.', 400);
    return apiError('Hamle yapılamadı.', 400);
  }
  return json({ ok: true, game: input.action === 'leave' ? null : result.data ?? null });
}
