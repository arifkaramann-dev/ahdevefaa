'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bookmark, ChevronDown, ChevronUp, Heart, MessageCircle, Play, Volume2, VolumeX, X } from 'lucide-react';
import { mediaUrl } from './media';

export type ReelItem = {
  id: string; created_at: string; youtube: string | null; path: string | null; author: string; text: string;
  post?: { likes: number; liked: boolean; saved: boolean; comments: number };
};

// Tam ekran kısa videolar: yukarı kaydırınca sonraki gelir, yalnızca görünen video oynar.
export function Reels({ items, startId, onClose, onToggle, onComments }: {
  items: ReelItem[]; startId: string; onClose: () => void;
  onToggle: (id: string, action: 'like' | 'save', on: boolean) => void; onComments: (id: string) => void;
}) {
  const track = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const [active, setActive] = useState(() => Math.max(0, items.findIndex((item) => item.id === startId)));
  const [sound, setSound] = useState(false);
  const count = items.length;

  const go = (index: number) => {
    const node = track.current;
    if (node && index >= 0 && index < count) node.scrollTo({ top: index * node.clientHeight, behavior: 'smooth' });
  };
  const goRef = useRef(go);
  goRef.current = go;
  const activeRef = useRef(active);
  activeRef.current = active;

  useEffect(() => {
    const node = track.current;
    if (node) { node.scrollTop = activeRef.current * node.clientHeight; node.focus(); }
    const before = document.activeElement === node ? null : document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    // Telefonun geri tuşu sayfadan çıkarmasın, yalnızca videoları kapatsın.
    window.history.pushState({ ...window.history.state, reels: true }, '');
    const onPop = () => close.current();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') window.history.back();
      if (event.key === 'ArrowDown') { event.preventDefault(); goRef.current(activeRef.current + 1); }
      if (event.key === 'ArrowUp') { event.preventDefault(); goRef.current(activeRef.current - 1); }
    };
    window.addEventListener('popstate', onPop);
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('keydown', onKey);
      if (before instanceof HTMLElement) before.focus();
    };
  }, []);

  // Sayfa geçiş kutusunun dışında açılır; yoksa ekranı kaplayamaz.
  return createPortal(<div className="reels" role="dialog" aria-modal="true" aria-label="Kısa videolar">
    <div className="reels-track" ref={track} tabIndex={-1} onScroll={(event) => setActive(Math.round(event.currentTarget.scrollTop / event.currentTarget.clientHeight))}>
      {items.map((item, index) => <article className="reel" key={item.id} aria-hidden={index !== active}>
        <div className="reel-frame">
          {Math.abs(index - active) <= 1 && (item.youtube
            ? <YoutubeReel id={item.youtube} active={index === active} sound={sound} title={item.text || item.author} />
            : <FileReel path={item.path!} active={index === active} sound={sound} />)}
          <div className="reel-caption"><strong>{item.author}</strong>{item.text && <p>{item.text}</p>}</div>
          <div className="reel-actions">
            {item.post && <>
              <button type="button" className={item.post.liked ? 'is-liked' : ''} aria-pressed={item.post.liked} aria-label="Beğen" onClick={() => onToggle(item.id, 'like', !item.post!.liked)}><Heart size={28} fill={item.post.liked ? 'currentColor' : 'none'} /><span>{item.post.likes || ''}</span></button>
              <button type="button" aria-label="Yorumlar" onClick={() => { window.history.back(); onComments(item.id); }}><MessageCircle size={28} /><span>{item.post.comments || ''}</span></button>
              <button type="button" aria-pressed={item.post.saved} aria-label="Kaydet" onClick={() => onToggle(item.id, 'save', !item.post!.saved)}><Bookmark size={28} fill={item.post.saved ? 'currentColor' : 'none'} /></button>
            </>}
            <button type="button" aria-pressed={sound} aria-label={sound ? 'Sesi kapat' : 'Sesi aç'} onClick={() => setSound(!sound)}>{sound ? <Volume2 size={28} /> : <VolumeX size={28} />}</button>
          </div>
        </div>
      </article>)}
    </div>
    <button type="button" className="reels-close" onClick={() => window.history.back()} aria-label="Kapat"><X size={26} /></button>
    <div className="reels-step">
      <button type="button" disabled={active === 0} onClick={() => go(active - 1)} aria-label="Önceki video"><ChevronUp size={24} /></button>
      <button type="button" disabled={active >= count - 1} onClick={() => go(active + 1)} aria-label="Sonraki video"><ChevronDown size={24} /></button>
    </div>
  </div>, document.body);
}

function FileReel({ path, active, sound }: { path: string; active: boolean; sound: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    const node = video.current;
    if (!node) return;
    if (active) node.play().catch(() => setPaused(true));
    else { node.pause(); node.currentTime = 0; }
  }, [active]);
  return <button type="button" className="reel-media" aria-label={paused ? 'Oynat' : 'Duraklat'} onClick={() => { const node = video.current; if (node?.paused) void node.play(); else node?.pause(); }}>
    <video ref={video} src={mediaUrl(path)} loop playsInline muted={!sound} preload="metadata" onPlay={() => setPaused(false)} onPause={() => setPaused(true)} />
    {active && paused && <span className="yt-play"><Play size={24} fill="currentColor" /></span>}
  </button>;
}

function YoutubeReel({ id, active, sound, title }: { id: string; active: boolean; sound: boolean; title: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [paused, setPaused] = useState(false);
  const soundRef = useRef(sound);
  soundRef.current = sound;
  const send = (func: string, args: unknown = '') => frame.current?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args }), 'https://www.youtube-nocookie.com');
  useEffect(() => { send(sound ? 'unMute' : 'mute'); }, [sound]);
  useEffect(() => { if (!active) setPaused(false); }, [active]);
  return <button type="button" className="reel-media" aria-label={paused ? 'Oynat' : 'Duraklat'} onClick={() => { send(paused ? 'playVideo' : 'pauseVideo'); setPaused(!paused); }}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`} alt="" referrerPolicy="no-referrer" />
    {active && <iframe ref={frame} tabIndex={-1} title={title} src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&mute=1&controls=0&loop=1&playlist=${id}&playsinline=1&rel=0&enablejsapi=1`}
      allow="autoplay; encrypted-media" referrerPolicy="strict-origin-when-cross-origin" onLoad={() => [800, 2000].forEach((wait) => window.setTimeout(() => { send('unloadModule', ['captions']); if (soundRef.current) send('unMute'); }, wait))} />}
    {active && paused && <span className="yt-play"><Play size={24} fill="currentColor" /></span>}
  </button>;
}
