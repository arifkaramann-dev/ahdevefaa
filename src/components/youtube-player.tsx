'use client';

import { useState } from 'react';
import { ExternalLink, Play } from 'lucide-react';

// YouTube'daki sohbet. Önce yalnızca kapak görseli gelir; "Dinle"ye basılınca
// çerezsiz (youtube-nocookie) oynatıcı yüklenir. Video dosyası sitede tutulmaz.
export function YoutubePlayer({ id, title, compact = false, onPlay }: { id: string; title: string; compact?: boolean; onPlay?: () => void }) {
  const [playing, setPlaying] = useState(false);
  return <div className={`yt-player${compact ? ' is-compact' : ''}`}>
    {playing
      ? <iframe src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1`} title={title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
      : <button type="button" className="yt-cover" onClick={() => { setPlaying(true); onPlay?.(); }} aria-label={`${title}: dinle`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`} alt="" loading="lazy" referrerPolicy="no-referrer" />
        <span className="yt-play"><Play size={compact ? 18 : 22} fill="currentColor" /></span>
      </button>}
  </div>;
}

export function youtubeWatchUrl(id: string) { return `https://www.youtube.com/watch?v=${id}`; }

export function YoutubeLink({ id }: { id: string }) {
  return <a className="text-link yt-link" href={youtubeWatchUrl(id)} target="_blank" rel="noopener noreferrer">YouTube&apos;da aç <ExternalLink size={13} /></a>;
}
