'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { PRINCIPLE_OPTIONS, PRINCIPLES, principleBySlug } from '@/lib/principles';
import { Bookmark, Clapperboard, Flag, Heart, ImagePlus, MessageCircle, MoreHorizontal, Play, SendHorizontal, Trash2, UserX, Video, X } from 'lucide-react';
import { apiRequest, useWorkspace } from '@/components/providers';
import { MakamHeader } from '@/components/makam';
import { YoutubePlayer } from '@/components/youtube-player';
import { isVideoPath, mediaUrl, uploadMedia } from './media';
import { Reels, type ReelItem } from './reels';

type Author = { id: string | null; name: string; username: string };
type Post = { id: string; title: string; body: string; type: string; area: string; created_at: string; anonymous: boolean; principle?: string | null; media: string[]; video_id: string | null; author: Author | null; likes: number; liked: boolean; saved: boolean; own: boolean };
type Comment = { id: string; post_id: string; body: string; created_at: string; author: Author; own: boolean };
type Feed = { posts: Post[]; comments: Comment[]; mornings?: Array<{ id: string; title: string; video_id: string; created_at: string }>; signedIn: boolean };
type Picked = { file: File; url: string };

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
  const [composing, setComposing] = useState(false);
  const [picked, setPicked] = useState<Picked[]>([]);
  const [videoLink, setVideoLink] = useState<string | null>(null);
  const [reelStart, setReelStart] = useState<string | null>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const videoInput = useRef<HTMLInputElement>(null);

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

  // Beğeni ve kayıt dokunur dokunmaz görünür; sunucu kabul etmezse geri alınır.
  async function toggle(post: Post, action: 'like' | 'save', enabled: boolean) {
    if (!session.user) return;
    const patch = (on: boolean) => setFeed((current) => ({ ...current, posts: current.posts.map((row) => row.id !== post.id ? row
      : action === 'like' ? { ...row, liked: on, likes: Math.max(0, row.likes + (on === row.liked ? 0 : on ? 1 : -1)) } : { ...row, saved: on }) }));
    patch(enabled);
    try {
      await apiRequest('/api/social', 'POST', { action, post_id: post.id, enabled });
      if (action === 'save' && view === 'saved' && !enabled) await load();
    } catch (e) {
      patch(!enabled);
      notify(e instanceof Error ? e.message : 'İşlem yapılamadı.');
    }
  }

  const hidden = area === 'community' && anonymous;
  function pick(files: FileList | null) {
    const next = [...picked, ...[...(files ?? [])].map((file) => ({ file, url: URL.createObjectURL(file) }))];
    next.slice(4).forEach((item) => URL.revokeObjectURL(item.url));
    if (next.length > 4) notify('En fazla 4 dosya eklenebilir.');
    setPicked(next.slice(0, 4));
  }
  function unpick(index: number) {
    URL.revokeObjectURL(picked[index].url);
    setPicked(picked.filter((_, i) => i !== index));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!body.trim() && !picked.length && !videoLink?.trim()) return;
    setBusy(true);
    setError('');
    try {
      const media: string[] = [];
      if (!hidden) for (const item of picked) media.push(await uploadMedia(item.file));
      await apiRequest('/api/social', 'POST', { action: 'createPost', title, body, type, area, visibility: 'public', anonymous: hidden, principle: principle || null, media_paths: media, video: hidden ? '' : videoLink?.trim() ?? '' });
      picked.forEach((item) => URL.revokeObjectURL(item.url));
      setTitle('');
      setBody('');
      setPicked([]);
      setVideoLink(null);
      setComposing(false);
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

  const reels = useMemo<ReelItem[]>(() => [
    ...feed.posts.filter((post) => post.video_id || post.media.some(isVideoPath)).map((post) => ({
      id: post.id, created_at: post.created_at, youtube: post.video_id, path: post.video_id ? null : post.media.find(isVideoPath)!,
      author: post.author?.name ?? 'Yol arkadaşı', text: post.title || post.body, post: { likes: post.likes, liked: post.liked, saved: post.saved, comments: feed.comments.filter((comment) => comment.post_id === post.id).length },
    })),
    ...(feed.mornings ?? []).map((video) => ({ id: video.id, created_at: video.created_at, youtube: video.video_id, path: null, author: 'Güne başlarken', text: video.title })),
  ].sort((a, b) => b.created_at.localeCompare(a.created_at)), [feed]);

  if (loading) return <section className={embedded ? undefined : 'readable-page'}>{!embedded && <MakamHeader room={area === 'community' ? '/community' : '/dergah'} />}<p className="muted">Yükleniyor…</p></section>;
  const signedIn = Boolean(session.user);
  const initial = (name?: string | null) => (name || 'V').charAt(0).toLocaleUpperCase('tr-TR');
  const openReel = (id: string) => setReelStart(id);
  return <section className={embedded ? 'feed' : 'readable-page feed'}>
    {!embedded && <MakamHeader room={area === 'community' ? '/community' : '/dergah'} />}
    {error && <div className="form-error" role="alert">{error}</div>}

    {signedIn && <div className="feed-tabs" role="tablist" aria-label="Akış görünümü">
      <button type="button" role="tab" aria-selected={view === 'feed'} onClick={() => setView('feed')}>Akış</button>
      <button type="button" role="tab" aria-selected={view === 'saved'} onClick={() => setView('saved')}>Kaydettiklerim</button>
    </div>}

    {signedIn && view === 'feed' && reels.length > 0 && <div className="reel-shelf" aria-label="Kısa videolar">
      {reels.slice(0, 12).map((item) => <button type="button" key={item.id} onClick={() => openReel(item.id)} aria-label={`${item.text || item.author}: izle`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {item.youtube ? <img src={`https://i.ytimg.com/vi/${item.youtube}/hqdefault.jpg`} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <video src={`${mediaUrl(item.path!)}#t=0.1`} preload="metadata" muted playsInline tabIndex={-1} />}
        <Play size={15} fill="currentColor" /><span>{item.text || item.author}</span>
      </button>)}
    </div>}

    {signedIn && view === 'feed' && <form className={`composer${composing ? ' is-open' : ''}`} onSubmit={submit}>
      <span className="feed-avatar" aria-hidden="true">{initial(session.profile?.full_name)}</span>
      <div className="composer-main">
        {composing && area === 'dergah' && <input className="composer-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder="Başlık (isteğe bağlı)" aria-label="Başlık" />}
        <textarea value={body} rows={composing ? 4 : 1} onFocus={() => setComposing(true)} onChange={(e) => setBody(e.target.value)} maxLength={5000} placeholder="Gönlünden ne geçiyor?" aria-label="Paylaşım" />
        {!hidden && picked.length > 0 && <div className="composer-media">{picked.map((item, index) => <div key={item.url}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {item.file.type.startsWith('video/') ? <video src={item.url} muted playsInline /> : <img src={item.url} alt="" />}
          <button type="button" onClick={() => unpick(index)} aria-label="Dosyayı çıkar"><X size={14} /></button>
        </div>)}</div>}
        {!hidden && videoLink !== null && <input value={videoLink} onChange={(e) => setVideoLink(e.target.value)} maxLength={300} placeholder="YouTube ya da Shorts bağlantısı" aria-label="Video bağlantısı" />}
        {composing && <>
          <div className="composer-options">
            <select value={type} onChange={(e) => setType(e.target.value)} aria-label="Paylaşım türü">{POST_TYPES[area].map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select>
            <select value={principle} onChange={(e) => setPrinciple(e.target.value)} aria-label="İlke"><option value="">İlke seç</option>{PRINCIPLE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select>
            {area === 'community' && <label className="check-label"><input type="checkbox" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} /><span>Anonim</span></label>}
          </div>
        </>}
        <div className="composer-bar">
          {!hidden && <>
            <input ref={photoInput} type="file" accept="image/*" multiple hidden onChange={(e) => { pick(e.target.files); e.target.value = ''; setComposing(true); }} />
            <input ref={videoInput} type="file" accept="video/mp4,video/quicktime,video/webm" hidden onChange={(e) => { pick(e.target.files); e.target.value = ''; setComposing(true); }} />
            <button type="button" onClick={() => photoInput.current?.click()} aria-label="Fotoğraf ekle" title="Fotoğraf"><ImagePlus size={20} /></button>
            <button type="button" onClick={() => videoInput.current?.click()} aria-label="Video yükle" title="Video"><Video size={20} /></button>
            <button type="button" onClick={() => { setVideoLink(videoLink === null ? '' : null); setComposing(true); }} aria-pressed={videoLink !== null} aria-label="YouTube bağlantısı ekle" title="YouTube bağlantısı"><Clapperboard size={20} /></button>
          </>}
          <button className="button small" disabled={busy || (!body.trim() && (hidden || (!picked.length && !videoLink?.trim())))}>{busy ? 'Paylaşılıyor…' : 'Paylaş'}</button>
        </div>
      </div>
    </form>}

    {signedIn && view === 'feed' && <div className="chip-row principle-filter" aria-label="İlkeye göre">
      <button type="button" className="chip" aria-pressed={!filter} onClick={() => setFilter('')}>Hepsi</button>
      {PRINCIPLES.map((p) => <button type="button" key={p.slug} className="chip" aria-pressed={filter === p.slug} onClick={() => setFilter(p.slug)}>{p.name}</button>)}
    </div>}

    <div className="feed-list">
      {feed.posts.map((post) => {
        const comments = feed.comments.filter((comment) => comment.post_id === post.id);
        const all = openComments[post.id] ?? false;
        return <article className="feed-post" id={`post-${post.id}`} key={post.id}>
          <header className="post-head">
            <span className="feed-avatar" aria-hidden="true">{initial(post.author?.name ?? 'Anonim')}</span>
            <div><strong>{post.author?.name ?? 'Anonim yol arkadaşı'}</strong>
              <small>{post.author?.username && `@${post.author.username} · `}<time dateTime={post.created_at}>{relativeTime(post.created_at)}</time> · {TYPE_LABEL[post.type] ?? 'Paylaşım'}</small></div>
            {signedIn && <details className="post-menu" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false; }}>
              <summary aria-label="Seçenekler"><MoreHorizontal size={20} /></summary>
              <div>
                {post.own && <button type="button" onClick={() => void removePost(post)}><Trash2 size={15} />Sil</button>}
                {!post.own && <button type="button" onClick={() => void report('post', post.id)}><Flag size={15} />Şikâyet et</button>}
                {!post.own && post.author?.id && <button type="button" onClick={() => void block(post.author as Author)}><UserX size={15} />Engelle</button>}
              </div>
            </details>}
          </header>
          {(post.title || post.body) && <PostText title={post.title} body={post.body} />}
          {post.media.length > 0 && <PostMedia paths={post.media} onLike={() => { if (!post.liked) void toggle(post, 'like', true); }} onWatch={() => openReel(post.id)} />}
          {post.video_id && <YoutubePlayer id={post.video_id} title={post.title || 'Video'} />}
          <div className="post-bar">
            <button type="button" className={post.liked ? 'is-liked' : ''} disabled={!signedIn} aria-pressed={post.liked} aria-label="Beğen" onClick={() => void toggle(post, 'like', !post.liked)}><Heart size={22} fill={post.liked ? 'currentColor' : 'none'} />{post.likes || ''}</button>
            <button type="button" aria-expanded={all} aria-label="Yorumlar" onClick={() => setOpenComments({ ...openComments, [post.id]: !all })}><MessageCircle size={22} />{comments.length || ''}</button>
            {post.principle && principleBySlug(post.principle) && <button type="button" className="tag principle-tag" onClick={() => setFilter(post.principle!)}>{principleBySlug(post.principle)!.name}</button>}
            {signedIn && <button type="button" className="post-save" aria-pressed={post.saved} aria-label="Kaydet" onClick={() => void toggle(post, 'save', !post.saved)}><Bookmark size={22} fill={post.saved ? 'currentColor' : 'none'} /></button>}
          </div>
          {(comments.length > 0 || all) && <div className="comment-list">
            {comments.length > 2 && !all && <button type="button" className="text-link" onClick={() => setOpenComments({ ...openComments, [post.id]: true })}>{comments.length} yorumun hepsi</button>}
            {(all ? comments : comments.slice(-2)).map((comment) => <div className="comment-line" key={comment.id}>
              <p><strong>{comment.author.name}</strong> {comment.body}</p>
              <span><time dateTime={comment.created_at}>{relativeTime(comment.created_at)}</time>
                {comment.own && <button type="button" onClick={() => void removeComment(comment)} aria-label="Yorumu sil"><Trash2 size={13} /></button>}
                {signedIn && !comment.own && <button type="button" onClick={() => void report('comment', comment.id)} aria-label="Yorumu şikâyet et"><Flag size={13} /></button>}</span>
            </div>)}
          </div>}
          {signedIn && all && <form className="comment-form" onSubmit={(e) => { e.preventDefault(); const text = drafts[post.id]?.trim(); if (!text) return; void act({ action: 'comment', post_id: post.id, body: text }); setDrafts({ ...drafts, [post.id]: '' }); }}>
            <input value={drafts[post.id] || ''} onChange={(e) => setDrafts({ ...drafts, [post.id]: e.target.value })} placeholder="Yorum yaz…" maxLength={2000} aria-label="Yorum" />
            <button aria-label="Yorumu gönder" disabled={!drafts[post.id]?.trim()}><SendHorizontal size={19} /></button>
          </form>}
        </article>;
      })}
      {!signedIn ? <div className="empty-state">Akış üyelere açık. <Link href="/login">Giriş yap</Link></div> : loaded && !feed.posts.length && <div className="empty-state">{view === 'saved' ? 'Kaydettiğin bir şey yok.' : 'İlk sözü sen söyle.'}</div>}
    </div>
    {reelStart && <Reels items={reels} startId={reelStart} onClose={() => setReelStart(null)}
      onToggle={(id, action, on) => { const post = feed.posts.find((row) => row.id === id); if (post) void toggle(post, action, on); }}
      onComments={(id) => { setReelStart(null); setOpenComments((current) => ({ ...current, [id]: true })); window.setTimeout(() => document.getElementById(`post-${id}`)?.scrollIntoView({ block: 'center' }), 60); }} />}
  </section>;
}

function PostText({ title, body }: { title: string; body: string }) {
  const [open, setOpen] = useState(false);
  const long = body.length > 320;
  return <div className="post-text">
    {title && <h2>{title}</h2>}
    {body && <p>{long && !open ? `${body.slice(0, 280).trimEnd()}… ` : body}{long && !open && <button type="button" className="text-link" onClick={() => setOpen(true)}>devamı</button>}</p>}
  </div>;
}

function PostMedia({ paths, onLike, onWatch }: { paths: string[]; onLike: () => void; onWatch: () => void }) {
  const [index, setIndex] = useState(0);
  return <div className="post-media">
    <div className="post-media-track" onScroll={(e) => setIndex(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))} onDoubleClick={onLike}>
      {paths.map((path) => isVideoPath(path)
        ? <button type="button" key={path} className="post-video" onClick={onWatch} aria-label="Videoyu izle"><video src={`${mediaUrl(path)}#t=0.1`} preload="metadata" muted playsInline tabIndex={-1} /><span className="yt-play"><Play size={22} fill="currentColor" /></span></button>
        // eslint-disable-next-line @next/next/no-img-element
        : <img key={path} src={mediaUrl(path)} alt="Paylaşım görseli" loading="lazy" />)}
    </div>
    {paths.length > 1 && <span className="post-media-count">{index + 1}/{paths.length}</span>}
  </div>;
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
