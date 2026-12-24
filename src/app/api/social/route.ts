import { after, NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { verifiedUser } from '@/lib/server/auth';
import { apiError, json, readJsonMutation } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';
import { dispatchPush } from '@/lib/server/push';
import { youtubeId } from '@/lib/youtube';

export const dynamic = 'force-dynamic';

const uuid = z.string().uuid();
const POST_TYPES = ['text', 'photo', 'story', 'qissa', 'announcement', 'question', 'reflection', 'audio', 'prayer', 'support'] as const;
const schema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('createPost'),
    body: z.string().trim().max(5000).default(''),
    media_paths: z.array(z.string().regex(/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp|gif|mp4|webm|mov)$/)).max(4).default([]),
    video: z.string().trim().max(300).default(''),
    title: z.string().trim().max(200).default(''),
    type: z.enum(POST_TYPES).default('text'),
    area: z.enum(['dergah', 'community']),
    visibility: z.enum(['public', 'teacher', 'private']).default('public'),
    anonymous: z.boolean().default(false),
    principle: z.enum(['vefa', 'ilim', 'irfan', 'edep', 'muhabbet', 'tezkiye', 'istikamet', 'hizmet']).nullable().optional(),
  }).strict(),
  z.object({ action: z.literal('deletePost'), post_id: uuid }).strict(),
  z.object({ action: z.literal('comment'), post_id: uuid, body: z.string().trim().min(1).max(2000) }).strict(),
  z.object({ action: z.literal('deleteComment'), comment_id: uuid }).strict(),
  z.object({ action: z.literal('like'), post_id: uuid, enabled: z.boolean() }).strict(),
  z.object({ action: z.literal('save'), post_id: uuid, enabled: z.boolean() }).strict(),
  z.object({ action: z.literal('report'), target_type: z.enum(['post', 'comment', 'user']), target_id: uuid, reason: z.string().trim().min(3).max(1000) }).strict(),
  z.object({ action: z.literal('block'), user_id: uuid, enabled: z.boolean() }).strict(),
]);

type PostRow = { id: string; author_id: string | null; title: string; body: string; type: string; area: string; anonymous: boolean; created_at: string; principle: string | null; media_paths: string[] | null; video_id: string | null };
type CommentRow = { id: string; post_id: string; author_id: string; body: string; created_at: string };

export async function GET(request: NextRequest) {
  const limited = rateLimit(request, 'social-read', 120, 60_000);
  if (limited) return limited;
  const client = await createSupabaseServerClient();
  if (!client) return json({ posts: [], comments: [], configured: false });
  const user = await verifiedUser(client);
  const area = request.nextUrl.searchParams.get('area') === 'community' ? 'community' : 'dergah';
  const savedOnly = request.nextUrl.searchParams.get('saved') === '1' && Boolean(user);
  if (request.nextUrl.searchParams.get('blocked') === '1') {
    if (!user) return apiError('Önce giriş yap.', 401);
    const blocks = await client.from('user_blocks').select('blocked_id,created_at').eq('blocker_id', user.id).order('created_at', { ascending: false });
    const ids = (blocks.data ?? []).map((row) => row.blocked_id);
    const people = ids.length ? await client.rpc('public_profiles', { _ids: ids }) : { data: [] };
    const names = new Map(((people.data ?? []) as Array<{ id: string; full_name: string; username: string }>).map((profile) => [profile.id, profile]));
    return json({ blocked: ids.map((id) => ({ id, name: names.get(id)?.full_name ?? 'Üye', username: names.get(id)?.username ?? '' })) });
  }

  let savedIds: string[] = [];
  let blockedIds: string[] = [];
  let ownPostIds: string[] = [];
  if (user) {
    const [saves, blocks, owned] = await Promise.all([
      client.from('post_saves').select('post_id').eq('user_id', user.id),
      client.from('user_blocks').select('blocked_id').eq('blocker_id', user.id),
      client.rpc('owned_post_ids'),
    ]);
    savedIds = (saves.data ?? []).map((row) => row.post_id);
    blockedIds = (blocks.data ?? []).map((row) => row.blocked_id);
    ownPostIds = ((owned.data ?? []) as unknown[]).map((row) => (typeof row === 'string' ? row : (row as { owned_post_ids: string }).owned_post_ids));
  }

  let query = client.from('posts').select('id,author_id,title,body,type,area,anonymous,created_at,principle,media_paths,video_id').eq('visibility', 'public').eq('status', 'published').order('created_at', { ascending: false }).limit(50);
  const principleFilter = request.nextUrl.searchParams.get('principle');
  if (principleFilter && /^[a-z]{3,10}$/.test(principleFilter)) query = query.eq('principle', principleFilter);
  query = savedOnly ? query.in('id', savedIds.length ? savedIds : ['00000000-0000-0000-0000-000000000000']) : query.eq('area', area);
  // Güne başlarken videoları da kısa videolar arasında yer alır.
  const [posts, morning] = await Promise.all([
    query,
    user && area === 'dergah' && !savedOnly
      ? client.from('lessons').select('id,title,video_id,created_at').eq('is_published', true).not('featured_on', 'is', null).not('video_id', 'is', null).order('featured_on', { ascending: false }).limit(20)
      : Promise.resolve({ data: [], error: null }),
  ]);
  const mornings = morning.data ?? [];
  if (posts.error) return apiError('Akış yüklenemedi.', 503);
  const blocked = new Set(blockedIds);
  const visiblePosts = ((posts.data ?? []) as PostRow[]).filter((post) => !post.author_id || !blocked.has(post.author_id));
  const ids = visiblePosts.map((post) => post.id);
  if (!ids.length) return json({ posts: [], comments: [], mornings, signedIn: Boolean(user), blockedIds });

  const [comments, likeCounts, myLikes] = await Promise.all([
    client.from('comments').select('id,post_id,author_id,body,created_at').in('post_id', ids).order('created_at', { ascending: true }),
    client.rpc('post_like_counts', { _ids: ids }),
    user ? client.from('likes').select('post_id').eq('user_id', user.id).in('post_id', ids) : Promise.resolve({ data: [], error: null }),
  ]);
  if (comments.error) return apiError('Yorumlar yüklenemedi.', 503);
  const visibleComments = ((comments.data ?? []) as CommentRow[]).filter((comment) => !blocked.has(comment.author_id));
  const authorIds = [...new Set([
    ...visiblePosts.flatMap((post) => (post.author_id && !post.anonymous ? [post.author_id] : [])),
    ...visibleComments.map((comment) => comment.author_id),
  ])];
  const profiles = authorIds.length ? await client.rpc('public_profiles', { _ids: authorIds }) : { data: [] };
  const people = new Map(((profiles.data ?? []) as Array<{ id: string; full_name: string; username: string }>).map((profile) => [profile.id, profile]));
  const likes = new Map(((likeCounts.data ?? []) as Array<{ post_id: string; likes: number }>).map((row) => [row.post_id, Number(row.likes)]));
  const liked = new Set((myLikes.data ?? []).map((row: { post_id: string }) => row.post_id));
  const saved = new Set(savedIds);
  const owned = new Set(ownPostIds);

  return json({
    signedIn: Boolean(user),
    blockedIds,
    mornings,
    posts: visiblePosts.map((post) => {
      const author = post.anonymous || !post.author_id ? null : people.get(post.author_id);
      return {
        id: post.id, title: post.title, body: post.body, type: post.type, area: post.area, created_at: post.created_at,
        anonymous: post.anonymous, principle: post.principle, media: post.media_paths ?? [], video_id: post.video_id,
        author: author ? { id: post.author_id, name: author.full_name, username: author.username } : null,
        likes: likes.get(post.id) ?? 0,
        liked: liked.has(post.id),
        saved: saved.has(post.id),
        own: owned.has(post.id),
      };
    }),
    comments: visibleComments.map((comment) => {
      const author = people.get(comment.author_id);
      return { id: comment.id, post_id: comment.post_id, body: comment.body, created_at: comment.created_at, author: { id: comment.author_id, name: author?.full_name ?? 'Yol arkadaşı', username: author?.username ?? '' }, own: comment.author_id === user?.id };
    }),
  });
}

export async function POST(request: NextRequest) {
  after(() => dispatchPush());
  const limited = rateLimit(request, 'social', 30, 60_000);
  if (limited) return limited;
  const body = await readJsonMutation(request, 12_000);
  if (!body.ok) return body.response;
  const parsed = schema.safeParse(body.body);
  if (!parsed.success) return apiError('Topluluk isteği geçersiz.', 400);
  const client = await createSupabaseServerClient();
  if (!client) return apiError('Supabase bağlantısı yapılandırılmamış.', 503);
  const user = await verifiedUser(client);
  if (!user) return apiError('Önce giriş yap.', 401);
  const input = parsed.data;
  switch (input.action) {
    case 'createPost': {
      const { action: _action, video, ...data } = input;
      const videoId = video ? youtubeId(video) : null;
      if (video && !videoId) return apiError('YouTube bağlantısı tanınmadı.', 400);
      if (!data.body && !data.media_paths.length && !videoId) return apiError('Bir söz, fotoğraf ya da video ekle.', 400);
      const result = await client.rpc('create_post', { _data: { ...data, video_id: videoId } });
      if (result.error) return apiError('Paylaşım oluşturulamadı.', 400);
      return json({ ok: true }, 201);
    }
    case 'deletePost': {
      const result = await client.from('posts').delete().eq('id', input.post_id).select('id,media_paths').maybeSingle();
      if (result.error || !result.data) return apiError('Paylaşım silinemedi.', 400);
      // Paylaşımla birlikte kendi yüklediği dosyalar da gider.
      const own = ((result.data.media_paths ?? []) as string[]).filter((path) => path.startsWith(`${user.id}/`));
      if (own.length) {
        await client.storage.from('platform-media').remove(own);
        await client.from('media_files').delete().eq('owner_id', user.id).in('path', own);
      }
      return json({ ok: true });
    }
    case 'comment': {
      const result = await client.from('comments').insert({ post_id: input.post_id, author_id: user.id, body: input.body }).select('id').single();
      if (result.error) return apiError('Yorum eklenemedi.', 400);
      return json({ ok: true }, 201);
    }
    case 'deleteComment': {
      const result = await client.from('comments').delete().eq('id', input.comment_id).eq('author_id', user.id).select('id').maybeSingle();
      if (result.error || !result.data) return apiError('Yorum silinemedi.', 400);
      return json({ ok: true });
    }
    case 'like': {
      const result = input.enabled
        ? await client.from('likes').upsert({ post_id: input.post_id, user_id: user.id }, { onConflict: 'post_id,user_id', ignoreDuplicates: true })
        : await client.from('likes').delete().eq('post_id', input.post_id).eq('user_id', user.id);
      if (result.error) return apiError('Beğeni güncellenemedi.', 400);
      return json({ ok: true });
    }
    case 'save': {
      const result = input.enabled
        ? await client.from('post_saves').upsert({ post_id: input.post_id, user_id: user.id }, { onConflict: 'user_id,post_id', ignoreDuplicates: true })
        : await client.from('post_saves').delete().eq('post_id', input.post_id).eq('user_id', user.id);
      if (result.error) return apiError('Kayıt güncellenemedi.', 400);
      return json({ ok: true });
    }
    case 'report': {
      const result = await client.from('reports').insert({ reporter_id: user.id, target_type: input.target_type, target_id: input.target_id, reason: input.reason });
      if (result.error) return apiError('Şikâyet kaydedilemedi.', 400);
      return json({ ok: true }, 201);
    }
    case 'block': {
      if (input.user_id === user.id) return apiError('Kendini engelleyemezsin.', 400);
      const result = input.enabled
        ? await client.from('user_blocks').upsert({ blocker_id: user.id, blocked_id: input.user_id }, { onConflict: 'blocker_id,blocked_id', ignoreDuplicates: true })
        : await client.from('user_blocks').delete().eq('blocker_id', user.id).eq('blocked_id', input.user_id);
      if (result.error) return apiError('Engelleme güncellenemedi.', 400);
      return json({ ok: true });
    }
  }
}
