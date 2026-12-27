'use client';

import { memo, useEffect, useRef, type CSSProperties } from 'react';
import { KLASIK, isArrow, yerBul, yolBul, type Tahta } from '@/lib/satranc';
import { altinYol, cizgiler, kitabe, levha } from './cizim';
import { Muhur, type Player } from './muhur';

export const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** Küçük ekranda istenen yer görünmüyorsa, görünecek kadar kaydırır. */
export const gorunsun = (yer: Element | null) => yer?.scrollIntoView({ block: 'nearest', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });

const tur = (t: Tahta, n: number) => { const link = yolBul(t, n); return link ? (isArrow(link) ? ' is-up' : ' is-down') : ''; };

/** Altın yol, halkalar, oklar, yılanlar ve varış levhası. */
const Zemin = memo(function Zemin({ tahta, focus }: { tahta: Tahta; focus?: number }) {
  const h = 100 / tahta.cols; const { d, cicek } = altinYol(tahta); const varis = levha(tahta);
  const active = focus ? yolBul(tahta, focus) : undefined;
  const list = cizgiler(tahta);
  const kareler = tahta.squares.slice(0, -1).map((s) => ({ ...yerBul(tahta, s.n), n: s.n }));
  return <svg className="satranc-zemin" viewBox={`0 0 100 ${(tahta.rows + 1) * h}`} aria-hidden="true">
    <defs>
      <marker id="satranc-cicek" viewBox="-5 -5 10 10" markerUnits="userSpaceOnUse" markerWidth={h * 0.17} markerHeight={h * 0.17}>
        <g className="satranc-cicek"><circle cy="-2.4" r="2.1" /><circle cx="2.4" r="2.1" /><circle cy="2.4" r="2.1" /><circle cx="-2.4" r="2.1" /></g><circle className="satranc-cicek-orta" r="1.3" />
      </marker>
      <linearGradient id="satranc-lacivert" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2f57a0" /><stop offset="1" stopColor="#182f63" /></linearGradient>
    </defs>
    <g className="satranc-kat">
      <path className="satranc-yol is-dis" d={d} /><path className="satranc-yol is-ic" d={d} />
      <path d={cicek} fill="none" markerStart="url(#satranc-cicek)" markerMid="url(#satranc-cicek)" markerEnd="url(#satranc-cicek)" />
      {kareler.map((p) => <g key={p.n} className={`satranc-halka${tur(tahta, p.n)}${focus === p.n ? ' is-focus' : ''}`}><circle cx={p.x} cy={p.y} r={h * 0.4} /><circle cx={p.x} cy={p.y} r={h * 0.4} /></g>)}
      {list.map((c) => <g key={c.link.from} className={`${c.ok ? 'satranc-ok' : 'satranc-yilan'}${active === c.link ? ' is-active' : active ? ' is-quiet' : ''}`}>
        <path className="govde" d={c.govde} /><path className="sirt" d={c.sirt} /><path className="bas" d={c.bas} />
        {c.gozler.map((g, i) => <circle key={i} cx={g.x} cy={g.y} r={c.goz} />)}
      </g>)}
    </g>
    <g className={`satranc-varis${focus === tahta.goal ? ' is-focus' : ''}`}><path d={kitabe({ ...varis, w: varis.w + h * 0.07, h: varis.h + h * 0.05 })} /><path d={kitabe(varis)} /><path d={kitabe({ ...varis, w: varis.w - h * 0.09, h: varis.h - h * 0.06 })} /></g>
  </svg>;
});

const Kareler = memo(function Kareler({ tahta, focus, onPick }: { tahta: Tahta; focus?: number; onPick?: (n: number) => void }) {
  const h = 100 / tahta.cols; const varis = levha(tahta);
  return <>{tahta.squares.map((s) => {
    const p = yerBul(tahta, s.n); const link = yolBul(tahta, s.n); const goal = s.n === tahta.goal;
    const en = goal ? varis.w * 2 : h;
    return <button key={s.n} type="button" className={`satranc-cell${goal ? ' is-goal' : tur(tahta, s.n)}`} style={{ left: `${p.x - en / 2}cqw`, top: `${p.y - h / 2}cqw`, width: `${en}cqw`, height: `${h}cqw` }}
      onClick={() => onPick?.(s.n)} disabled={!onPick} aria-pressed={onPick ? focus === s.n : undefined}
      aria-label={`${s.n}, ${s.ad}: ${s.sade ?? s.anlam}${link ? (isArrow(link) ? `, ok ${link.to}. kareye çıkarır` : `, yılan ${link.to}. kareye indirir`) : ''}`}>
      {!goal && <small>{s.n}</small>}{s.resim && <b>{s.resim}</b>}<span>{s.ad}</span>
    </button>;
  })}</>;
});

/** hizli: taş kare kare yürüyor. Değilse ok ya da yılan boyunca yavaşça kayar. */
export function Board({ tahta = KLASIK, players, turn, focus, onPick, hizli }: { tahta?: Tahta; players: Player[]; turn: number; focus?: number; onPick?: (n: number) => void; hizli?: boolean }) {
  const h = 100 / tahta.cols;
  const cerceve = useRef<HTMLDivElement>(null);
  useEffect(() => { if (hizli) gorunsun(cerceve.current); }, [hizli]);
  const yol = players[turn] ? (players[turn].at - tahta.start) / (tahta.goal - tahta.start) : 0;
  return <div className="satranc-cerceve" ref={cerceve}><div className={`satranc-board${tahta === KLASIK ? ' is-klasik' : ''}${tahta.cocuk ? ' is-child' : ''}${hizli ? ' is-hizli' : ''}`} style={{ '--h': h, '--yol': yol, aspectRatio: `100 / ${(tahta.rows + 1) * h}` } as CSSProperties} role="group" aria-label="Oyun tahtası">
    {tahta.cocuk && <i className="satranc-serit" aria-hidden="true" />}
    <Zemin tahta={tahta} focus={focus} />
    <Kareler tahta={tahta} focus={focus} onPick={onPick} />
    {players.map((player, i) => {
      const p = yerBul(tahta, player.at);
      if (player.at === tahta.goal) {
        // Varanlar levhanın altında yan yana durur; levhanın yazısı açık kalır.
        const varan = players.flatMap((o, j) => (o.at === tahta.goal ? [j] : []));
        const ara = Math.min(h * 0.4, (levha(tahta).w * 1.7) / Math.max(1, varan.length - 1));
        return <div key={i} className="satranc-piece is-crowded is-goal" style={{ left: `${p.x + (varan.indexOf(i) - (varan.length - 1) / 2) * ara}cqw`, top: `${p.y}cqw` }}><Muhur player={player} i={i} /></div>;
      }
      // Aynı karedekiler: sırası gelen ortada, ötekiler çevresinde.
      const others = players.flatMap((o, j) => (o.at === player.at && j !== turn ? [j] : []));
      const crowded = others.length > (i === turn ? 0 : players[turn]?.at === player.at ? 0 : 1);
      const kenarda = crowded && i !== turn;
      const angle = kenarda ? (others.indexOf(i) / others.length) * 2 * Math.PI : 0;
      const uzak = kenarda ? h * 0.34 : 0;
      return <div key={i} className={`satranc-piece${i === turn ? ' is-turn' : ''}${crowded ? ' is-crowded' : ''}`} style={{ left: `${p.x + Math.cos(angle) * uzak}cqw`, top: `${p.y + Math.sin(angle) * uzak}cqw` }}><Muhur player={player} i={i} /></div>;
    })}
  </div></div>;
}
