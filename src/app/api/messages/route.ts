import { after, NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { verifiedUser } from '@/lib/server/auth';
import { apiError, json, readJsonMutation } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';
import { dispatchPush } from '@/lib/server/push';

export const dynamic = 'force-dynamic';

const uuid = z.string().uuid();
const title = z.string().trim().min(1).max(80);
const schema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('start'), other_user_id: uuid }).strict(),
  z.object({ action: z.literal('send'), conversation_id: uuid, body: z.string().trim().min(1).max(10000) }).strict(),
  z.object({ action: z.literal('attach'), conversation_id: uuid, path: z.string().min(3).max(300), kind: z.enum(['audio', 'file']), file_name: z.string().trim().max(200).default('') }).strict(),
  z.object({ action: z.literal('read'), conversation_id: uuid }).strict(),
  z.object({ action: z.literal('create_group'), title, member_ids: z.array(uuid).min(1).max(49) }).strict(),
  z.object({ action: z.literal('add_members'), conversation_id: uuid, member_ids: z.array(uuid).min(1).max(49) }).strict(),
  z.object({ action: z.literal('remove_member'), conversation_id: uuid, user_id: uuid }).strict(),
  z.object({ action: z.literal('rename_group'), conversation_id: uuid, title }).strict(),
  z.object({ action: z.literal('leave_group'), conversation_id: uuid }).strict(),
]);

type Member = { conversation_id: string; user_id: string; member_role: string };
type Contact = { id: string; relation: 'hoca' | 'talebe' | 'arkadas' | 'yoldas' };
type Profile = { id: string; full_name: string; username: string };

export async function GET(request: NextRequest) {
  const limited = rateLimit(request, 'messages-read', 120, 60_000);
  if (limited) return limited;
  const client = await createSupabaseServerClient();
  if (!client) return apiError('Supabase bağlantısı yapılandırılmamış.', 503);
  const user = await verifiedUser(client);
  if (!user) return apiError('Oturum açmanız gerekiyor.', 401);

  const [members, contactsResult, reads] = await Promise.all([
    client.from('conversation_members').select('conversation_id,user_id,member_role'),
    client.rpc('my_contacts'),
    client.from('conversation_reads').select('conversation_id,last_read_at').eq('user_id', user.id),
  ]);
  if (members.error || contactsResult.error) return apiError('Konuşmalar yüklenemedi.', 503);
  const memberRows = (members.data ?? []) as Member[];
  const contacts = (contactsResult.data ?? []) as Contact[];
  const relationOf = new Map(contacts.map((contact) => [contact.id, contact.relation]));
  const conversationIds = [...new Set(memberRows.filter((row) => row.user_id === user.id).map((row) => row.conversation_id))];
  const peopleIds = [...new Set([...memberRows.map((row) => row.user_id), ...contacts.map((contact) => contact.id)])].filter((id) => id !== user.id);

  const [conversations, messages, profiles] = await Promise.all([
    conversationIds.length ? client.from('conversations').select('id,kind,title,updated_at').in('id', conversationIds).order('updated_at', { ascending: false }) : Promise.resolve({ data: [], error: null }),
    conversationIds.length ? client.from('messages').select('id,conversation_id,sender_id,body,kind,created_at,read_at').in('conversation_id', conversationIds).order('created_at', { ascending: false }).limit(800) : Promise.resolve({ data: [], error: null }),
    peopleIds.length ? client.rpc('public_profiles', { _ids: peopleIds.slice(0, 100) }) : Promise.resolve({ data: [], error: null }),
  ]);
  if (conversations.error || messages.error) return apiError('Mesajlar yüklenemedi.', 503);
  const attachmentMessageIds = (messages.data ?? []).filter((message) => message.kind !== 'text').map((message) => message.id);
  const attachments = attachmentMessageIds.length
    ? await client.from('message_attachments').select('message_id,storage_path,mime_type,file_name').in('message_id', attachmentMessageIds)
    : { data: [] };
  const people = new Map(((profiles.data ?? []) as Profile[]).map((profile) => [profile.id, profile]));
  const nameOf = (id: string) => people.get(id)?.full_name ?? 'Yol arkadaşı';
  const lastRead = new Map(((reads.data ?? []) as Array<{ conversation_id: string; last_read_at: string }>).map((row) => [row.conversation_id, row.last_read_at]));
  const directWith = new Set<string>();

  const list = ((conversations.data ?? []) as Array<{ id: string; kind: 'direct' | 'group'; title: string; updated_at: string }>).map((conversation) => {
    const others = memberRows.filter((row) => row.conversation_id === conversation.id && row.user_id !== user.id);
    const mine = memberRows.find((row) => row.conversation_id === conversation.id && row.user_id === user.id);
    const readAt = lastRead.get(conversation.id) ?? '1970-01-01T00:00:00Z';
    const unread = (messages.data ?? []).filter((message) => message.conversation_id === conversation.id && message.sender_id !== user.id && message.created_at > readAt).length;
    if (conversation.kind === 'group') {
      return {
        id: conversation.id, kind: 'group' as const, title: conversation.title, updated_at: conversation.updated_at, unread,
        isOwner: mine?.member_role === 'owner',
        members: others.map((row) => ({ id: row.user_id, name: nameOf(row.user_id), role: row.member_role })),
        canSend: true,
      };
    }
    const otherId = others[0]?.user_id ?? null;
    if (otherId) directWith.add(otherId);
    return {
      id: conversation.id, kind: 'direct' as const, title: otherId ? nameOf(otherId) : 'Yol arkadaşı', updated_at: conversation.updated_at, unread,
      isOwner: false,
      members: otherId ? [{ id: otherId, name: nameOf(otherId), role: 'member' }] : [],
      relation: otherId ? relationOf.get(otherId) ?? null : null,
      // Ended connections or removed friendships keep their history read-only.
      canSend: Boolean(otherId && relationOf.has(otherId)),
    };
  });

  return json({
    me: user.id,
    conversations: list,
    messages: messages.data ?? [],
    attachments: attachments.data ?? [],
    contacts: contacts.map((contact) => ({ id: contact.id, relation: contact.relation, name: nameOf(contact.id), hasConversation: directWith.has(contact.id) })),
  });
}

function rpcError(error: { message?: string } | null, fallback: string) {
  const text = error?.message ?? '';
  if (text.includes('connection ended')) return apiError('Bu kişiyle artık yazışma izniniz yok; konuşma yalnızca okunabilir.', 403);
  if (text.includes('too many members')) return apiError('Bir halkada en fazla 50 kişi olabilir.', 400);
  if (text.includes('not allowed')) return apiError('Bu işlem için izniniz yok. Yalnızca hocanız, talebeleriniz, arkadaşlarınız ve aynı hocanın talebeleriyle yazışabilirsiniz.', 403);
  return apiError(fallback, 400);
}

export async function POST(request: NextRequest) {
  after(() => dispatchPush());
  const limited = rateLimit(request, 'messages', 40, 60_000);
  if (limited) return limited;
  const body = await readJsonMutation(request, 16_000);
  if (!body.ok) return body.response;
  const parsed = schema.safeParse(body.body);
  if (!parsed.success) return apiError('Mesaj isteği geçersiz.', 400);
  const client = await createSupabaseServerClient();
  if (!client) return apiError('Supabase bağlantısı yapılandırılmamış.', 503);
  const user = await verifiedUser(client);
  if (!user) return apiError('Oturum açmanız gerekiyor.', 401);
  const input = parsed.data;

  switch (input.action) {
    case 'start': {
      const result = await client.rpc('create_direct_conversation', { _other: input.other_user_id });
      if (result.error) return rpcError(result.error, 'Konuşma başlatılamadı.');
      return json({ conversation_id: result.data });
    }
    case 'send': {
      const result = await client.rpc('send_direct_message', { _conversation: input.conversation_id, _body: input.body, _kind: 'text' });
      if (result.error) return rpcError(result.error, 'Mesaj gönderilemedi.');
      return json({ message: result.data }, 201);
    }
    case 'attach': {
      if (!input.path.startsWith(`${user.id}/`)) return apiError('Dosya size ait değil.', 403);
      const result = await client.rpc('send_direct_attachment', { _conversation: input.conversation_id, _path: input.path, _kind: input.kind, _file_name: input.file_name });
      if (result.error) return rpcError(result.error, 'Dosya gönderilemedi.');
      return json({ message: result.data }, 201);
    }
    case 'read': {
      const result = await client.rpc('mark_conversation_read', { _conversation: input.conversation_id });
      if (result.error) return rpcError(result.error, 'Okundu bilgisi güncellenemedi.');
      return json({ updated: result.data });
    }
    case 'create_group': {
      const result = await client.rpc('create_group_conversation', { _title: input.title, _members: input.member_ids });
      if (result.error) return rpcError(result.error, 'Halka oluşturulamadı.');
      return json({ conversation_id: result.data }, 201);
    }
    case 'add_members': {
      const result = await client.rpc('add_group_members', { _conversation: input.conversation_id, _members: input.member_ids });
      if (result.error) return rpcError(result.error, 'Üyeler eklenemedi.');
      return json({ added: result.data });
    }
    case 'remove_member': {
      const result = await client.rpc('remove_group_member', { _conversation: input.conversation_id, _user: input.user_id });
      if (result.error) return rpcError(result.error, 'Üye çıkarılamadı.');
      return json({ ok: true });
    }
    case 'rename_group': {
      const result = await client.rpc('rename_group', { _conversation: input.conversation_id, _title: input.title });
      if (result.error) return rpcError(result.error, 'Halkanın adı değiştirilemedi.');
      return json({ ok: true });
    }
    case 'leave_group': {
      const result = await client.rpc('leave_group', { _conversation: input.conversation_id });
      if (result.error) return rpcError(result.error, 'Halkadan ayrılınamadı.');
      return json({ ok: true });
    }
  }
}
