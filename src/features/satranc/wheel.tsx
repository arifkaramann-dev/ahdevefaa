'use client';

import { KLASIK, type Slice } from '@/lib/satranc';

export type Spin = { value: number; count: number };
export const SPIN_MS = 2400;

export function draw(slices: Slice[]) {
  let left = Math.random() * slices.reduce((sum, [, w]) => sum + w, 0);
  for (const [value, weight] of slices) { left -= weight; if (left < 0) return value; }
  return slices[slices.length - 1][0];
}

const rim = (deg: number, r: number) => { const a = ((deg - 90) * Math.PI) / 180; return `${(50 + r * Math.cos(a)).toFixed(2)} ${(50 + r * Math.sin(a)).toFixed(2)}`; };

/** Çarkıfelek. Sonuç önceden bellidir; çark, ibre o dilimin ortasına gelecek kadar döner.
 *  Dilimin genişliği, sayının gelme ihtimaliyle aynıdır. */
export function Wheel({ slices = KLASIK.slices, cocuk, spin, onSpin }: { slices?: Slice[]; cocuk?: boolean; spin: Spin | null; onSpin?: () => void }) {
  const total = slices.reduce((sum, [, w]) => sum + w, 0);
  const parts = slices.map(([value, weight], i) => {
    const from = (slices.slice(0, i).reduce((sum, [, w]) => sum + w, 0) / total) * 360;
    return { value, from, to: from + (weight / total) * 360 };
  });
  const hit = parts.find((p) => p.value === spin?.value);
  const angle = spin && hit ? spin.count * 1800 - (hit.from + hit.to) / 2 : 0;
  return <button type="button" className={`satranc-wheel${cocuk ? ' is-child' : ''}`} aria-label="Çarkı çevir" disabled={!onSpin} onClick={onSpin}>
    <span className="satranc-wheel-disc" style={{ transform: `rotate(${angle}deg)`, transitionDuration: `${SPIN_MS}ms` }}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        {parts.map((p, i) => <path key={p.value} className={`tone-${cocuk ? i % 6 : i === parts.length - 1 && i % 2 === 0 ? 2 : i % 2}`} d={`M50 50L${rim(p.from, 50)}A50 50 0 ${p.to - p.from > 180 ? 1 : 0} 1 ${rim(p.to, 50)}Z`} />)}
        {parts.map((p) => <path key={p.value} className="satranc-wheel-cizgi" d={`M50 50L${rim(p.from, 50)}`} />)}
        {parts.map((p) => { const dar = p.to - p.from < 15; return <text key={p.value} x="50" y={dar ? 11 : cocuk ? 33.5 : 16} fontSize={dar ? 7 : cocuk ? 15 : 11} textAnchor="middle" transform={`rotate(${(p.from + p.to) / 2} 50 50)`}>{p.value}</text>; })}
      </svg>
      <i />
    </span>
  </button>;
}
