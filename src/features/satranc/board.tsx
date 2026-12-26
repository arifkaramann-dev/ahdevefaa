'use client';

import { ARROWS, GOAL, SNAKES, SQUARES, isArrow, linkAt, pointOf, type Link } from '@/lib/satranc';

export type Player = { name: string; at: number };
export const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
/** Oyuncu sayısı sınırsız: her sıraya ayrı, beyaz yazı taşıyan koyu bir renk. */
export const colorOf = (i: number) => `hsl(${Math.round(155 + i * 137.5) % 360} 45% 27%)`;

/** Kıvrılan bir yılan: baştan kuyruğa ince bir dalga. */
function snakePath({ from, to }: Link) {
  const a = pointOf(from); const b = pointOf(to);
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  const ux = (b.x - a.x) / length; const uy = (b.y - a.y) / length;
  const waves = Math.max(2, Math.round(length / 12));
  const width = Math.min(2.6, length / 9);
  let d = `M${a.x} ${a.y}`;
  for (let i = 0; i < waves; i++) {
    const side = i % 2 ? -1 : 1;
    const mid = (length * (i + 0.5)) / waves; const end = (length * (i + 1)) / waves;
    d += `Q${(a.x + ux * mid - uy * width * 2 * side).toFixed(2)} ${(a.y + uy * mid + ux * width * 2 * side).toFixed(2)} ${(a.x + ux * end).toFixed(2)} ${(a.y + uy * end).toFixed(2)}`;
  }
  return d;
}

export type Spin = { value: number; count: number };
/** Çarkın dilimleri: sayı ve payı. Dilimin genişliği, o sayının gelme ihtimaliyle aynıdır. */
export type Slice = [value: number, weight: number];
export const WHEEL: Slice[] = [[2, 1], [3, 2], [4, 3], [5, 4], [6, 5], [7, 6], [8, 5], [9, 4], [10, 3], [11, 2], [12, 1]];
export const SPIN_MS = 2400;

export function draw(slices: Slice[]) {
  let left = Math.random() * slices.reduce((sum, [, w]) => sum + w, 0);
  for (const [value, weight] of slices) { left -= weight; if (left < 0) return value; }
  return slices[slices.length - 1][0];
}

const rim = (deg: number, r: number) => { const a = ((deg - 90) * Math.PI) / 180; return `${(50 + r * Math.cos(a)).toFixed(2)} ${(50 + r * Math.sin(a)).toFixed(2)}`; };

/** Çarkıfelek. Sonuç önceden bellidir; çark, ibre o dilimin ortasına gelecek kadar döner. */
export function Wheel({ slices = WHEEL, spin, onSpin }: { slices?: Slice[]; spin: Spin | null; onSpin?: () => void }) {
  const total = slices.reduce((sum, [, w]) => sum + w, 0);
  const parts = slices.map(([value, weight], i) => {
    const from = (slices.slice(0, i).reduce((sum, [, w]) => sum + w, 0) / total) * 360;
    return { value, from, to: from + (weight / total) * 360 };
  });
  const hit = parts.find((p) => p.value === spin?.value);
  const angle = spin && hit ? spin.count * 1800 - (hit.from + hit.to) / 2 : 0;
  return <button type="button" className="satranc-wheel" aria-label="Çarkı çevir" disabled={!onSpin} onClick={onSpin}>
    <svg viewBox="0 0 100 104" aria-hidden="true">
      <g transform="translate(0 4)">
        <g className="satranc-wheel-disc" style={{ transform: `rotate(${angle}deg)`, transitionDuration: `${SPIN_MS}ms` }}>
          {parts.map((p, i) => <g key={p.value} className={`tone-${i % 3}`}>
            <path d={`M50 50L${rim(p.from, 48)}A48 48 0 ${p.to - p.from > 180 ? 1 : 0} 1 ${rim(p.to, 48)}Z`} />
            <text x="50" y={p.to - p.from < 15 ? 10 : 13} style={p.to - p.from < 15 ? { fontSize: 6 } : undefined} textAnchor="middle" transform={`rotate(${(p.from + p.to) / 2} 50 50)`}>{p.value}</text>
          </g>)}
        </g>
        <circle className="satranc-wheel-hub" cx="50" cy="50" r="12" />
      </g>
      <path className="satranc-wheel-pin" d="M44 0H56L50 11Z" />
    </svg>
  </button>;
}

export function Board({ players, turn, focus, onPick }: { players: Player[]; turn: number; focus?: number; onPick?: (n: number) => void }) {
  const active = focus ? linkAt(focus) : undefined;
  const dim = active ? ' is-quiet' : '';
  return <div className="satranc-board" role="group" aria-label="Oyun tahtası">
    {SQUARES.map((s) => {
      const p = pointOf(s.n);
      const link = linkAt(s.n);
      const kind = s.n === GOAL ? ' is-goal' : link ? (isArrow(link) ? ' is-up' : ' is-down') : '';
      const style = s.n === GOAL ? undefined : { left: `${p.x - 5}%`, top: `${((p.y - 5) / 110) * 100}%` };
      return <button key={s.n} type="button" style={style} className={`satranc-cell${kind}${focus === s.n ? ' is-focus' : ''}`} onClick={() => onPick?.(s.n)} disabled={!onPick}
        aria-label={`${s.n}, ${s.ad}: ${s.sade}${link ? (isArrow(link) ? `, ok ${link.to}. kareye çıkarır` : `, yılan ${link.to}. kareye indirir`) : ''}`}>
        <small>{s.n === GOAL ? '' : s.n}</small><span>{s.ad}</span>
      </button>;
    })}
    <svg className="satranc-lines" viewBox="0 0 100 110" aria-hidden="true">
      <defs><marker id="satranc-tip" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="4.5" markerHeight="4.5" orient="auto"><path d="M0 0L6 3L0 6Z" /></marker></defs>
      {SNAKES.map((l) => { const head = pointOf(l.from); return <g key={l.from} className={`satranc-snake${active === l ? ' is-active' : dim}`}><path d={snakePath(l)} /><circle cx={head.x} cy={head.y} r="1.5" /></g>; })}
      {ARROWS.map((l) => { const a = pointOf(l.from); const b = pointOf(l.to); return <line key={l.from} className={`satranc-arrow${active === l ? ' is-active' : dim}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} markerEnd="url(#satranc-tip)" />; })}
    </svg>
    {players.map((player, i) => {
      const p = pointOf(player.at);
      // Aynı karedekiler: sırası gelen ortada, ötekiler çevresinde.
      const others = players.flatMap((o, j) => (o.at === player.at && j !== turn ? [j] : []));
      const crowded = others.length > (i === turn ? 0 : players[turn]?.at === player.at ? 0 : 1);
      const angle = (others.indexOf(i) / others.length) * 2 * Math.PI;
      const dx = crowded && i !== turn ? Math.cos(angle) * 3.4 : 0; const dy = crowded && i !== turn ? Math.sin(angle) * 3.4 : 0;
      return <i key={i} className={`satranc-piece${i === turn ? ' is-turn' : ''}${crowded ? ' is-crowded' : ''}`} style={{ left: `${p.x + dx}%`, top: `${((p.y + dy) / 110) * 100}%`, background: colorOf(i) }} aria-hidden="true">{players.length > 1 ? player.name.charAt(0).toLocaleUpperCase('tr') : ''}</i>;
    })}
  </div>;
}
