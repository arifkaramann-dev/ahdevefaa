'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { Check } from 'lucide-react';
import { PRINCIPLES } from '@/lib/principles';

// Ana sayfadaki dergâh kapısı sahnesi. Görsel sabit; üstünde hafif hareketler (kuşlar,
// süpürgeden kalkan nurlu toz, düşen yapraklar, fener ışığı) ve birkaç küçük hizmet var:
// kapının önünü süpürmek, pire selam vermek, kediyi sevmek, güvercinlere yem atmak.
// Puan yok; yalnızca yapılanın yanına sessiz bir işaret düşer.

type Vars = CSSProperties & Record<`--${string}`, string | number>;
type TaskId = 'supur' | 'selam' | 'kedi' | 'guvercin';
type Leaf = { id: number; x: number; y: number; r: number; s: number; tone: number; state: 'down' | 'swept' | 'falling'; dx: number; dy: number; spin: number };
type Mote = { id: number; x: number; y: number; dx: number; dy: number };
type Bubble = { id: number; x: number; y: number; text: string; source?: string; wide?: boolean };

const ASPECT = 1344 / 756;
const TASKS: Array<{ id: TaskId; title: string }> = [
  { id: 'supur', title: 'Kapının önünü süpür' },
  { id: 'selam', title: 'Pire selam ver' },
  { id: 'kedi', title: 'Kediyi sev' },
  { id: 'guvercin', title: 'Güvercinlere yem at' },
];
// Pir selamı aldıktan sonra her dokunuşta ilkelerin sözlerinden birini söyler (kaynaklarıyla).
const PIR_WORDS = PRINCIPLES.map((principle) => principle.quote);

// Taşların üstündeki yapraklar: x/y (yüzde), dönüş, ölçek, renk.
const LEAF_SPOTS: Array<[number, number, number, number, number]> = [
  [33.5, 93.5, 20, 1, 0], [37, 96.5, -40, .9, 1], [41.5, 92, 75, 1.1, 2], [44, 97, 10, .8, 0], [47.5, 91, -15, 1, 1],
  [50.5, 95.5, 50, .95, 2], [53, 92.5, -70, 1.05, 0], [56.5, 96.5, 30, .9, 1], [61, 93.5, -25, 1, 2], [64.5, 97.5, 65, .85, 0],
  [67.5, 92.2, 5, 1.1, 1], [72, 95, -55, .9, 2], [76, 92.8, 35, 1, 0], [79.5, 97, -10, .95, 1], [82.5, 93.6, 80, .85, 2],
  [39.5, 88.5, -30, .85, 1], [45.5, 86.8, 40, .8, 0], [52, 87.8, -60, .9, 2], [58.5, 89.6, 15, .85, 0], [35, 89.8, 55, .8, 2],
];
const initialLeaves = (): Leaf[] => LEAF_SPOTS.map(([x, y, r, s, tone], id) => ({ id, x, y, r, s, tone, state: 'down', dx: 0, dy: 0, spin: 0 }));

// Arka plandaki süs hareketleri.
const DUST: Array<[number, number, number, number, number, number, number]> = [
  [54.2, 87.5, -34, -70, 2.5, 4.6, 0], [55.0, 88.2, -12, -96, 3, 5.4, .7], [55.6, 87.0, 18, -82, 2, 4.9, 1.4], [54.6, 88.6, -48, -58, 2, 5.8, 2.1],
  [55.3, 87.8, 6, -118, 3.5, 6.2, 2.8], [54.0, 88.0, -22, -104, 2, 5.1, 3.5], [55.9, 88.4, 30, -64, 2.5, 4.4, 4.1], [54.8, 87.3, -6, -130, 2, 6.6, 4.8],
];
const BIRDS: Array<[number, number, number, number]> = [[6, 1, 26, 0], [9, .8, 31, 6], [4, .65, 34, 14]];
const FALLING: Array<[number, number, number, number, number]> = [[70, 18, 13, 0, 1], [82, 12, 15, 4.5, -1], [76, 26, 12, 9, 1], [90, 20, 16, 2.5, -1]];

// Dokunulabilen yerler (yüzde): sol, üst, genişlik, yükseklik.
const SPOTS = {
  pir: [18, 62, 11, 33],
  dervis: [57.5, 57.5, 8.5, 35],
  kedi: [84.6, 72.2, 6.2, 6.6],
  guvercin: [69.5, 87.5, 12.5, 8.5],
  cesme: [88, 68, 12, 30],
  kapi: [39, 38, 17.5, 41],
} as const;
// Yaprağın, süpürgenin son hareketinin çizdiği yola uzaklığı (en-boy oranı düzeltilmiş).
function segmentDistance(leaf: { x: number; y: number }, from: { x: number; y: number }, to: { x: number; y: number }) {
  const px = leaf.x * ASPECT, py = leaf.y * 1.6, ax = from.x * ASPECT, ay = from.y * 1.6, bx = to.x * ASPECT, by = to.y * 1.6;
  const length = (bx - ax) ** 2 + (by - ay) ** 2;
  const t = length ? Math.max(0, Math.min(1, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / length)) : 0;
  return Math.hypot(px - (ax + t * (bx - ax)), py - (ay + t * (by - ay)));
}
const spotStyle = ([left, top, width, height]: readonly number[]) => ({ left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%` });

export function DergahScene({ doorHref, doorLabel }: { doorHref: string; doorLabel: string }) {
  const [leaves, setLeaves] = useState<Leaf[]>(initialLeaves);
  const [motes, setMotes] = useState<Mote[]>([]);
  const [bubble, setBubble] = useState<Bubble | null>(null);
  const [done, setDone] = useState<Set<TaskId>>(() => new Set());
  const [broom, setBroom] = useState(false);
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null);
  const [seeds, setSeeds] = useState<Mote[]>([]);
  const [ripple, setRipple] = useState(0);
  const [pirStep, setPirStep] = useState(0);
  const sceneRef = useRef<HTMLDivElement>(null);
  const last = useRef<{ x: number; y: number } | null>(null);
  const nextId = useRef(1000);
  const bubbleTimer = useRef<number | undefined>(undefined);

  const finish = (task: TaskId) => setDone((current) => current.has(task) ? current : new Set(current).add(task));
  const say = (text: string, x: number, y: number, source?: string, ms = 5200) => {
    window.clearTimeout(bubbleTimer.current);
    setBubble({ id: nextId.current++, text, x, y, source, wide: Boolean(source) });
    bubbleTimer.current = window.setTimeout(() => setBubble(null), ms);
  };
  useEffect(() => () => window.clearTimeout(bubbleTimer.current), []);

  // Süpürülen yapraklar zamanla çınardan yeniden düşer; kapının önü bitmeyen bir hizmettir.
  useEffect(() => {
    const timer = window.setInterval(() => {
      setLeaves((current) => {
        const swept = current.filter((leaf) => leaf.state === 'swept');
        if (!swept.length) return current;
        const pick = swept[Math.floor(Math.random() * swept.length)];
        return current.map((leaf) => leaf.id === pick.id ? { ...leaf, state: 'falling', dx: 0, dy: 0, spin: 0 } : leaf);
      });
    }, 14000);
    return () => window.clearInterval(timer);
  }, []);

  const swept = leaves.filter((leaf) => leaf.state === 'swept').length;
  useEffect(() => {
    if (broom && swept === leaves.length) {
      finish('supur');
      setBroom(false);
      setPointer(null);
      say('Kapının önü tertemiz.', 61.5, 52);
    }
  }, [broom, swept, leaves.length]); // eslint-disable-line react-hooks/exhaustive-deps

  function at(event: ReactPointerEvent) {
    const box = sceneRef.current!.getBoundingClientRect();
    return { x: ((event.clientX - box.left) / box.width) * 100, y: ((event.clientY - box.top) / box.height) * 100 };
  }

  function sweep(event: ReactPointerEvent) {
    if (!broom) return;
    const point = at(event);
    setPointer(point);
    const previous = last.current;
    last.current = point;
    if (!previous || (event.pointerType !== 'mouse' && event.buttons === 0)) return;
    const vx = (point.x - previous.x) * ASPECT, vy = point.y - previous.y;
    const speed = Math.hypot(vx, vy);
    if (speed < .15) return;
    const hits: Leaf[] = [];
    for (const leaf of leaves) {
      if (leaf.state === 'swept') continue;
      if (segmentDistance(leaf, previous, point) <= 5.2) hits.push(leaf);
    }
    if (!hits.length) return;
    const push = 6 + Math.min(speed, 6) * 2.2;
    const ids = new Set(hits.map((leaf) => leaf.id));
    setLeaves((current) => current.map((leaf) => ids.has(leaf.id) && leaf.state !== 'swept'
      ? { ...leaf, state: 'swept', dx: (vx / speed) * push / ASPECT, dy: (vy / speed) * push * .55 - 2, spin: (vx > 0 ? 1 : -1) * (120 + Math.random() * 200) }
      : leaf));
    const burst: Mote[] = hits.flatMap((leaf) => Array.from({ length: 3 }, () => ({ id: nextId.current++, x: leaf.x, y: leaf.y, dx: (Math.random() - .5) * 60 + vx * 4, dy: -30 - Math.random() * 60 })));
    setMotes((current) => [...current.slice(-40), ...burst]);
  }

  function takeBroom() {
    if (broom) { setBroom(false); setPointer(null); last.current = null; return; }
    setBroom(true);
    last.current = null;
    if (leaves.every((leaf) => leaf.state === 'swept')) setLeaves(initialLeaves());
    say('Al evladım, bismillah.', 61.5, 52, undefined, 2600);
  }
  function sweepByKey() {
    // Klavyeyle: her basışta birkaç yaprak kenara çekilir.
    setLeaves((current) => {
      let left = 4;
      return current.map((leaf) => leaf.state !== 'swept' && left-- > 0 ? { ...leaf, state: 'swept', dx: 8, dy: -2, spin: 220 } : leaf);
    });
  }

  function greetPir() {
    if (!done.has('selam')) { finish('selam'); say('Aleykümselam evladım, hoş geldin.', 23.5, 55); return; }
    const quote = PIR_WORDS[pirStep % PIR_WORDS.length];
    setPirStep((step) => step + 1);
    say(quote.text, 23.5, 55, quote.source, 8000);
  }
  function petCat() {
    finish('kedi');
    say('Mırr…', 87.7, 69, undefined, 2400);
    setMotes((current) => [...current.slice(-40), ...Array.from({ length: 4 }, (_, i) => ({ id: nextId.current++, x: 87.5 + (i - 1.5) * .8, y: 73, dx: (i - 1.5) * 10, dy: -50 - i * 8 }))]);
  }
  function feedPigeons() {
    finish('guvercin');
    setSeeds(Array.from({ length: 14 }, () => ({ id: nextId.current++, x: 70 + Math.random() * 12, y: 92 + Math.random() * 5, dx: 0, dy: 0 })));
    say('Gurr gurr…', 75.5, 84, undefined, 2400);
  }

  const allDone = TASKS.every((task) => done.has(task.id));
  const remaining = leaves.length - swept;

  return <figure className="dergah-scene-wrap">
    <div ref={sceneRef} className={`dergah-scene${broom ? ' is-sweeping' : ''}${allDone ? ' is-open' : ''}`}
      onPointerMove={sweep} onPointerDown={(event) => { if (broom) { last.current = at(event); setPointer(last.current); } }}
      onPointerLeave={() => { setPointer(null); last.current = null; }}
      aria-label="Ahde Vefa dergâhının kapısı: kapının önünü süpüren bir derviş, taş sekide tesbih çeken bir pir, çınar ağacı, kedi, çeşme ve güvercinler.">
      <picture>
        <source type="image/webp" srcSet="/images/dergah-kapisi-800.webp 800w, /images/dergah-kapisi.webp 1344w" sizes="(max-width: 760px) 100vw, 1100px" />
        <img src="/images/dergah-kapisi.jpg" width={1344} height={756} alt="" loading="eager" decoding="async" fetchPriority="high" draggable={false} />
      </picture>

      <div className="dergah-scene-motion" aria-hidden="true">
        <span className="scene-doorway" />
        <span className="scene-glow" style={{ '--x': '34.8%', '--y': '42.8%' } as Vars} />
        <span className="scene-glow" style={{ '--x': '62.9%', '--y': '44.9%', '--d': '1.7s' } as Vars} />
        {BIRDS.map(([y, s, t, d], i) => <span key={`b${i}`} className="scene-bird" style={{ '--y': `${y}%`, '--s': s, '--t': `${t}s`, '--d': `${d}s` } as Vars}><svg viewBox="0 0 24 10" width="24" height="10"><path d="M1 7 Q6 1 12 7 Q18 1 23 7" /></svg></span>)}
        {FALLING.map(([x, y, t, d, dir], i) => <span key={`f${i}`} className="scene-leaf" style={{ '--x': `${x}%`, '--y': `${y}%`, '--t': `${t}s`, '--d': `${d}s`, '--dir': dir } as Vars} />)}
        {!broom && DUST.map(([x, y, dx, dy, size, t, d], i) => <span key={`d${i}`} className="scene-dust" style={{ '--x': `${x}%`, '--y': `${y}%`, '--dx': `${dx}px`, '--dy': `${dy}px`, '--size': `${size}px`, '--t': `${t}s`, '--d': `${d}s` } as Vars} />)}
        {leaves.map((leaf) => <span key={`${leaf.id}-${leaf.state === 'falling' ? 'f' : 'g'}`}
          className={`ground-leaf tone-${leaf.tone}${leaf.state === 'swept' ? ' is-swept' : ''}${leaf.state === 'falling' ? ' is-falling' : ''}`}
          onAnimationEnd={() => { if (leaf.state === 'falling') setLeaves((current) => current.map((item) => item.id === leaf.id ? { ...item, state: 'down' } : item)); }}
          style={{ '--x': `${leaf.x}%`, '--y': `${leaf.y}%`, '--r': `${leaf.r}deg`, '--s': leaf.s, '--dx': `${leaf.dx}cqw`, '--dy': `${leaf.dy}cqw`, '--spin': `${leaf.spin}deg` } as Vars}>
          <svg viewBox="0 0 20 20"><path d="M10 1c1.6 2.6 4.8 2.2 6.4 4.2-1.8.3-2.2 1.6-1.4 2.8 1.6.1 3.2 1 3.6 2.6-1.9-.3-3.1.6-3.2 2 .8 1.5.6 3-.6 4.2-1.1-1.3-2.4-1.8-3.6-1.2L10 19l-1.2-3.4c-1.2-.6-2.5-.1-3.6 1.2-1.2-1.2-1.4-2.7-.6-4.2-.1-1.4-1.3-2.3-3.2-2 .4-1.6 2-2.5 3.6-2.6.8-1.2.4-2.5-1.4-2.8C5.2 3.2 8.4 3.6 10 1z" /></svg>
        </span>)}
        {motes.map((mote) => <span key={mote.id} className="scene-mote" onAnimationEnd={() => setMotes((current) => current.filter((item) => item.id !== mote.id))} style={{ '--x': `${mote.x}%`, '--y': `${mote.y}%`, '--dx': `${mote.dx}px`, '--dy': `${mote.dy}px` } as Vars} />)}
        {seeds.map((seed, i) => <span key={seed.id} className="scene-seed" onAnimationEnd={() => { if (i === seeds.length - 1) setSeeds([]); }} style={{ '--x': `${seed.x}%`, '--y': `${seed.y}%`, '--d': `${i * 45}ms` } as Vars} />)}
        {ripple > 0 && <span key={ripple} className="scene-ripple" />}
      </div>

      <div className="dergah-scene-spots">
        <button type="button" className={`scene-spot${done.has('selam') ? '' : ' is-hint'}`} style={spotStyle(SPOTS.pir)} onClick={greetPir} aria-label={done.has('selam') ? 'Pirden bir söz dinle' : 'Pire selam ver'} />
        <button type="button" className={`scene-spot${done.has('supur') || broom ? '' : ' is-hint'}${broom ? ' is-active' : ''}`} style={spotStyle(SPOTS.dervis)} onClick={takeBroom}
          onKeyDown={(event) => { if (broom && (event.key === 'ArrowRight' || event.key === 'ArrowLeft')) { event.preventDefault(); sweepByKey(); } }}
          aria-pressed={broom} aria-label={broom ? 'Süpürgeyi bırak (ok tuşlarıyla süpür)' : 'Süpürgeyi al'} />
        <button type="button" className={`scene-spot${done.has('kedi') ? '' : ' is-hint'}`} style={spotStyle(SPOTS.kedi)} onClick={petCat} aria-label="Kediyi sev" />
        <button type="button" className={`scene-spot${done.has('guvercin') ? '' : ' is-hint'}`} style={spotStyle(SPOTS.guvercin)} onClick={feedPigeons} aria-label="Güvercinlere yem at" />
        <button type="button" className="scene-spot" style={spotStyle(SPOTS.cesme)} onClick={() => { setRipple((value) => value + 1); say('Şırıl şırıl…', 93, 63, undefined, 2000); }} aria-label="Çeşmeye dokun" />
        <Link href={doorHref} className={`scene-spot scene-door${allDone ? ' is-hint' : ''}`} style={spotStyle(SPOTS.kapi)} aria-label={doorLabel} title={doorLabel} />
      </div>

      {broom && pointer && <span className="scene-broom" aria-hidden="true" style={{ left: `${pointer.x}%`, top: `${pointer.y}%` }}>
        <svg viewBox="0 0 40 80"><path className="handle" d="M26 2 L18 52" /><path className="straw" d="M18 50 C10 56 6 66 4 78 L30 78 C28 66 24 56 18 50 Z" /><path className="tie" d="M12 60 L25 60" /></svg>
      </span>}
      {bubble && <div key={bubble.id} className={`scene-bubble${bubble.wide ? ' is-wide' : ''}`} style={{ left: `${bubble.x}%`, top: `${bubble.y}%` }} role="status">
        <p>{bubble.text.split('\n').map((line, i) => <span key={i}>{line}</span>)}</p>
        {bubble.source && <small>{bubble.source}</small>}
      </div>}
    </div>

    <figcaption className="dergah-tasks">
      <ul>
        {TASKS.map((task) => <li key={task.id} className={done.has(task.id) ? 'is-done' : ''}>
          <span className="dergah-task-mark" aria-hidden="true">{done.has(task.id) && <Check size={12} />}</span>
          {task.title}{task.id === 'supur' && broom && <em> · {remaining}</em>}
        </li>)}
      </ul>
      {allDone ? <Link href={doorHref} className="text-link">Kapı açık, buyur</Link> : <span className="muted">{broom ? 'Yaprakların üzerinden geç.' : 'Sahneye dokun.'}</span>}
    </figcaption>
  </figure>;
}
