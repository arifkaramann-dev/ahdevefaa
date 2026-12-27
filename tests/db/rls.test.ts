// Row-level-security scenarios replayed against every migration in PGlite.
// These guard the database rules the API relies on (messaging, letters,
// notifications, moderation, sharing) without needing a live Supabase project.
import { beforeAll, describe, expect, it } from 'vitest';
import path from 'node:path';
import { as, createDb, createUser } from '../db/harness.mjs';
import { contentCreateRow, contentCreateSchema } from '@/lib/content-create';
import { linkAt } from '@/lib/satranc';

type Db = { exec: (sql: string) => Promise<unknown>; query: (sql: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }> };
const MIGRATIONS = path.resolve(__dirname, '../../supabase/migrations');
const ADMIN = '00000000-0000-0000-0000-0000000000ad';
const T = '00000000-0000-0000-0000-0000000000a1';
const S = '00000000-0000-0000-0000-0000000000b1';
const X = '00000000-0000-0000-0000-0000000000c1';
let db: Db;
const q = async (user: string | null, sql: string, params: unknown[] = []) => (await as(db, user, sql, params)).rows as Array<Record<string, any>>;
async function denied(user: string | null, sql: string, params: unknown[] = []) {
  await expect(as(db, user, sql, params)).rejects.toThrow();
}

beforeAll(async () => {
  ({ db } = await createDb(MIGRATIONS));
  for (const [id, u] of [[ADMIN, 'admin'], [T, 'hoca'], [S, 'talebe'], [X, 'yabanci']]) {
    await createUser(db, { id, email: `${u}@x.co`, username: u, fullName: u.toUpperCase() });
  }
  await db.exec(`reset role;
    update public.profiles set gender='erkek';
    update public.roles set role='admin' where user_id='${ADMIN}';
    update public.roles set role='teacher' where user_id='${T}';
    insert into public.teachers(id, display_name, approved) values ('${T}', 'Hoca', true);`);
});

describe('teacher connection and messaging', () => {
  let conversation = '';

  it('notifies the teacher about an application and the student about approval', async () => {
    await q(S, `select public.apply_teacher($1, 'Merhaba')`, [T]);
    expect((await q(T, `select link from public.notifications`))[0]?.link).toBe('/teacher');
    const [app] = await q(T, `select id from public.teacher_applications where status='pending'`);
    await q(T, `select public.decide_teacher_application($1, true)`, [app.id]);
    expect((await q(S, `select role from public.roles`))[0].role).toBe('dervish');
    expect((await q(S, `select title from public.notifications`)).some((n) => String(n.title).includes('onaylandı'))).toBe(true);
  });

  it('lets both members read a conversation without recursive policy errors', async () => {
    [{ create_direct_conversation: conversation }] = await q(T, `select public.create_direct_conversation($1)`, [S]);
    await q(T, `select public.send_direct_message($1, 'Selam', 'text')`, [conversation]);
    expect(await q(S, `select id from public.conversations`)).toHaveLength(1);
    expect(await q(S, `select user_id from public.conversation_members`)).toHaveLength(2);
    expect((await q(S, `select body from public.messages`))[0].body).toBe('Selam');
  });

  it('hides conversations from strangers and blocks unlinked chats', async () => {
    expect(await q(X, `select id from public.conversations`)).toHaveLength(0);
    expect(await q(X, `select id from public.messages`)).toHaveLength(0);
    await denied(X, `select public.create_direct_conversation($1)`, [S]);
  });

  it('prevents editing the other side\'s messages', async () => {
    await denied(S, `update public.messages set body='hacked'`);
  });

  it('respects notification preferences', async () => {
    await db.exec(`reset role; update public.profiles set notification_preferences='{"message": false}' where id='${S}'`);
    const before = (await q(S, `select id from public.notifications`)).length;
    await q(T, `select public.send_direct_message($1, 'Sessiz', 'text')`, [conversation]);
    expect(await q(S, `select id from public.notifications`)).toHaveLength(before);
    await db.exec(`reset role; update public.profiles set notification_preferences='{}' where id='${S}'`);
  });

  it('shares attachments only with conversation members', async () => {
    const path = `${T}/note.pdf`;
    await q(T, `insert into public.media_files(owner_id, path, mime_type, size_bytes) values ($1, $2, 'application/pdf', 10)`, [T, path]);
    await q(T, `select public.send_direct_attachment($1, $2, 'file', 'Ders notu.pdf')`, [conversation, path]);
    expect((await q(S, `select private.can_read_media($1) as ok`, [path]))[0].ok).toBe(true);
    expect((await q(X, `select private.can_read_media($1) as ok`, [path]))[0].ok).toBe(false);
    await db.exec(`reset role; insert into public.media_files(owner_id, path, mime_type, size_bytes) values ('${X}', '${X}/other.pdf', 'application/pdf', 10)`);
    await denied(S, `select public.send_direct_attachment($1, $2, 'file', 'x')`, [conversation, `${X}/other.pdf`]);
  });

  it('notifies the student when an assignment is created', async () => {
    await q(T, `insert into public.assignments(teacher_id, student_id, title) values ($1, $2, 'Yasin oku')`, [T, S]);
    expect((await q(S, `select body from public.notifications where kind='assignment'`))[0]?.body).toContain('Yasin');
    await denied(S, `insert into public.notifications(user_id, kind, title) values ($1, 'x', 'x')`, [X]);
  });

  it('shows shared dreams to the teacher only after permission', async () => {
    await q(S, `insert into public.dreams(user_id, title, narrative, date) values ($1, 'R', 'n', current_date)`, [S]);
    expect(await q(T, `select id from public.dreams`)).toHaveLength(0);
    await q(S, `insert into public.privacy_permissions(owner_id, teacher_id, module) values ($1, $2, 'dreams')`, [S, T]);
    expect(await q(T, `select id from public.dreams`)).toHaveLength(1);
  });
});

describe('letters', () => {
  it('allows letters to yourself and to an active connection only', async () => {
    await q(S, `insert into public.letters(sender_id, recipient_id, body, status) values ($1, $1, 'kendime', 'sent')`, [S]);
    await q(S, `insert into public.letters(sender_id, recipient_id, body, status) values ($1, $2, 'hocama', 'sent')`, [S, T]);
    await denied(S, `insert into public.letters(sender_id, recipient_id, body, status) values ($1, $2, 'spam', 'sent')`, [S, X]);
  });
  it('keeps future letters hidden from the recipient', async () => {
    await q(T, `insert into public.letters(sender_id, recipient_id, body, status, deliver_at) values ($1, $2, 'gelecek', 'sent', now() + interval '2 days')`, [T, S]);
    await q(T, `insert into public.letters(sender_id, recipient_id, body, status, deliver_at) values ($1, $2, 'simdi', 'sent', now() - interval '1 minute')`, [T, S]);
    const visible = await q(S, `select body from public.letters where sender_id=$1`, [T]);
    expect(visible.map((row) => row.body)).toEqual(['simdi']);
  });
  it('lets senders archive but not rewrite sent letters', async () => {
    await denied(S, `update public.letters set body='changed'`);
    await q(S, `update public.letters set archived_at=now() where sender_id=$1`, [S]);
    const deleted = await q(T, `delete from public.letters where status='sent' returning id`);
    expect(deleted).toHaveLength(0);
  });
});

describe('community and content', () => {
  let postId = '';
  it('gives anonymous visitors public like counts', async () => {
    [{ create_post: { id: postId } }] = await q(S, `select public.create_post('{"body":"Merhaba","area":"dergah","visibility":"public"}'::jsonb)`);
    await q(T, `insert into public.likes(post_id, user_id) values ($1, $2) on conflict (post_id, user_id) do nothing`, [postId, T]);
    await q(X, `insert into public.likes(post_id, user_id) values ($1, $2) on conflict (post_id, user_id) do nothing`, [postId, X]);
    expect(Number((await q(null, `select likes from public.post_like_counts(array[$1]::uuid[])`, [postId]))[0].likes)).toBe(2);
  });
  it('supports saves and blocks for the signed-in user', async () => {
    await q(X, `insert into public.post_saves(post_id, user_id) values ($1, $2) on conflict (user_id, post_id) do nothing`, [postId, X]);
    await q(X, `insert into public.user_blocks(blocker_id, blocked_id) values ($1, $2) on conflict do nothing`, [X, S]);
    expect(await q(X, `select blocked_id from public.user_blocks`)).toHaveLength(1);
  });
  it('notifies the owner of an anonymous post about comments', async () => {
    const [{ create_post: post }] = await q(S, `select public.create_post('{"body":"Dua","area":"community","visibility":"public","anonymous":true}'::jsonb)`);
    await q(X, `insert into public.comments(post_id, author_id, body) values ($1, $2, 'Amin')`, [post.id, X]);
    expect((await q(S, `select link from public.notifications where kind='comment'`))[0]?.link).toBe('/community');
  });
  it('lets approved teachers publish lessons but not dervishes', async () => {
    await q(T, `insert into public.lessons(teacher_id, title, body, is_published) values ($1, 'Edep', 'Metin', true)`, [T]);
    expect(await q(null, `select title from public.lessons`)).toHaveLength(1);
    await denied(S, `insert into public.lessons(teacher_id, title) values ($1, 'x')`, [S]);
    await q(T, `insert into public.lessons(teacher_id, title, is_published, video_id, featured_on) values ($1, 'Sabah sohbeti', true, 'dQw4w9WgXcQ', current_date)`, [T]);
    expect((await q(null, `select video_id from public.lessons where video_id is not null`))[0].video_id).toBe('dQw4w9WgXcQ');
    await denied(T, `insert into public.lessons(teacher_id, title, video_id) values ($1, 'x', 'javascript:alert(1)')`, [T]);
    // Sohbet ↔ Güne başlarken taşıma: yalnızca yazar (veya yönetici) güne atamayı değiştirir.
    await q(S, `update public.lessons set featured_on = null where title = 'Sabah sohbeti'`);
    expect((await q(null, `select featured_on from public.lessons where title = 'Sabah sohbeti'`))[0].featured_on).not.toBeNull();
    await q(T, `update public.lessons set featured_on = null where title = 'Sabah sohbeti'`);
    expect((await q(null, `select featured_on from public.lessons where title = 'Sabah sohbeti'`))[0].featured_on).toBeNull();
  });
  it('announces a published hymn once and never a draft', async () => {
    const [h] = await q(T, `insert into public.hymns(owner_id, title, lyrics, is_published) values ($1, 'Bildirim ilahisi', 'Güfte', false) returning id`, [T]);
    const seen = () => q(S, `select link from public.notifications where title = 'Yeni ilahi: Bildirim ilahisi'`);
    expect(await seen()).toHaveLength(0);
    await q(T, `update public.hymns set is_published = true where id = $1`, [h.id]);
    expect(await seen()).toEqual([{ link: '/ilahiler' }]);
    await q(T, `update public.hymns set is_published = false where id = $1`, [h.id]);
    await q(T, `update public.hymns set is_published = true where id = $1`, [h.id]);
    expect(await seen()).toHaveLength(1);
    await q(T, `delete from public.hymns where id = $1`, [h.id]);
  });

  it('lets teachers and admins add hymns; others only read published ones', async () => {
    await q(T, `insert into public.hymns(owner_id, title, lyrics, video_id) values ($1, 'Dertli dolap', 'Dolap niçin inilersin', 'dQw4w9WgXcQ')`, [T]);
    await q(ADMIN, `insert into public.hymns(owner_id, title, lyrics, is_published) values ($1, 'Taslak ilahi', 'Güfte', false)`, [ADMIN]);
    await denied(S, `insert into public.hymns(owner_id, title, lyrics) values ($1, 'x', 'y')`, [S]);
    await denied(T, `insert into public.hymns(owner_id, title) values ($1, 'Boş')`, [T]);
    await denied(T, `insert into public.hymns(owner_id, title, video_id) values ($1, 'x', 'javascript:alert(1)')`, [T]);
    expect((await q(null, `select title from public.hymns`)).map((r) => r.title)).toEqual(['Dertli dolap']);
    expect(await q(ADMIN, `select title from public.hymns`)).toHaveLength(2);
    await q(S, `update public.hymns set title = 'x'`);
    await q(S, `delete from public.hymns`);
    expect((await q(null, `select title from public.hymns`))[0].title).toBe('Dertli dolap');
  });
  it('lets admins create events with public registration counts', async () => {
    const [{ id }] = await q(ADMIN, `insert into public.events(created_by, title, starts_at, is_published, audience) values ($1, 'Sohbet', now() + interval '1 day', true, 'erkek') returning id`, [ADMIN]);
    await q(S, `insert into public.event_registrations(event_id, user_id) values ($1, $2) on conflict do nothing`, [id, S]);
    expect(Number((await q(null, `select registrations from public.event_registration_counts(array[$1]::uuid[])`, [id]))[0].registrations)).toBe(1);
  });
  it('resolves reports through the admin queue only', async () => {
    await q(X, `insert into public.reports(reporter_id, target_type, target_id, reason) values ($1, 'post', $2, 'uygunsuz')`, [X, postId]);
    expect(await q(S, `select * from public.admin_report_queue()`)).toHaveLength(0);
    const queue = await q(ADMIN, `select id, target_excerpt from public.admin_report_queue()`);
    expect(queue[0].target_excerpt).toBe('Merhaba');
    await q(ADMIN, `select public.admin_resolve_report($1, 'resolved', true)`, [queue[0].id]);
    expect(await q(null, `select id from public.posts where id=$1`, [postId])).toHaveLength(0);
  });
});

describe('ending a connection', () => {
  it('removes permissions, notifies the other side and freezes the conversation', async () => {
    await q(S, `select public.end_teacher_connection($1)`, [T]);
    expect(await q(S, `select id from public.privacy_permissions`)).toHaveLength(0);
    expect((await q(T, `select title from public.notifications where title like 'Rehberlik%'`)).length).toBeGreaterThan(0);
    expect((await q(S, `select id from public.messages`)).length).toBeGreaterThan(0);
    const [conversation] = await q(S, `select id from public.conversations`);
    await denied(T, `select public.send_direct_message($1, 'Hâlâ orada mısın?', 'text')`, [conversation.id]);
  });
  it('keeps approved teachers from resetting their request', async () => {
    await denied(T, `select public.apply_as_teacher('tekrar')`);
  });
});

describe('friendships', () => {
  let conversation = '';
  it('requires an accepted request before two members can message', async () => {
    await denied(X, `select public.create_direct_conversation($1)`, [ADMIN]);
    const [{ send_friend_request: request }] = await q(X, `select public.send_friend_request($1)`, [ADMIN]);
    expect(request.status).toBe('pending');
    expect((await q(ADMIN, `select kind from public.notifications where kind='friend'`))).toHaveLength(1);
    await denied(X, `select public.respond_friend_request($1, true)`, [request.id]);
    await q(ADMIN, `select public.respond_friend_request($1, true)`, [request.id]);
    [{ create_direct_conversation: conversation }] = await q(X, `select public.create_direct_conversation($1)`, [ADMIN]);
    await q(X, `select public.send_direct_message($1, 'Selamün aleyküm', 'text')`, [conversation]);
  });
  it('sends one unread notification per conversation and clears it on read', async () => {
    await q(X, `select public.send_direct_message($1, 'Nasılsın?', 'text')`, [conversation]);
    const link = `/messages?c=${conversation}`;
    expect(await q(ADMIN, `select id from public.notifications where link=$1 and read_at is null`, [link])).toHaveLength(1);
    // A later message refreshes the same notification so the phone is notified again.
    await db.exec(`reset role; update public.notifications set push_sent_at = now() - interval '5 minutes' where link = '${link}'`);
    await q(X, `select public.send_direct_message($1, 'Bir şey daha', 'text')`, [conversation]);
    const refreshed = await q(ADMIN, `select push_sent_at from public.notifications where link=$1 and read_at is null`, [link]);
    expect(refreshed).toHaveLength(1);
    expect(refreshed[0].push_sent_at).toBeNull();
    await q(ADMIN, `select public.mark_conversation_read($1)`, [conversation]);
    expect(await q(ADMIN, `select id from public.notifications where link=$1 and read_at is null`, [link])).toHaveLength(0);
    expect((await q(ADMIN, `select last_read_at from public.conversation_reads where conversation_id=$1`, [conversation]))).toHaveLength(1);
  });
  it('refuses requests across a block', async () => {
    await denied(S, `select public.send_friend_request($1)`, [X]);
  });
  it('freezes the conversation when the friendship is removed', async () => {
    await q(ADMIN, `select public.remove_friend($1)`, [X]);
    await denied(X, `select public.send_direct_message($1, 'Orada mısın?', 'text')`, [conversation]);
    expect((await q(X, `select id from public.messages where conversation_id=$1`, [conversation])).length).toBe(3);
  });
});

describe('dervishes of the same teacher and circles', () => {
  const Y = '00000000-0000-0000-0000-0000000000d1';
  const Z = '00000000-0000-0000-0000-0000000000e1';
  let circle = '';
  beforeAll(async () => {
    for (const [id, u] of [[Y, 'yusuf'], [Z, 'zeynep']]) {
      await createUser(db, { id, email: `${u}@x.co`, username: u, fullName: u });
      await db.exec(`reset role; update public.profiles set gender='erkek' where id='${id}'`);
      await q(id, `select public.apply_teacher($1, '')`, [T]);
    }
    for (const app of await q(T, `select id from public.teacher_applications where status='pending'`)) {
      await q(T, `select public.decide_teacher_application($1, true)`, [app.id]);
    }
  });
  it('lets fellow dervishes message without a friendship', async () => {
    const contacts = await q(Y, `select id, relation from public.my_contacts()`);
    expect(contacts).toEqual(expect.arrayContaining([{ id: T, relation: 'hoca' }, { id: Z, relation: 'yoldas' }]));
    const [{ create_direct_conversation: id }] = await q(Y, `select public.create_direct_conversation($1)`, [Z]);
    await q(Y, `select public.send_direct_message($1, 'Kardeşim selam', 'text')`, [id]);
  });
  it('lets a teacher open a circle with dervishes, but not with strangers', async () => {
    await denied(T, `select public.create_group_conversation('Sabah halkası', array[$1, $2]::uuid[])`, [Y, X]);
    [{ create_group_conversation: circle }] = await q(T, `select public.create_group_conversation('Sabah halkası', array[$1, $2]::uuid[])`, [Y, Z]);
    await q(Y, `select public.send_direct_message($1, 'Aleyküm selam', 'text')`, [circle]);
    expect((await q(Z, `select body from public.messages where conversation_id=$1`, [circle]))[0].body).toBe('Aleyküm selam');
    expect(await q(X, `select id from public.messages where conversation_id=$1`, [circle])).toHaveLength(0);
    // Group messages do not set the shared read_at column.
    await q(Z, `select public.mark_conversation_read($1)`, [circle]);
    expect((await q(Y, `select read_at from public.messages where conversation_id=$1`, [circle]))[0].read_at).toBeNull();
  });
  it('restricts management to the owner and hands ownership over on leave', async () => {
    await denied(Y, `select public.rename_group($1, 'Benim halkam')`, [circle]);
    await denied(Y, `select public.remove_group_member($1, $2)`, [circle, Z]);
    await q(T, `select public.rename_group($1, 'Seher halkası')`, [circle]);
    await q(T, `select public.leave_group($1)`, [circle]);
    const owners = await q(Y, `select user_id from public.conversation_members where conversation_id=$1 and member_role='owner'`, [circle]);
    expect(owners).toHaveLength(1);
    await q(Y, `select public.leave_group($1)`, [circle]);
    await q(Z, `select public.leave_group($1)`, [circle]);
    await db.exec('reset role');
    expect((await db.query(`select id from public.conversations where id=$1`, [circle])).rows).toHaveLength(0);
  });
});

describe('mektep', () => {
  const HASH = 'a'.repeat(64);

  it('lets only admins and approved teachers publish lessons', async () => {
    await denied(S, `select public.mektep_review('ders-01', $1, true, '')`, [HASH]);
    await denied(null, `select public.mektep_review('ders-01', $1, true, '')`, [HASH]);
    await q(T, `select public.mektep_review('ders-01', $1, true, 'Kaynaklar kontrol edildi')`, [HASH]);
    await q(ADMIN, `select public.mektep_review('ders-02', $1, false, '')`, [HASH]);
    expect((await q(null, `select lesson_slug, status from public.mektep_reviews order by lesson_slug`)).map((r) => `${r.lesson_slug}:${r.status}`)).toEqual(['ders-01:published', 'ders-02:withdrawn']);
    expect((await q(S, `select public.is_mektep_reviewer()`))[0].is_mektep_reviewer).toBe(false);
    expect((await q(T, `select public.is_mektep_reviewer()`))[0].is_mektep_reviewer).toBe(true);
    await denied(S, `insert into public.mektep_reviews(lesson_slug, content_hash, status) values ('ders-03', $1, 'published')`, [HASH]);
  });

  it('keeps progress and answers private to their owner', async () => {
    await q(S, `select public.mektep_mark('ders-01', 'read', true)`);
    await q(S, `select public.mektep_mark('ders-01', 'practiced', true)`);
    await q(S, `select public.mektep_mark('ders-01', 'practiced', false)`);
    const [row] = await q(S, `select read_at, assessed_at, practiced_at from public.mektep_progress where lesson_slug='ders-01'`);
    expect(row.read_at).not.toBeNull();
    expect(row.assessed_at).toBeNull();
    expect(row.practiced_at).toBeNull();

    await q(S, `select public.mektep_save_answer('ders-01', 'm1', 'Özel cevabım')`);
    await q(S, `select public.mektep_save_answer('ders-01', 'm1', 'Güncel cevabım')`);
    expect((await q(S, `select body from public.mektep_answers`)).map((r) => r.body)).toEqual(['Güncel cevabım']);
    // Neither the admin nor the teacher can read a member's answers or progress.
    expect(await q(ADMIN, `select * from public.mektep_answers`)).toHaveLength(0);
    expect(await q(T, `select * from public.mektep_answers`)).toHaveLength(0);
    expect(await q(T, `select * from public.mektep_progress`)).toHaveLength(0);
    await denied(S, `insert into public.mektep_answers(user_id, lesson_slug, question_key, body) values ($1, 'ders-01', 'm2', 'x')`, [S]);
    await denied(S, `select public.mektep_save_answer('ders-01', 'x1', 'geçersiz')`);
    await denied(S, `select public.mektep_mark('ders-01', 'score', true)`);
    await q(S, `select public.mektep_save_answer('ders-01', 'm1', '   ')`);
    expect(await q(S, `select * from public.mektep_answers`)).toHaveLength(0);
  });
});

describe('phone notifications, announcements and blessed days', () => {
  const SECRET = 'x'.repeat(48);
  const ENDPOINT = 'https://push.example.com/send/abc';

  it('keeps device subscriptions private and only reachable with the dispatch secret', async () => {
    await db.exec(`reset role; insert into private.push_config(id, secret_hash) values (1, encode(sha256(convert_to('${SECRET}', 'UTF8')), 'hex'));`);
    await q(S, `select public.push_subscribe($1, $2, $3)`, [ENDPOINT, 'p'.repeat(40), 'a'.repeat(16)]);
    expect(await q(S, `select endpoint from public.push_subscriptions`)).toHaveLength(1);
    expect(await q(ADMIN, `select endpoint from public.push_subscriptions`)).toHaveLength(0);
    await denied(null, `select public.push_subscribe($1, $2, $3)`, [ENDPOINT + 'x', 'p'.repeat(40), 'a'.repeat(16)]);
    await denied(S, `insert into public.push_subscriptions(endpoint, user_id, p256dh, auth) values ($1, $2, $3, $4)`, [ENDPOINT + 'y', S, 'p'.repeat(40), 'a'.repeat(16)]);
    await denied(null, `select public.push_run('wrong-secret-wrong-secret-wrong-secret')`);
    await denied(S, `select public.push_run('wrong-secret-wrong-secret-wrong-secret')`);
  });

  it('delivers each new notification once, to subscribed devices only', async () => {
    await q(null, `select public.push_run($1)`, [SECRET]); // drain earlier notifications
    await q(S, `select public.push_test()`);
    const [{ push_run: first }] = await q(null, `select public.push_run($1)`, [SECRET]);
    expect(first).toHaveLength(1);
    expect(first[0]).toMatchObject({ endpoint: ENDPOINT, title: 'Bildirimler açık', link: '/notifications' });
    const [{ push_run: second }] = await q(null, `select public.push_run($1)`, [SECRET]);
    expect(second).toHaveLength(0);
    await q(null, `select public.push_remove_endpoint($1, $2)`, [SECRET, ENDPOINT]);
    expect(await q(S, `select endpoint from public.push_subscriptions`)).toHaveLength(0);
  });

  it('lets only admins broadcast, and respects members who turned announcements off', async () => {
    await denied(S, `select public.admin_broadcast('Duyuru', 'Metin', '')`);
    await q(X, `update public.profiles set notification_preferences = '{"announcement": false}' where id = $1`, [X]);
    const [{ admin_broadcast: count }] = await q(ADMIN, `select public.admin_broadcast('Cuma sohbeti', 'Akşam 21.00', '')`);
    expect(count).toBeGreaterThanOrEqual(4);
    expect(await q(S, `select title from public.notifications where kind = 'announcement'`)).toHaveLength(1);
    expect(await q(X, `select title from public.notifications where kind = 'announcement'`)).toHaveLength(0);
    await denied(ADMIN, `select public.admin_broadcast('Duyuru', 'Metin', 'https://evil.example')`);
  });

  it('sends a due greeting once and keeps the list admin-only', async () => {
    await denied(S, `select public.admin_save_special_day(null, current_date, 'morning', 'Deneme', 'Mesaj', true)`);
    await q(ADMIN, `select public.admin_save_special_day(null, (now() at time zone 'Europe/Istanbul')::date, 'morning', 'Bayram', 'Bayramınız mübarek olsun', true)`);
    expect(await q(S, `select * from public.special_days`)).toHaveLength(0);
    expect(await q(ADMIN, `select * from public.special_days`)).toHaveLength(1);
    const morning = Number((await q(null, `select extract(hour from now() at time zone 'Europe/Istanbul') as h`))[0].h) >= 7;
    await q(null, `select public.push_run($1)`, [SECRET]);
    await q(null, `select public.push_run($1)`, [SECRET]);
    expect(await q(S, `select title from public.notifications where kind = 'special_day'`)).toHaveLength(morning ? 1 : 0);
  });

  it('notifies members when a sohbet is published, except its author', async () => {
    await q(T, `insert into public.lessons(teacher_id, title, body, is_published) values ($1, 'Sabır üzerine', 'Metin', true)`, [T]);
    expect((await q(S, `select title from public.notifications where kind = 'lesson'`)).map((r) => r.title)).toContain('Yeni sohbet: Sabır üzerine');
    expect(await q(T, `select title from public.notifications where kind = 'lesson' and title like 'Yeni sohbet%'`)).toHaveLength(0);
    await q(T, `insert into public.lessons(teacher_id, title, is_published, video_id, featured_on) values ($1, 'Sabah nefesi', true, 'dQw4w9WgXcQ', '2027-01-01')`, [T]);
    const links = Object.fromEntries((await q(S, `select title, link from public.notifications where kind = 'lesson'`)).map((row) => [row.title, row.link]));
    expect(links['Yeni sohbet: Sabır üzerine']).toBe('/conversations');
    expect(links['Yeni sohbet: Sabah nefesi']).toBe('/conversations?tur=sabah');
    // Yayından kaldırıp yeniden yayımlamak ikinci bildirim göndermez; taslak ilk yayımlandığında gider.
    const count = async (title: string) => (await q(S, `select id from public.notifications where title = $1`, [title])).length;
    await q(T, `update public.lessons set is_published = false where title = 'Sabah nefesi'`);
    await q(T, `update public.lessons set is_published = true where title = 'Sabah nefesi'`);
    expect(await count('Yeni sohbet: Sabah nefesi')).toBe(1);
    await q(T, `insert into public.lessons(teacher_id, title, is_published) values ($1, 'Bekleyen taslak', false)`, [T]);
    expect(await count('Yeni sohbet: Bekleyen taslak')).toBe(0);
    await q(T, `update public.lessons set is_published = true where title = 'Bekleyen taslak'`);
    expect(await count('Yeni sohbet: Bekleyen taslak')).toBe(1);
  });
});

describe('presence', () => {
  const Y = '00000000-0000-0000-0000-0000000000d1';
  const Z = '00000000-0000-0000-0000-0000000000e1';
  const online = async (user: string) => (await q(user, `select id from public.online_contacts()`)).map((r) => r.id);
  it('shows online status only to people one can message', async () => {
    for (const id of [Y, Z, X]) await q(id, `select public.touch_presence()`);
    // Y and Z are fellow dervishes of the same teacher; X is a stranger to them.
    expect(await online(Y)).toContain(Z);
    expect(await online(Z)).toContain(Y);
    expect(await online(X)).not.toContain(Y);
    expect(await online(Y)).not.toContain(X);
  });
  it('lets a member hide their status and keeps rows private', async () => {
    await q(Z, `select public.set_presence_visibility(false)`);
    expect(await online(Y)).not.toContain(Z);
    await q(Z, `select public.set_presence_visibility(true)`);
    expect(await online(Y)).toContain(Z);
    expect(await q(Y, `select * from public.member_presence`)).toHaveLength(1);
    await denied(Y, `update public.member_presence set last_seen_at = now()`);
    await denied(null, `select public.touch_presence()`);
  });
  it('drops members not seen for five minutes', async () => {
    await db.exec(`reset role; update public.member_presence set last_seen_at = now() - interval '10 minutes' where user_id = '${Z}'`);
    expect(await online(Y)).not.toContain(Z);
  });
});

describe('planner categories', () => {
  it('gives every member five default categories, visible only to them', async () => {
    const own = await q(S, `select name from public.routine_categories order by position`);
    expect(own.map((row) => row.name)).toEqual(['İbadet', 'İlim', 'İş', 'Ev ve aile', 'Sağlık']);
    const others = await q(X, `select user_id from public.routine_categories`);
    expect(others.every((row) => row.user_id === X)).toBe(true);
  });

  it('lets a member rename, add and delete their own categories', async () => {
    await q(S, `update public.routine_categories set name = 'Mesai' where name = 'İş'`);
    await q(S, `insert into public.routine_categories(user_id, name, tone) values ($1, 'Okuma', 'gold')`, [S]);
    expect((await q(S, `select name from public.routine_categories`)).map((row) => row.name)).toEqual(expect.arrayContaining(['Mesai', 'Okuma']));
    await denied(S, `insert into public.routine_categories(user_id, name) values ($1, 'Başkasının')`, [X]);
    expect(await q(X, `update public.routine_categories set name = 'x' where user_id = '${S}' returning id`)).toHaveLength(0);
  });

  it('refuses to attach a routine to someone else\'s category', async () => {
    const [foreign] = await q(X, `select id from public.routine_categories limit 1`);
    await denied(S, `insert into public.routines(user_id, title, start_date, category_id) values ($1, 'Deneme', current_date, $2)`, [S, foreign.id]);
  });

  it('keeps routines when their category is deleted', async () => {
    const [category] = await q(S, `select id from public.routine_categories where name = 'Okuma'`);
    const [routine] = await q(S, `insert into public.routines(user_id, title, start_date, category_id) values ($1, 'Kitap', current_date, $2) returning id`, [S, category.id]);
    await q(S, `delete from public.routine_categories where id = $1`, [category.id]);
    const [after] = await q(S, `select category_id from public.routines where id = $1`, [routine.id]);
    expect(after.category_id).toBeNull();
  });
});

describe('routine templates', () => {
  it('shows the shared list to everyone and personal templates only to their owner', async () => {
    expect((await q(S, `select id from public.routine_templates where owner_id is null`)).length).toBe(27);
    await q(S, `insert into public.routine_templates(owner_id, kind, title) values ($1, 'evrad', 'Yâ Latîf')`, [S]);
    expect(await q(S, `select id from public.routine_templates where owner_id = $1`, [S])).toHaveLength(1);
    expect(await q(X, `select id from public.routine_templates where owner_id = $1`, [S])).toHaveLength(0);
    expect(await q(X, `update public.routine_templates set title = 'x' where owner_id = '${S}' returning id`)).toHaveLength(0);
  });

  it('lets only admins change the shared list', async () => {
    await denied(S, `insert into public.routine_templates(owner_id, kind, title) values (null, 'evrad', 'Ortak')`);
    expect(await q(S, `update public.routine_templates set title = 'x' where owner_id is null returning id`)).toHaveLength(0);
    await denied(S, `select public.admin_save_routine_template(null, 'evrad', 'Ortak', '', 'daily', '{}', 'none', 'İbadet')`);
    const [saved] = await q(ADMIN, `select (public.admin_save_routine_template(null, 'evrad', 'Ortak', '', 'daily', '{}', 'none', 'İbadet')).id as id`);
    expect((await q(S, `select title from public.routine_templates where id = $1`, [saved.id]))[0].title).toBe('Ortak');
    await denied(S, `select public.admin_delete_routine_template($1)`, [saved.id]);
    await q(ADMIN, `select public.admin_delete_routine_template($1)`, [saved.id]);
    expect(await q(S, `select id from public.routine_templates where id = $1`, [saved.id])).toHaveLength(0);
  });
});

describe('feedback', () => {
  it('takes notes from anyone and shows them only to admins', async () => {
    await q(null, `select public.submit_feedback('oneri', 'Gece teması biraz daha koyu olsun.', '/', '')`);
    await q(S, `select public.submit_feedback('hata', 'Rüya defteri açılmıyor.', '/dreams', '')`);
    await denied(S, `select public.submit_feedback('baska', 'Geçersiz tür', '', '')`);
    await denied(null, `insert into public.feedback(kind, message) values ('oneri', 'Doğrudan')`);
    expect(await q(S, `select id from public.feedback`)).toHaveLength(0);
    expect(await q(null, `select id from public.feedback`).catch(() => [])).toHaveLength(0);
    const rows = await q(ADMIN, `select kind, user_id from public.feedback order by created_at`);
    expect(rows.map((row) => row.kind)).toEqual(['oneri', 'hata']);
    expect(rows[1].user_id).toBe(S);
    expect((await q(ADMIN, `select count(*)::int as n from public.notifications where user_id = $1 and kind = 'feedback'`, [ADMIN]))[0].n).toBe(2);
    await q(ADMIN, `update public.feedback set status = 'done'`);
    expect(await q(S, `update public.feedback set status = 'new' returning id`)).toHaveLength(0);
  });
});

describe('haremlik-selamlık', () => {
  const K = '00000000-0000-0000-0000-0000000000f1';
  const K2 = '00000000-0000-0000-0000-0000000000f2';
  const N = '00000000-0000-0000-0000-0000000000f3';
  beforeAll(async () => {
    await db.exec('reset role');
    await db.query(`insert into auth.users(id, email, encrypted_password, raw_user_meta_data)
      values ($1, 'k@x.co', 'x', '{"username":"kadin1","full_name":"Kadın","gender":"kadin"}'::jsonb)`, [K]);
    await db.query(`insert into auth.users(id, email, encrypted_password, raw_user_meta_data)
      values ($1, 'k2@x.co', 'x', '{"username":"kadin2","full_name":"Kadın 2","gender":"kadin"}'::jsonb)`, [K2]);
    await createUser(db, { id: N, email: 'n@x.co', username: 'yeniuye', fullName: 'Yeni' });
  });

  it('takes gender at sign-up and lets a member choose it only once', async () => {
    expect((await q(K, `select gender from public.profiles where id = $1`, [K]))[0].gender).toBe('kadin');
    expect((await q(N, `select gender from public.profiles where id = $1`, [N]))[0].gender).toBeNull();
    await denied(N, `select public.set_my_gender('baska')`);
    await denied(N, `update public.profiles set gender = 'erkek' where id = $1`, [N]);
    await q(N, `select public.set_my_gender('kadin')`);
    await denied(N, `select public.set_my_gender('erkek')`);
    await denied(S, `select public.admin_set_gender($1, 'erkek')`, [N]);
    await denied(ADMIN, `select public.admin_set_gender($1, 'erkek')`, [N]);
  });

  it('keeps men and women apart in friendship, search and messaging', async () => {
    await denied(K, `select public.send_friend_request($1)`, [S]);
    await denied(S, `select public.send_friend_request($1)`, [K]);
    expect(await q(K, `select id from public.search_members('talebe')`)).toHaveLength(0);
    expect((await q(K, `select id from public.search_members('kadin2')`))).toHaveLength(1);
    await q(K, `select public.send_friend_request($1)`, [K2]);
    const [request] = await q(K2, `select id from public.friendships where status = 'pending'`);
    await q(K2, `select public.respond_friend_request($1, true)`, [request.id]);
    expect((await q(K, `select relation from public.my_contacts()`)).map((row) => row.relation)).toEqual(['arkadas']);
    await q(K, `select public.create_direct_conversation($1)`, [K2]);
    await denied(K, `select public.create_direct_conversation($1)`, [S]);
    await denied(K, `select public.create_group_conversation('Halka', array[$1, $2]::uuid[])`, [K2, S]);
  });

  it('shows the community feed only to the same side', async () => {
    const [{ create_post: post }] = await q(K, `select public.create_post('{"body":"Hanımlar halkası","area":"dergah","visibility":"public"}'::jsonb)`);
    expect(await q(K2, `select id from public.posts where id = $1`, [post.id])).toHaveLength(1);
    expect(await q(S, `select id from public.posts where id = $1`, [post.id])).toHaveLength(0);
    expect(await q(null, `select id from public.posts where id = $1`, [post.id])).toHaveLength(0);
    await denied(S, `insert into public.comments(post_id, author_id, body) values ($1, $2, 'x')`, [post.id, S]);
    await q(K2, `insert into public.comments(post_id, author_id, body) values ($1, $2, 'Amin')`, [post.id, K2]);
    expect(await q(S, `select id from public.comments where post_id = $1`, [post.id])).toHaveLength(0);
  });

  it('opens post media only to the same side and only from the owner', async () => {
    const mine = `${K}/11111111-1111-1111-1111-111111111111.jpg`;
    const foreign = `${S}/22222222-2222-2222-2222-222222222222.jpg`;
    await q(K, `insert into public.media_files(owner_id, path, mime_type, size_bytes) values ($1, $2, 'image/jpeg', 10)`, [K, mine]);
    await q(S, `insert into public.media_files(owner_id, path, mime_type, size_bytes) values ($1, $2, 'image/jpeg', 10)`, [S, foreign]);
    const create = (data: object) => [`select public.create_post($1::jsonb)`, [JSON.stringify({ area: 'dergah', visibility: 'public', ...data })]] as [string, unknown[]];
    const canRead = async (user: string, path: string) => (await q(user, `select private.can_read_media($1) as ok`, [path]))[0].ok;
    expect(await canRead(K2, mine)).toBe(false);
    const [{ create_post: post }] = await q(K, ...create({ media_paths: [mine], video_id: 'dQw4w9WgXcQ' }));
    expect(await canRead(K2, mine)).toBe(true);
    expect(await canRead(S, mine)).toBe(false);
    expect((await q(K2, `select video_id from public.posts where id = $1`, [post.id]))[0].video_id).toBe('dQw4w9WgXcQ');
    await denied(K, ...create({ media_paths: [foreign] }));
    await denied(K, ...create({ media_paths: [mine], anonymous: true }));
    await denied(K, ...create({ body: ' ' }));
    await denied(K, ...create({ video_id: 'javascript:' }));
    // Yolu sonradan başka birinin dosyasına çevirmek de o dosyayı açmaz.
    await q(K, `update public.posts set media_paths = array[$2] where id = $1`, [post.id, foreign]).catch(() => undefined);
    expect(await canRead(K, foreign)).toBe(false);
  });

  it('lets a member without a gender neither post nor write', async () => {
    const M = '00000000-0000-0000-0000-0000000000f4';
    await createUser(db, { id: M, email: 'm@x.co', username: 'secmemis', fullName: 'Seçmemiş' });
    await denied(M, `select public.create_post('{"body":"x","area":"dergah","visibility":"public"}'::jsonb)`);
    await denied(M, `select public.send_friend_request($1)`, [S]);
    expect(await q(M, `select id from public.posts where side is not null`)).toHaveLength(0);
  });

  it('connects a hoca only with dervishes of the same side', async () => {
    await denied(K, `select public.apply_teacher($1, '')`, [T]);
  });

  it('announces a meeting only to the side it is for', async () => {
    const seen = (user: string, title: string) => q(user, `select id from public.notifications where user_id = $1 and title = $2`, [user, `Yeni buluşma: ${title}`]);
    const add = (title: string, audience: string) => q(ADMIN, `insert into public.events(created_by, title, starts_at, is_published, audience) values ($1, $2, now() + interval '1 day', true, $3)`, [ADMIN, title, audience]);
    await add('Yalnız hanımlar', 'kadin');
    await add('Yalnız beyler', 'erkek');
    await denied(ADMIN, `insert into public.events(created_by, title, starts_at, is_published, audience) values ($1, 'Ortak', now(), true, 'herkes')`, [ADMIN]);
    expect(await seen(K, 'Yalnız hanımlar')).toHaveLength(1);
    expect(await seen(S, 'Yalnız hanımlar')).toHaveLength(0);
    expect(await seen(K, 'Yalnız beyler')).toHaveLength(0);
    expect(await seen(S, 'Yalnız beyler')).toHaveLength(1);
  });

  it('shows a meeting only to the side it is for', async () => {
    const [women] = await q(ADMIN, `insert into public.events(created_by, title, starts_at, is_published, audience) values ($1, 'Hanımlar sohbeti', now() + interval '1 day', true, 'kadin') returning id`, [ADMIN]);
    expect(await q(K, `select id from public.events where id = $1`, [women.id])).toHaveLength(1);
    expect(await q(S, `select id from public.events where id = $1 and created_by <> $2`, [women.id, S])).toHaveLength(0);
    expect(await q(null, `select id from public.events where id = $1`, [women.id])).toHaveLength(0);
    await q(K, `insert into public.event_registrations(event_id, user_id) values ($1, $2)`, [women.id, K]);
    await denied(S, `insert into public.event_registrations(event_id, user_id) values ($1, $2)`, [women.id, S]);
  });

  it('lets an admin see and manage only their own side, admins included', async () => {
    const KA = '00000000-0000-0000-0000-0000000d00f4';
    const U = '00000000-0000-0000-0000-0000000d00f5';
    await db.exec('reset role');
    await db.query(`insert into auth.users(id, email, encrypted_password, raw_user_meta_data)
      values ($1, 'ka@x.co', 'x', '{"username":"hanimyonetici","full_name":"Hanım Yönetici","gender":"kadin"}'::jsonb)`, [KA]);
    await createUser(db, { id: U, email: 'u2@x.co', username: 'secimsiz', fullName: 'Seçmemiş' });
    await db.query(`update public.roles set role = 'admin' where user_id = $1`, [KA]);

    const men = (await q(ADMIN, `select id, gender from public.admin_users('')`));
    expect(men.map((row) => row.id)).toContain(S);
    expect(men.every((row) => row.gender === 'erkek')).toBe(true);
    const women = (await q(KA, `select id, gender from public.admin_users('')`));
    expect(women.map((row) => row.id)).toEqual(expect.arrayContaining([KA, K]));
    expect(women.every((row) => row.gender === 'kadin')).toBe(true);
    expect((await q(ADMIN, `select public.admin_undecided_count() as n`))[0].n).toBeGreaterThan(0);
    expect((await q(S, `select public.admin_undecided_count() as n`))[0].n).toBe(0);

    for (const target of [K, KA, U]) {
      await denied(ADMIN, `select public.admin_set_role($1, 'member')`, [target]);
      await denied(ADMIN, `select public.admin_set_suspension($1, true)`, [target]);
      await denied(ADMIN, `select public.admin_set_gender($1, 'erkek')`, [target]);
    }
    await denied(ADMIN, `select public.admin_set_gender($1, 'kadin')`, [ADMIN]);
    await q(KA, `select public.admin_set_suspension($1, false)`, [K]);

    await db.exec('reset role');
    await db.query(`insert into public.teacher_requests(user_id, bio) values ($1, 'Hanım hoca')`, [K2]);
    expect(await q(ADMIN, `select id from public.teacher_requests where user_id = $1`, [K2])).toHaveLength(0);
    const [request] = await q(KA, `select id from public.teacher_requests where user_id = $1`, [K2]);
    await denied(ADMIN, `select public.approve_teacher($1, false)`, [request.id]);
    await q(KA, `select public.approve_teacher($1, false)`, [request.id]);

    await q(K, `insert into public.reports(reporter_id, target_type, target_id, reason) values ($1, 'user', $2, 'deneme')`, [K, K2]);
    expect(await q(ADMIN, `select id from public.admin_report_queue() where target_id = $1`, [K2])).toHaveLength(0);
    const [report] = await q(KA, `select id from public.admin_report_queue() where target_id = $1`, [K2]);
    await denied(ADMIN, `select public.admin_resolve_report($1, 'dismissed', false)`, [report.id]);
    await q(KA, `select public.admin_resolve_report($1, 'dismissed', false)`, [report.id]);

    const [event] = await q(KA, `insert into public.events(created_by, title, starts_at, is_published, audience) values ($1, 'Yalnız bize', now() + interval '1 day', false, 'kadin') returning id`, [KA]);
    expect(await q(ADMIN, `select id from public.events where id = $1`, [event.id])).toHaveLength(0);
    expect(await q(ADMIN, `delete from public.events where id = $1 returning id`, [event.id])).toHaveLength(0);

    await q(K, `select public.submit_feedback('sikayet', 'Hanımlardan not', '', '')`);
    expect(await q(ADMIN, `select id from public.feedback where message = 'Hanımlardan not'`)).toHaveLength(0);
    expect(await q(ADMIN, `select id from public.notifications where body = 'Hanımlardan not'`)).toHaveLength(0);
    expect(await q(KA, `select id from public.feedback where message = 'Hanımlardan not'`)).toHaveLength(1);

    await db.exec('reset role');
    await db.query(`update public.roles set role = 'admin' where user_id = $1`, [U]);
    expect((await q(U, `select id from public.admin_users('')`)).map((row) => row.id)).toEqual([U]);
    await denied(U, `select public.set_my_gender('kadin')`);
    await db.exec('reset role');
    await db.query(`update public.roles set role = 'member' where user_id = $1`, [U]);
  });
});

describe('eight principles', () => {
  it('links content to a principle and rejects unknown ones', async () => {
    await q(T, `insert into public.lessons(teacher_id, title, is_published, principle) values ($1, 'Vefa sohbeti', true, 'vefa')`, [T]);
    expect(await q(null, `select id from public.lessons where principle = 'vefa'`)).toHaveLength(1);
    await denied(T, `insert into public.lessons(teacher_id, title, principle) values ($1, 'x', 'baska')`, [T]);
    const [{ create_post: post }] = await q(S, `select public.create_post('{"body":"Edep üzerine","area":"dergah","visibility":"public","principle":"edep"}'::jsonb)`);
    expect(post.principle).toBe('edep');
    await denied(S, `select public.create_post('{"body":"x","area":"dergah","visibility":"public","principle":"baska"}'::jsonb)`);
  });

  it('keeps an ahit private to its owner, sealed letter included', async () => {
    const [letter] = await q(S, `insert into public.letters(sender_id, recipient_id, subject, title, body, deliver_at, status) values ($1, $1, 'Kırk gün', 'Kırk gün', 'Kendime', now() + interval '40 days', 'sent') returning id`, [S]);
    await q(S, `insert into public.ahits(owner_id, principle, title, ends_on, letter_id) values ($1, 'istikamet', 'Kırk gün sabah virdi', current_date + 40, $2)`, [S, letter.id]);
    expect(await q(S, `select id from public.ahits`)).toHaveLength(1);
    expect(await q(T, `select id from public.ahits`)).toHaveLength(0);
    expect(await q(ADMIN, `select id from public.ahits`)).toHaveLength(0);
    await denied(T, `insert into public.ahits(owner_id, principle, title, ends_on) values ($1, 'vefa', 'Başkası adına', current_date + 7)`, [S]);
    await denied(S, `insert into public.ahits(owner_id, principle, title, ends_on) values ($1, 'vefa', 'Çok uzun', current_date + 500)`, [S]);
    expect(await q(T, `update public.ahits set status = 'kept' returning id`)).toHaveLength(0);
    await q(S, `update public.ahits set status = 'kept'`);
  });

  it('runs the hizmet board within the same side', async () => {
    const [{ create_service_post: id }] = await q(S, `select public.create_service_post('istek', 'Taşınmaya yardım', 'Cumartesi')`);
    expect(await q(X, `select id from public.service_posts where id = $1`, [id])).toHaveLength(1);
    expect(await q('00000000-0000-0000-0000-0000000000f1', `select id from public.service_posts where id = $1`, [id])).toHaveLength(0);
    await denied('00000000-0000-0000-0000-0000000000f1', `select public.respond_service_post($1)`, [id]);
    await denied(S, `select public.respond_service_post($1)`, [id]);
    await q(T, `select public.respond_service_post($1)`, [id]);
    expect((await q(S, `select user_id from public.service_responses`))[0].user_id).toBe(T);
    expect((await q(S, `select link from public.notifications where kind = 'service'`))[0].link).toBe('/hizmet-panosu');
    expect(await q(X, `update public.service_posts set status = 'closed' returning id`)).toHaveLength(0);
    await denied(S, `insert into public.service_posts(author_id, kind, title, side) values ($1, 'teklif', 'Doğrudan', 'erkek')`, [S]);
    await q(S, `update public.service_posts set status = 'closed' where id = $1`, [id]);
    expect(await q(X, `select id from public.service_posts where id = $1`, [id])).toHaveLength(0);
  });
});

describe('reminders', () => {
  it('computes the same prayer times as the app', async () => {
    const { prayerTimes } = await import('../../src/lib/prayer-times');
    await db.exec('reset role');
    const rows = (await db.query(`select slot, at from private.prayer_utc(41.01, 28.98, '2026-12-21')`)).rows as Array<{ slot: string; at: Date }>;
    const app = prayerTimes(41.01, 28.98, '2026-12-21');
    for (const row of rows) {
      expect(Math.abs(new Date(row.at).getTime() - app[row.slot as keyof typeof app].getTime())).toBeLessThanOrEqual(60_000);
    }
  });

  it('keeps location private and sends a prayer reminder once', async () => {
    await q(S, `insert into public.reminder_settings(user_id, place, latitude, longitude, prayer_minutes) values ($1, 'İstanbul', 41.01, 28.98, '{"Akşam": 15}')`, [S]);
    expect(await q(T, `select user_id from public.reminder_settings`)).toHaveLength(0);
    expect(await q(ADMIN, `select user_id from public.reminder_settings`)).toHaveLength(0);
    await denied(S, `select private.queue_due_reminders()`);
    await denied(S, `insert into public.reminder_settings(user_id) values ($1)`, [T]);
    await db.exec('reset role');
    const [{ at }] = (await db.query(`select at from private.prayer_utc(41.01, 28.98, '2026-12-21') where slot = 'Akşam'`)).rows as Array<{ at: Date }>;
    const tenBefore = new Date(new Date(at).getTime() - 10 * 60_000).toISOString();
    const thirtyBefore = new Date(new Date(at).getTime() - 30 * 60_000).toISOString();
    expect((await db.query(`select private.queue_due_reminders($1) as n`, [thirtyBefore])).rows[0].n).toBe(0);
    expect((await db.query(`select private.queue_due_reminders($1) as n`, [tenBefore])).rows[0].n).toBe(1);
    expect((await db.query(`select private.queue_due_reminders($1) as n`, [tenBefore])).rows[0].n).toBe(0);
    expect((await q(S, `select title from public.notifications where kind = 'reminder'`))[0].title).toBe('Akşam vakti yaklaşıyor');
  });

  it('reminds a task after its prayer and lets templates cover all five', async () => {
    const [routine] = await q(S, `insert into public.routines(user_id, title, frequency, start_date, anchor_prayer, remind_minutes) values ($1, 'Tesbihat', 'daily', '2027-01-01', 'Akşam', -15) returning id`, [S]);
    await db.exec('reset role');
    const [{ at }] = (await db.query(`select at from private.prayer_utc(41.01, 28.98, '2027-01-05') where slot = 'Akşam'`)).rows as Array<{ at: Date }>;
    const after = (minutes: number) => new Date(new Date(at).getTime() + minutes * 60_000).toISOString();
    expect((await db.query(`select private.queue_due_reminders($1) as n`, [after(5)])).rows[0].n).toBe(0);
    expect((await db.query(`select private.queue_due_reminders($1) as n`, [after(16)])).rows[0].n).toBe(1);
    await q(S, `delete from public.routines where id = $1`, [routine.id]);
    expect((await q(S, `select anchor_prayer from public.routine_templates where title = 'Namaz sonrası tesbihat'`))[0].anchor_prayer).toBe('Beş vakit');
    await denied(S, `insert into public.routines(user_id, title, start_date, anchor_prayer) values ($1, 'x', '2027-01-01', 'Beş vakit')`, [S]);
  });

  it('reminds a task before its time unless it is done or turned off', async () => {
    const [routine] = await q(S, `insert into public.routines(user_id, title, frequency, start_date, scheduled_time, remind_minutes) values ($1, 'Kitap oku', 'daily', '2026-12-01', '21:00', 15) returning id`, [S]);
    await db.exec('reset role');
    const at = '2026-12-21T17:50:00Z'; // 20:50 İstanbul
    expect((await db.query(`select private.queue_due_reminders($1) as n`, [at])).rows[0].n).toBe(1);
    await q(S, `insert into public.routine_logs(user_id, routine_id, date, completed) values ($1, $2, '2026-12-22', true)`, [S, routine.id]);
    await db.exec('reset role');
    expect((await db.query(`select private.queue_due_reminders($1) as n`, ['2026-12-22T17:50:00Z'])).rows[0].n).toBe(0);
    await q(S, `update public.routines set remind_minutes = null where id = $1`, [routine.id]);
    await db.exec('reset role');
    expect((await db.query(`select private.queue_due_reminders($1) as n`, ['2026-12-23T17:50:00Z'])).rows[0].n).toBe(0);
  });
});

describe('prayer reminders in the bell', () => {
  it('disappear after half an hour while other notifications stay', async () => {
    await denied(S, `select private.clear_prayer_reminders()`);
    await db.exec('reset role');
    await db.query(`delete from public.notifications where user_id = $1 and kind = 'reminder'`, [S]);
    await db.query(`insert into public.notifications(user_id, kind, title, body, created_at) values
      ($1, 'reminder', 'Akşam vakti yaklaşıyor', '', now() - interval '40 minutes'),
      ($1, 'reminder', 'Yatsı vakti yaklaşıyor', '', now() - interval '5 minutes'),
      ($1, 'reminder', 'Kitap oku', '', now() - interval '40 minutes')`, [S]);
    await db.query(`select private.clear_prayer_reminders()`);
    const titles = (await q(S, `select title from public.notifications where kind = 'reminder' order by title`)).map((row) => row.title);
    expect(titles).toEqual(['Kitap oku', 'Yatsı vakti yaklaşıyor']);
  });
});

describe('morning video', () => {
  const run = async (at: string | Date) => {
    await db.exec('reset role');
    return (await db.query(`select private.queue_morning_video($1) as n`, [new Date(at).toISOString()])).rows[0].n as number;
  };
  const inbox = (user: string) => q(user, `select title, body, link from public.notifications where kind = 'morning'`);

  it('sends the latest morning video at fajr, once a day, and respects the preference', async () => {
    await denied(S, `select private.queue_morning_video()`);
    await db.exec('reset role');
    await db.query(`update public.lessons set featured_on = null`);
    const fajr = async (day: string, lat = 41.01, lon = 28.98) => {
      await db.exec('reset role');
      return new Date((await db.query(`select at from private.prayer_utc($1, $2, $3) where slot = 'Sabah'`, [lat, lon, day])).rows[0].at as Date).getTime();
    };
    const minutes = 60_000;
    // Sabah videosu yokken bildirim yok.
    expect(await run(new Date(await fajr('2027-03-10') + minutes))).toBe(0);

    const before = (await q(S, `select id from public.notifications where kind = 'lesson'`)).length;
    await q(T, `insert into public.lessons(teacher_id, title, is_published, video_id, featured_on) values
      ($1, 'İlk sabah', true, 'dQw4w9WgXcQ', '2027-03-08'), ($1, 'İkinci sabah', true, 'dQw4w9WgXcQ', '2027-03-11'), ($1, 'Taslak', false, 'dQw4w9WgXcQ', '2027-03-10')`, [T]);
    expect(await q(S, `select id from public.notifications where kind = 'lesson'`)).toHaveLength(before + 2); // sabah videosu da "Yeni sohbet" olarak duyurulur
    await q(X, `update public.profiles set notification_preferences = '{"morning": false}' where id = $1`, [X]);

    const first = await fajr('2027-03-10');
    expect(await run(new Date(first - 5 * minutes))).toBe(0);
    expect(await run(new Date(first + minutes))).toBeGreaterThan(0);
    expect(await run(new Date(first + 2 * minutes))).toBe(0);
    expect(await inbox(S)).toEqual([{ title: 'Hayırlı sabahlar', body: 'Güne başlarken beraber dinleyelim: İlk sabah', link: '/journey' }]);
    expect(await inbox(X)).toHaveLength(0);

    // Ertesi gün yeni video; sonraki gün yenisi yoksa en sonuncusu. Listede tek bildirim kalır.
    for (const day of ['2027-03-11', '2027-03-12']) {
      expect(await run(new Date(await fajr(day) + minutes))).toBeGreaterThan(0);
      const rows = await inbox(S);
      expect(rows).toHaveLength(1);
      expect(rows[0].body).toContain('İkinci sabah');
    }
  });

  it('uses the member location for the time', async () => {
    await q(T, `insert into public.reminder_settings(user_id, place, latitude, longitude) values ($1, 'Van', 38.49, 43.38)
      on conflict (user_id) do update set latitude = excluded.latitude, longitude = excluded.longitude`, [T]);
    await db.exec('reset role');
    const [{ at }] = (await db.query(`select at from private.prayer_utc(38.49, 43.38, '2027-03-20') where slot = 'Sabah'`)).rows as Array<{ at: Date }>;
    await db.query(`delete from public.notifications where kind = 'morning'`);
    expect(await run(new Date(new Date(at).getTime() + 60_000))).toBe(1);
    expect(await inbox(T)).toHaveLength(1);
    expect(await inbox(S)).toHaveLength(0);
  });
});

describe('table grants match what the app writes', () => {
  it('stores every kind of content as its form sends it', async () => {
    const form = { action: 'create', is_published: true, title: 'Formdan gelen', body: 'Kısa not', category: 'Terbiye, Dava adamı', source: 'Bir sohbet (Instagram: @hesap)', principle: 'tezkiye' };
    const sent: Array<[string, Record<string, unknown>]> = [
      ['lessons', { kind: 'lessons', video: '', featured_on: null }],
      ['lessons', { kind: 'lessons', video: '[https://youtu.be/dQw4w9WgXcQ]', featured_on: '2027-05-01' }],
      ['hymns', { kind: 'hymns', video: 'https://youtu.be/dQw4w9WgXcQ', poet: '', performer: '' }],
      ['library_items', { kind: 'library' }],
      ['events', { kind: 'events', location: '', audience: 'erkek', starts_at: '2027-05-01T17:00:00.000Z', ends_at: null }],
    ];
    for (const [table, fields] of sent) {
      const created = contentCreateRow(contentCreateSchema.parse({ ...form, ...fields }), T, true);
      if ('error' in created) throw new Error(created.error);
      const columns = Object.keys(created.row);
      await q(T, `insert into public.${table}(${columns.join(', ')}) values (${columns.map((_, i) => `$${i + 1}`).join(', ')})`, Object.values(created.row));
    }
    for (const [table, count] of [['lessons', 2], ['hymns', 1], ['library_items', 1], ['events', 1]] as const) {
      expect(await q(S, `select id from public.${table} where title = 'Formdan gelen'`)).toHaveLength(count);
    }
    expect((await q(S, `select title, link from public.notifications where title = 'Yeni sohbet: Formdan gelen'`)).map((n) => n.link).sort()).toEqual(['/conversations', '/conversations?tur=sabah']);
  });
  // PostgREST upsert'i gönderilen bütün sütunları günceller; anahtar sütunlar da dahil.
  it('saves a prayer, a wird log and a reflection twice', async () => {
    for (let i = 0; i < 2; i += 1) {
      await q(S, `insert into public.prayer_entries(user_id, date, prayer, completed) values ($1, '2027-02-01', 'Sabah', true)
        on conflict (user_id, date, prayer) do update set user_id = excluded.user_id, date = excluded.date, prayer = excluded.prayer, completed = excluded.completed`, [S]);
    }
    expect(await q(S, `select id from public.prayer_entries where date = '2027-02-01'`)).toHaveLength(1);
    const [wird] = await q(S, `insert into public.wirds(user_id, name, target, start_date, frequency) values ($1, 'Salavat', 100, '2027-02-01', 'daily') returning id`, [S]);
    for (let i = 0; i < 2; i += 1) {
      await q(S, `insert into public.wird_logs(user_id, wird_id, date, amount) values ($1, $2, '2027-02-01', 50)
        on conflict (user_id, wird_id, date) do update set user_id = excluded.user_id, wird_id = excluded.wird_id, date = excluded.date, amount = excluded.amount`, [S, wird.id]);
    }
    await q(S, `update public.self_reflections set user_id = $1 where user_id = $1`, [S]);
    await denied(S, `update public.prayer_entries set user_id = $1 where date = '2027-02-01'`, [T]);
    await denied(S, `update public.wird_logs set user_id = $1 where wird_id = $2`, [T, wird.id]);
  });

  it('gives members the tables they use and visitors none of the private ones', async () => {
    await db.exec('reset role');
    const can = async (role: string, table: string, privilege: string) =>
      (await db.query(`select has_any_column_privilege($1, $2, $3) or has_table_privilege($1, $2, $3) as ok`, [role, `public.${table}`, privilege])).rows[0].ok;
    for (const table of ['post_saves', 'user_blocks', 'letter_archives', 'media_files']) {
      expect(await can('authenticated', table, 'select'), table).toBe(true);
      expect(await can('authenticated', table, 'insert'), table).toBe(true);
      expect(await can('anon', table, 'select'), table).toBe(false);
    }
    await q(S, `insert into public.user_blocks(blocker_id, blocked_id) values ($1, $2) on conflict do nothing`, [S, X]);
    expect(await q(X, `select * from public.user_blocks where blocker_id = $1`, [S])).toHaveLength(0);
    await q(S, `delete from public.user_blocks where blocker_id = $1`, [S]);
    await denied(S, `insert into public.user_blocks(blocker_id, blocked_id) values ($1, $2)`, [X, S]);
  });
});

describe('ariflerin satrancı, uzaktan', () => {
  const A = '00000000-0000-0000-0000-00000000da01';
  const B = '00000000-0000-0000-0000-00000000da02';
  const C = '00000000-0000-0000-0000-00000000da03';
  const W = '00000000-0000-0000-0000-00000000da04';
  type View = Record<string, any>;
  const call = async (user: string, sql: string, params: unknown[]) => Object.values((await q(user, `select ${sql}`, params))[0])[0] as View;
  const bell = (user: string) => q(user, `select title from public.notifications where link like '/satranc%'`);

  beforeAll(async () => {
    for (const [id, u, g] of [[A, 'satranc_a', 'erkek'], [B, 'satranc_b', 'erkek'], [C, 'satranc_c', 'erkek'], [W, 'satranc_w', 'kadin']]) {
      await createUser(db, { id, email: `${u}@x.co`, username: u, fullName: u });
      await db.exec(`reset role; update public.profiles set gender='${g}' where id='${id}'`);
    }
    await db.exec(`reset role; insert into public.friendships(requester_id, addressee_id, status) values ('${A}', '${B}', 'accepted'), ('${A}', '${W}', 'accepted')`);
  });

  it('uses the same arrows and snakes as the board on screen', async () => {
    await db.exec('reset role');
    const { rows } = await db.query(`select n, private.satranc_jump(n) as jump from generate_series(1, 101) n`);
    for (const row of rows) expect(row.jump ?? undefined, String(row.n)).toBe(linkAt(Number(row.n))?.to);
  });

  it('is only for friends on the same side, and closed to everyone else', async () => {
    await denied(A, `select public.satranc_invite($1)`, [C]);
    await denied(A, `select public.satranc_invite($1)`, [W]);
    const game = await call(A, 'public.satranc_invite($1)', [B]);
    expect(game.status).toBe('invited');
    expect((await call(A, 'public.satranc_invite($1)', [B])).id).toBe(game.id);
    expect(await bell(B)).toHaveLength(1);
    await denied(A, `select public.satranc_respond($1, true)`, [game.id]);
    await denied(A, `select public.satranc_play($1, 'roll', 0)`, [game.id]);
    expect(await call(C, 'public.satranc_state($1)', [game.id])).toBeNull();
    expect(await call(C, 'public.satranc_leave($1)', [game.id])).toBe(false);
    await denied(C, `select public.satranc_play($1, 'roll', 0)`, [game.id]);
    await denied(A, `update public.satranc_games set host_at = 101`);
    await denied(null, `select public.satranc_state($1)`, [game.id]);
    expect((await call(B, 'public.satranc_respond($1, true)', [game.id])).status).toBe('active');
    expect(await bell(B)).toHaveLength(0);
  });

  it('plays turn by turn to the end, ignoring double taps', async () => {
    const [first] = await call(A, 'public.my_satranc_games()', []) as unknown as View[];
    let view = first;
    await denied(B, `select public.satranc_play($1, 'roll', $2)`, [view.id, view.moves]);
    await denied(A, `select public.satranc_play($1, 'next', $2)`, [view.id, view.moves]);
    const rolled = await call(A, `public.satranc_play($1, 'roll', $2)`, [view.id, view.moves]);
    expect(rolled.mine).toBe(5 + rolled.dice[0] + rolled.dice[1]);
    const again = await call(A, `public.satranc_play($1, 'roll', $2)`, [view.id, view.moves]);
    expect(again.mine).toBe(rolled.mine);
    view = rolled;
    let who = A; let steps = 0;
    while (view.status === 'active' && steps++ < 3000) {
      if (!view.my_turn) { who = who === A ? B : A; view = await call(who, 'public.satranc_state($1)', [view.id]); expect(view.my_turn).toBe(true); }
      const before = view;
      view = await call(who, 'public.satranc_play($1, $2, $3)', [view.id, !view.open ? 'roll' : view.shown ? 'next' : 'show', view.moves]);
      if (before.open && before.shown && linkAt(before.mine)) expect(view.mine).toBe(linkAt(before.mine)!.to);
    }
    expect([view.status, view.mine, view.theirs]).toEqual(['finished', 101, 101]);
    expect(await call(A, 'public.my_satranc_games()', [])).toHaveLength(0);
  });

  it('rings only the friend who is away, once per game', async () => {
    const game = await call(A, 'public.satranc_invite($1)', [B]);
    let view = await call(B, 'public.satranc_respond($1, true)', [game.id]);
    await db.exec(`reset role; update public.satranc_games set turn = '${A}', host_at = 7, guest_at = 7, card_open = true, card_shown = true`);
    view = await call(A, `public.satranc_play($1, 'next', $2)`, [game.id, view.moves]);
    expect(view.my_turn).toBe(false);
    expect(await bell(B)).toHaveLength(0);
    for (let i = 0; i < 2; i += 1) {
      await db.exec(`reset role; update public.satranc_games set turn = '${A}', card_open = true, card_shown = true, guest_seen = now() - interval '5 minutes'`);
      view = await call(A, `public.satranc_play($1, 'next', $2)`, [game.id, view.moves]);
    }
    expect((await bell(B)).map((n) => n.title)).toEqual(['Sıra sende']);
    await q(A, `select public.remove_friend($1)`, [B]);
    view = await call(B, 'public.satranc_state($1)', [game.id]);
    await denied(B, `select public.satranc_play($1, 'roll', $2)`, [game.id, view.moves]);
    expect(await call(B, 'public.satranc_leave($1)', [game.id])).toBe(true);
    expect(await bell(B)).toHaveLength(0);
  });
});
