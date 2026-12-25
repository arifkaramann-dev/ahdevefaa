'use client';

import { ARROWS, GOAL, SNAKES, SQUARES, isArrow, linkAt, pointOf, type Link } from '@/lib/satranc';

export type Player = { name: string; at: number };
export const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
export const die = () => 1 + Math.floor(Math.random() * 6);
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

const PIPS: Record<number, [number, number][]> = {
  1: [[2, 2]], 2: [[1, 1], [3, 3]], 3: [[1, 1], [2, 2], [3, 3]], 4: [[1, 1], [1, 3], [3, 1], [3, 3]],
  5: [[1, 1], [1, 3], [2, 2], [3, 1], [3, 3]], 6: [[1, 1], [1, 2], [1, 3], [3, 1], [3, 2], [3, 3]],
};
export function Die({ value }: { value: number }) {
  return <svg className="satranc-die" viewBox="0 0 40 40" aria-hidden="true"><rect x="1" y="1" width="38" height="38" rx="6" />{PIPS[value].map(([x, y]) => <circle key={`${x}${y}`} cx={x * 10} cy={y * 10} r="3.4" />)}</svg>;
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
