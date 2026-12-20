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
  z.object({ action: z.literal('request'), user_id: uuid }).strict(),
  z.object({ action: z.literal('respond'), request_id: uuid, accept: z.boolean() }).strict(),
  z.object({ action: z.literal('remove'), user_id: uuid }).strict(),
]);

type Friendship = { id: string; requester_id: string; addressee_id: string; status: 'pending' | 'accepted' | 'declined'; created_at: string };
type Profile = { id: string; full_name: string; username: string; bio?: string | null };

async function session() {
  const client = await createSupabaseServerClient();
  if (!client) return { error: apiError('Supabase bağlantısı yapılandırılmamış.', 503) } as const;
  const user = await verifiedUser(client);
  if (!user) return { error: apiError('Oturum açmanız gerekiyor.', 401) } as const;
  return { client, user } as const;
}

export async function GET(request: NextRequest) {
  const limited = rateLimit(request, 'friends-read', 120, 60_000);
  if (limited) return limited;
  const auth = await session();
  if ('error' in auth) return auth.error;
  const { client, user } = auth;
  const query = (request.nextUrl.searchParams.get('q') ?? '').trim().slice(0, 60);

  const [friendships, search] = await Promise.all([
    client.from('friendships').select('id,requester_id,addressee_id,status,created_at').order('created_at', { ascending: false }),
    query.length >= 2 ? client.rpc('search_members', { _query: query }) : Promise.resolve({ data: [], error: null }),
  ]);
  if (friendships.error) return apiError('Arkadaşlık bilgileri yüklenemedi.', 503);
  const rows = (friendships.data ?? []) as Friendship[];
  const otherOf = (row: Friendship) => (row.requester_id === user.id ? row.addressee_id : row.requester_id);
  const ids = [...new Set(rows.map(otherOf))];
  const profiles = ids.length ? await client.rpc('public_profiles', { _ids: ids.slice(0, 100) }) : { data: [] };
  const people = new Map(((profiles.data ?? []) as Profile[]).map((profile) => [profile.id, profile]));
  const person = (id: string) => ({ id, name: people.get(id)?.full_name ?? 'Üye', username: people.get(id)?.username ?? '' });
  const statusOf = new Map(rows.map((row) => [otherOf(row), row.status === 'pending' ? (row.requester_id === user.id ? 'outgoing' : 'incoming') : row.status]));

  return json({
    friends: rows.filter((row) => row.status === 'accepted').map((row) => person(otherOf(row))),
    incoming: rows.filter((row) => row.status === 'pending' && row.addressee_id === user.id).map((row) => ({ request_id: row.id, created_at: row.created_at, ...person(row.requester_id) })),
    outgoing: rows.filter((row) => row.status === 'pending' && row.requester_id === user.id).map((row) => ({ request_id: row.id, created_at: row.created_at, ...person(row.addressee_id) })),
    results: ((search.data ?? []) as Profile[]).map((profile) => ({
      id: profile.id, name: profile.full_name, username: profile.username, bio: profile.bio ?? '',
      status: statusOf.get(profile.id) ?? 'none',
    })),
  });
}

export async function POST(request: NextRequest) {
  after(() => dispatchPush());
  const limited = rateLimit(request, 'friends', 30, 60_000);
  if (limited) return limited;
  const body = await readJsonMutation(request, 2_048);
  if (!body.ok) return body.response;
  const parsed = schema.safeParse(body.body);
  if (!parsed.success) return apiError('Arkadaşlık isteği geçersiz.', 400);
  const auth = await session();
  if ('error' in auth) return auth.error;
  const { client } = auth;
  const input = parsed.data;
  const result = input.action === 'request'
    ? await client.rpc('send_friend_request', { _other: input.user_id })
    : input.action === 'respond'
      ? await client.rpc('respond_friend_request', { _id: input.request_id, _accept: input.accept })
      : await client.rpc('remove_friend', { _other: input.user_id });
  if (result.error) {
    const text = result.error.message ?? '';
    if (text.includes('blocked')) return apiError('Bu kişiyle aranızda engel olduğu için istek gönderilemez.', 403);
    if (text.includes('too many pending')) return apiError('Çok fazla bekleyen isteğiniz var. Önce bazılarının yanıtlanmasını bekleyin.', 429);
    if (text.includes('not found')) return apiError('İstek veya kişi bulunamadı.', 404);
    return apiError('Arkadaşlık işlemi tamamlanamadı.', 400);
  }
  return json({ result: result.data });
}
