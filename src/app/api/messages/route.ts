import { NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { verifiedUser } from '@/lib/server/auth';
import { apiError, json, readJsonMutation } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';

export const dynamic = 'force-dynamic';

const uuid = z.string().uuid();
const schema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('start'), other_user_id: uuid }).strict(),
  z.object({ action: z.literal('send'), conversation_id: uuid, body: z.string().trim().min(1).max(10000) }).strict(),
  z.object({ action: z.literal('attach'), conversation_id: uuid, path: z.string().min(3).max(300), kind: z.enum(['audio', 'file']), file_name: z.string().trim().max(200).default('') }).strict(),
  z.object({ action: z.literal('read'), conversation_id: uuid }).strict(),
]);

type Member = { conversation_id: string; user_id: string };
type Link = { teacher_id: string; student_id: string };

export async function GET(request: NextRequest) {
  const limited = rateLimit(request, 'messages-read', 120, 60_000);
  if (limited) return limited;
  const client = await createSupabaseServerClient();
  if (!client) return apiError('Supabase bağlantısı yapılandırılmamış.', 503);
  const user = await verifiedUser(client);
  if (!user) return apiError('Oturum açmanız gerekiyor.', 401);
  const [members, links] = await Promise.all([
    client.from('conversation_members').select('conversation_id,user_id'),
    client.from('teacher_students').select('teacher_id,student_id').eq('active', true).or(`teacher_id.eq.${user.id},student_id.eq.${user.id}`),
  ]);
  if (members.error || links.error) return apiError('Konuşmalar yüklenemedi.', 503);
  const memberRows = (members.data ?? []) as Member[];
  const conversationIds = [...new Set(memberRows.filter((row) => row.user_id === user.id).map((row) => row.conversation_id))];
  const linked = new Map(((links.data ?? []) as Link[]).map((link) => link.teacher_id === user.id ? [link.student_id, 'talebe'] : [link.teacher_id, 'hoca']));
  const otherByConversation = new Map(memberRows.filter((row) => row.user_id !== user.id && conversationIds.includes(row.conversation_id)).map((row) => [row.conversation_id, row.user_id]));
  const peopleIds = [...new Set([...otherByConversation.values(), ...linked.keys()])];

  const [conversations, messages, profiles] = await Promise.all([
    conversationIds.length ? client.from('conversations').select('id,updated_at').in('id', conversationIds).order('updated_at', { ascending: false }) : Promise.resolve({ data: [], error: null }),
    conversationIds.length ? client.from('messages').select('id,conversation_id,sender_id,body,kind,created_at,read_at').in('conversation_id', conversationIds).order('created_at', { ascending: false }).limit(500) : Promise.resolve({ data: [], error: null }),
    peopleIds.length ? client.rpc('public_profiles', { _ids: peopleIds }) : Promise.resolve({ data: [], error: null }),
  ]);
  if (conversations.error || messages.error) return apiError('Mesajlar yüklenemedi.', 503);
  const attachmentMessageIds = (messages.data ?? []).filter((message) => message.kind !== 'text').map((message) => message.id);
  const attachments = attachmentMessageIds.length
    ? await client.from('message_attachments').select('message_id,storage_path,mime_type,file_name').in('message_id', attachmentMessageIds)
    : { data: [] };
  const names = new Map(((profiles.data ?? []) as Array<{ id: string; full_name: string; username: string }>).map((profile) => [profile.id, profile]));
  const withPeople = new Set(otherByConversation.values());

  return json({
    conversations: (conversations.data ?? []).map((conversation) => {
      const otherId = otherByConversation.get(conversation.id) ?? null;
      const profile = otherId ? names.get(otherId) : undefined;
      return {
        id: conversation.id,
        updated_at: conversation.updated_at,
        other: otherId ? { id: otherId, name: profile?.full_name ?? 'Yol arkadaşı', username: profile?.username ?? '', relation: linked.get(otherId) ?? null } : null,
        // Ended connections keep their history but become read-only.
        canSend: Boolean(otherId && linked.has(otherId)),
      };
    }),
    messages: messages.data ?? [],
    attachments: attachments.data ?? [],
    contacts: [...linked.entries()].filter(([id]) => !withPeople.has(id)).map(([id, relation]) => ({ id, relation, name: names.get(id)?.full_name ?? 'Yol arkadaşı' })),
  });
}

export async function POST(request: NextRequest) {
  const limited = rateLimit(request, 'messages', 30, 60_000);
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
  if (input.action === 'start') {
    const result = await client.rpc('create_direct_conversation', { _other: input.other_user_id });
    if (result.error) return apiError('Bu kişiyle güvenli konuşma başlatılamadı. Yalnızca aktif hoca/talebe bağlantınızla yazışabilirsiniz.', 403);
    return json({ conversation_id: result.data });
  }
  if (input.action === 'send') {
    const result = await client.rpc('send_direct_message', { _conversation: input.conversation_id, _body: input.body, _kind: 'text' });
    if (result.error) return apiError(result.error.message?.includes('connection ended') ? 'Bağlantı sona erdiği için bu konuşmaya yeni mesaj yazılamaz.' : 'Mesaj gönderilemedi.', 403);
    return json({ message: result.data }, 201);
  }
  if (input.action === 'attach') {
    if (!input.path.startsWith(`${user.id}/`)) return apiError('Dosya size ait değil.', 403);
    const result = await client.rpc('send_direct_attachment', { _conversation: input.conversation_id, _path: input.path, _kind: input.kind, _file_name: input.file_name });
    if (result.error) return apiError(result.error.message?.includes('connection ended') ? 'Bağlantı sona erdiği için bu konuşmaya dosya gönderilemez.' : 'Dosya gönderilemedi.', 403);
    return json({ message: result.data }, 201);
  }
  const result = await client.rpc('mark_conversation_read', { _conversation: input.conversation_id });
  if (result.error) return apiError('Okundu bilgisi güncellenemedi.', 403);
  return json({ updated: result.data });
}
