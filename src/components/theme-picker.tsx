'use client';

import { useEffect, useState } from 'react';

export const THEMES = [
  { id: 'dergah', name: 'Dergâh', hint: 'Kâğıt ve mürekkep', colors: ['#1c1a17', '#a8874f', '#f4efe4'], meta: '#1c1a17' },
  { id: 'sade', name: 'Sade', hint: 'Taş ve beyaz', colors: ['#ffffff', '#1e3a2f', '#e3e0d8'], meta: '#ffffff' },
  { id: 'gece', name: 'Gece', hint: 'Mum ışığı', colors: ['#151412', '#c9a96e', '#8fb59f'], meta: '#151412' },
] as const;
export type ThemeId = (typeof THEMES)[number]['id'];
const KEY = 'ahde-theme';

/** Runs before the first paint (in <head>) so the page never flashes the wrong theme. */
export const THEME_BOOT_SCRIPT = `(function(){try{var t=localStorage.getItem('${KEY}');if(t!=='dergah'&&t!=='sade'&&t!=='gece')t='dergah';document.documentElement.setAttribute('data-theme',t);var m={dergah:'#1c1a17',sade:'#ffffff',gece:'#151412'};var e=document.querySelector('meta[name="theme-color"]');if(e)e.setAttribute('content',m[t]);}catch(_){}})();`;

function applyTheme(theme: ThemeId) {
  document.documentElement.setAttribute('data-theme', theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  meta?.setAttribute('content', THEMES.find((item) => item.id === theme)?.meta ?? '#1c1a17');
  try { localStorage.setItem(KEY, theme); } catch { /* private mode: the choice lasts for this visit */ }
}

export function ThemePicker({ compact = false }: { compact?: boolean }) {
  const [theme, setTheme] = useState<ThemeId>('dergah');
  useEffect(() => {
    const current = document.documentElement.getAttribute('data-theme');
    if (current === 'dergah' || current === 'sade' || current === 'gece') setTheme(current);
  }, []);
  return <div className={`theme-picker${compact ? ' compact' : ''}`} role="radiogroup" aria-label="Görünüm teması">
    {THEMES.map((item) => <button key={item.id} type="button" role="radio" aria-checked={theme === item.id} className="theme-option" onClick={() => { setTheme(item.id); applyTheme(item.id); }} title={`${item.name} · ${item.hint}`}>
      <span className="theme-swatch" aria-hidden="true">{item.colors.map((color) => <span key={color} style={{ background: color }} />)}</span>
      <span className="theme-name">{item.name}{!compact && <small>{item.hint}</small>}</span>
    </button>)}
  </div>;
}
