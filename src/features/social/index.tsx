'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { PRINCIPLE_OPTIONS, PRINCIPLES, principleBySlug } from '@/lib/principles';
import { Bookmark, Flag, Heart, MessageCircle, Trash2, UserX } from 'lucide-react';
import { apiRequest, useWorkspace } from '@/components/providers';
import { MakamHeader } from '@/components/makam';

type Author = { id: string | null; name: string; username: string };
type Post = { id: string; title: string; body: string; type: string; area: string; created_at: string; anonymous: boolean; principle?: string | null; author: Author | null; likes: number; liked: boolean; saved: boolean; own: boolean };
type Comment = { id: string; post_id: string; body: string; created_at: string; author: Author; own: boolean };
type Feed = { posts: Post[]; comments: Comment[]; signedIn: boolean };

const POST_TYPES: Record<'dergah' | 'community', Array<{ value: string; label: string }>> = {
  dergah: [
    { value: 'reflection', label: 'Tefekkür' },
    { value: 'qissa', label: 'Kıssa' },
    { value: 'story', label: 'Hatıra' },
    { value: 'question', label: 'Soru' },
  ],
  community: [
    { value: 'support', label: 'Dertleşme' },
    { value: 'prayer', label: 'Dua isteği' },
    { value: 'question', label: 'Soru' },
    { value: 'text', label: 'Paylaşım' },
  ],
};
const TYPE_LABEL: Record<string, string> = { reflection: 'Tefekkür', qissa: 'Kıssa', story: 'Hatıra', question: 'Soru', support: 'Dertleşme', prayer: 'Dua isteği', text: 'Paylaşım', announcement: 'Duyuru', photo: 'Görsel', audio: 'Ses' };

function relativeTime(value: string) {
  const diff = (Date.now() - new Date(value).getTime()) / 1000;
  if (diff < 60) return 'az önce';
  if (diff < 3600) return `${Math.floor(diff / 60)} dk önce`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} sa önce`;
  if (diff < 7 * 86400) return `${Math.floor(diff / 86400)} gün önce`;
  return new Date(value).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
}

export function SocialPage({ area, embedded = false }: { area: 'dergah' | 'community'; embedded?: boolean }) {
  const { session, loading, notify, confirm, prompt } = useWorkspace();
  const [view, setView] = useState<'feed' | 'saved'>('feed');
  const [feed, setFeed] = useState<Feed>({ posts: [], comments: [], signedIn: false });
  const [loaded, setLoaded] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [type, setType] = useState(POST_TYPES[area][0].value);
  const [anonymous, setAnonymous] = useState(area === 'community');
  const [principle, setPrinciple] = useState('');
  const [filter, setFilter] = useState('');
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [openComments, setOpenComments] = useState<Record<string, boolean>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const next = await apiRequest(`/api/social?area=${area}${view === 'saved' ? '&saved=1' : ''}${filter && view === 'feed' ? `&principle=${filter}` : ''}`, 'GET');
      setFeed(next);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Akış şu anda yüklenemedi.');
    } finally {
      setLoaded(true);
    }
  }, [area, view, filter]);
  useEffect(() => { void load(); }, [load, session.user?.id]);
  useEffect(() => { setType(POST_TYPES[area][0].value); setAnonymous(area === 'community'); setView('feed'); }, [area]);

  async function act(data: Record<string, unknown>, success?: string) {
    try {
      await apiRequest('/api/social', 'POST', data);
      await load();
      if (success) notify(success);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'İşlem yapılamadı.');
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!body.trim()) return;
    setBusy(true);
    try {
      await apiRequest('/api/social', 'POST', { action: 'createPost', title, body, type, area, visibility: 'public', anonymous: area === 'community' && anonymous, principle: principle || null });
      setTitle('');
      setBody('');
      await load();
      notify('Paylaşıldı.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Paylaşım yapılamadı.');
    } finally {
      setBusy(false);
    }
  }

  async function report(targetType: 'post' | 'comment', id: string) {
    const reason = await prompt({ title: 'Şikâyet et', message: 'Neden uygunsuz? Yöneticiler bakacak.', placeholder: 'Kısaca sebep…', confirmLabel: 'Şikâyeti gönder', minLength: 3 });
    if (reason) await act({ action: 'report', target_type: targetType, target_id: id, reason }, 'Yöneticilere iletildi.');
  }
  async function block(author: Author) {
    if (!author.id) return;
    if (await confirm({ title: 'Kişiyi engelle', message: `${author.name} artık sana görünmeyecek. Engeli Profilim'den kaldırabilirsin.`, confirmLabel: 'Engelle', danger: true })) {
      await act({ action: 'block', user_id: author.id, enabled: true }, 'Kişi engellendi.');
    }
  }
  async function removePost(post: Post) {
    if (await confirm({ title: 'Paylaşımı sil', message: 'Bu paylaşım ve altındaki yorumlar kalıcı olarak silinecek.', confirmLabel: 'Sil', danger: true })) {
      await act({ action: 'deletePost', post_id: post.id }, 'Paylaşım silindi.');
    }
  }
  async function removeComment(comment: Comment) {
    if (await confirm({ title: 'Yorumu sil', message: 'Bu yorum kalıcı olarak silinecek.', confirmLabel: 'Sil', danger: true })) {
      await act({ action: 'deleteComment', comment_id: comment.id }, 'Yorum silindi.');
    }
  }

  if (loading) return <section className={embedded ? undefined : 'readable-page'}>{!embedded && <MakamHeader room={area === 'community' ? '/community' : '/dergah'} />}<p className="muted">Yükleniyor…</p></section>;
  const signedIn = Boolean(session.user);
  return <section className={embedded ? undefined : 'readable-page'}>
    {!embedded && <>
      <MakamHeader room={area === 'community' ? '/community' : '/dergah'} />
    </>}
    {!signedIn && <div className="schema-alert">Yazmak için <Link href="/login">giriş yap</Link>.</div>}
    {error && <div className="form-error" role="alert">{error}</div>}

    {signedIn && <div className="chip-row" role="tablist" aria-label="Akış görünümü">
      <button type="button" role="tab" className="chip" aria-selected={view === 'feed'} onClick={() => setView('feed')}>Akış</button>
      <button type="button" role="tab" className="chip" aria-selected={view === 'saved'} onClick={() => setView('saved')}>Kaydettiklerim</button>
    </div>}
    {signedIn && view === 'feed' && <div className="chip-row principle-filter" aria-label="İlkeye göre">
      <button type="button" className="chip" aria-pressed={!filter} onClick={() => setFilter('')}>Hepsi</button>
      {PRINCIPLES.map((p) => <button type="button" key={p.slug} className="chip" aria-pressed={filter === p.slug} onClick={() => setFilter(p.slug)}>{p.name}</button>)}
    </div>}

    {signedIn && view === 'feed' && <form className="card" onSubmit={submit}>
      <div className="chip-row" aria-label="Paylaşım türü">
        {POST_TYPES[area].map((option) => <button type="button" key={option.value} className="chip" aria-pressed={type === option.value} onClick={() => setType(option.value)}>{option.label}</button>)}
      </div>
      {area === 'dergah' && <div className="field"><label htmlFor="post-title">Başlık (isteğe bağlı)</label><input id="post-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} /></div>}
      <div className="field"><label htmlFor="post-body">Gönlünden geçen</label><textarea id="post-body" value={body} onChange={(e) => setBody(e.target.value)} maxLength={5000} required placeholder={area === 'community' ? 'Yükünü paylaş, yalnız değilsin…' : 'Yanlışlıktan değil, yalnızlıktan…'} /></div>
      <div className="field"><label htmlFor="post-principle">İlke</label><select id="post-principle" value={principle} onChange={(e) => setPrinciple(e.target.value)}><option value="">Seçilmedi</option>{PRINCIPLE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></div>
      <div className="row spread">
        {area === 'community' ? <label className="check-label" style={{ margin: 0 }}><input type="checkbox" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} /><span>Adımı gösterme (anonim)</span></label> : <span />}
        <button className="button" disabled={busy || !body.trim()}>{busy ? 'Paylaşılıyor…' : 'Paylaş'}</button>
      </div>
    </form>}

    <div style={{ marginTop: 22 }}>
      {feed.posts.map((post) => {
        const comments = feed.comments.filter((comment) => comment.post_id === post.id);
        const showComments = openComments[post.id] ?? comments.length <= 2;
        return <article className="feed-post" key={post.id}>
          <div className="post-meta">
            <strong>{post.author?.name ?? 'Anonim yol arkadaşı'}</strong>
            {post.author?.username && <span>@{post.author.username}</span>}
            <span>·</span><time dateTime={post.created_at}>{relativeTime(post.created_at)}</time>
            <span className="tag gold">{TYPE_LABEL[post.type] ?? 'Paylaşım'}</span>{post.principle && principleBySlug(post.principle) && <button type="button" className="tag principle-tag" onClick={() => setFilter(post.principle!)}>{principleBySlug(post.principle)!.name}</button>}
            {post.own && <span className="tag">Sizin</span>}
          </div>
          {post.title && <h2>{post.title}</h2>}
          <p>{post.body}</p>
          <div className="post-actions">
            <button type="button" className={post.liked ? 'is-on' : ''} disabled={!signedIn} aria-pressed={post.liked} onClick={() => void act({ action: 'like', post_id: post.id, enabled: !post.liked })}><Heart size={15} fill={post.liked ? 'currentColor' : 'none'} />{post.likes || ''} {post.liked ? 'Beğendin' : 'Beğen'}</button>
            <button type="button" onClick={() => setOpenComments({ ...openComments, [post.id]: !showComments })}><MessageCircle size={15} />{comments.length || ''} Yorum</button>
            {signedIn && <button type="button" className={post.saved ? 'is-on' : ''} aria-pressed={post.saved} onClick={() => void act({ action: 'save', post_id: post.id, enabled: !post.saved }, post.saved ? 'Kayıtlardan çıkarıldı.' : 'Kaydedildi.')}><Bookmark size={15} fill={post.saved ? 'currentColor' : 'none'} />{post.saved ? 'Kaydedildi' : 'Kaydet'}</button>}
            {post.own && <button type="button" onClick={() => void removePost(post)}><Trash2 size={15} />Sil</button>}
            {signedIn && !post.own && <button type="button" onClick={() => void report('post', post.id)}><Flag size={15} />Şikâyet</button>}
            {signedIn && !post.own && post.author?.id && <button type="button" onClick={() => void block(post.author as Author)}><UserX size={15} />Engelle</button>}
          </div>
          {showComments && <div className="comment-list">
            {comments.map((comment) => <div className="comment-item" key={comment.id}>
              <header><strong>{comment.author.name}</strong><span className="row" style={{ gap: 6 }}>
                <time dateTime={comment.created_at}>{relativeTime(comment.created_at)}</time>
                {comment.own && <button type="button" className="text-link" onClick={() => void removeComment(comment)} aria-label="Yorumu sil"><Trash2 size={12} /></button>}
                {signedIn && !comment.own && <button type="button" className="text-link" onClick={() => void report('comment', comment.id)} aria-label="Yorumu şikâyet et"><Flag size={12} /></button>}
              </span></header>
              <div>{comment.body}</div>
            </div>)}
            {signedIn && <form className="comment-form" onSubmit={(e) => { e.preventDefault(); const text = drafts[post.id]?.trim(); if (!text) return; void act({ action: 'comment', post_id: post.id, body: text }); setDrafts({ ...drafts, [post.id]: '' }); }}>
              <input value={drafts[post.id] || ''} onChange={(e) => setDrafts({ ...drafts, [post.id]: e.target.value })} placeholder="Yorum yaz…" maxLength={2000} aria-label="Yorum" />
              <button className="button secondary small">Gönder</button>
            </form>}
          </div>}
        </article>;
      })}
      {!session.user ? <div className="empty-state">Akış üyelere açık. <Link href="/login">Giriş yap</Link></div> : loaded && !feed.posts.length && <div className="empty-state">{view === 'saved' ? 'Kaydettiğin bir şey yok.' : 'İlk sözü sen söyle.'}</div>}
    </div>
  </section>;
}

export function BlockedUsers() {
  const { session, notify } = useWorkspace();
  const [blocked, setBlocked] = useState<Array<{ id: string; name: string; username: string }>>([]);
  const load = useCallback(async () => {
    try { setBlocked((await apiRequest('/api/social?blocked=1', 'GET')).blocked ?? []); } catch { setBlocked([]); }
  }, []);
  useEffect(() => { if (session.user) void load(); }, [session.user, load]);
  if (!session.user) return null;
  return <section className="card profile-action-card">
    <h2>Engellediklerim</h2>
    {blocked.length ? blocked.map((person) => <div className="row spread" key={person.id} style={{ padding: '6px 0' }}>
      <span>{person.name}{person.username && <small className="muted"> @{person.username}</small>}</span>
      <button className="button secondary small" onClick={async () => { try { await apiRequest('/api/social', 'POST', { action: 'block', user_id: person.id, enabled: false }); await load(); notify('Engel kaldırıldı.'); } catch (e) { notify(e instanceof Error ? e.message : 'Engel kaldırılamadı.'); } }}>Engeli kaldır</button>
    </div>) : <p className="muted">Engellediğin kimse yok.</p>}
  </section>;
}
