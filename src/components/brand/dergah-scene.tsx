import type { CSSProperties } from 'react';

// Ana sayfadaki dergâh kapısı sahnesi. Görsel sabit; üzerindeki hafif hareketler
// (kuşlar, süpürgeden kalkan nurlu toz, düşen yapraklar, fener ışığı) yalnızca CSS'tir
// ve "hareketi azalt" tercihinde kendiliğinden durur.

type Vars = CSSProperties & Record<`--${string}`, string | number>;

// Süpürgenin ucundan kalkan toz zerreleri: x/y başlangıç (yüzde), dx/dy sürüklenme (px), süre ve gecikme (sn).
const DUST: Array<[number, number, number, number, number, number, number]> = [
  [54.2, 87.5, -34, -70, 2.5, 4.6, 0],
  [55.0, 88.2, -12, -96, 3, 5.4, .7],
  [55.6, 87.0, 18, -82, 2, 4.9, 1.4],
  [54.6, 88.6, -48, -58, 2, 5.8, 2.1],
  [55.3, 87.8, 6, -118, 3.5, 6.2, 2.8],
  [54.0, 88.0, -22, -104, 2, 5.1, 3.5],
  [55.9, 88.4, 30, -64, 2.5, 4.4, 4.1],
  [54.8, 87.3, -6, -130, 2, 6.6, 4.8],
  [55.4, 88.8, -40, -88, 3, 5.6, 5.5],
  [54.4, 87.6, 24, -110, 2, 6, 6.2],
];
// Kuşlar: yükseklik (yüzde), ölçek, süre ve gecikme (sn).
const BIRDS: Array<[number, number, number, number]> = [
  [6, 1, 26, 0],
  [9, .8, 31, 6],
  [4, .65, 34, 14],
];
// Çınardan düşen yapraklar: x (yüzde), başlangıç y (yüzde), süre ve gecikme (sn), yön.
const LEAVES: Array<[number, number, number, number, number]> = [
  [70, 18, 13, 0, 1],
  [82, 12, 15, 4.5, -1],
  [76, 26, 12, 9, 1],
  [90, 20, 16, 2.5, -1],
];

export function DergahScene() {
  return <figure className="dergah-scene" aria-label="Ahde Vefa dergâhının kapısı: kapının önünü süpüren bir derviş, taş sekide tesbih çeken bir pir, çınar ağacı ve güvercinler.">
    <picture>
      <source type="image/webp" srcSet="/images/dergah-kapisi-800.webp 800w, /images/dergah-kapisi.webp 1344w" sizes="(max-width: 760px) 100vw, 1100px" />
      <img src="/images/dergah-kapisi.jpg" width={1344} height={756} alt="" loading="eager" decoding="async" fetchPriority="high" />
    </picture>
    <div className="dergah-scene-motion" aria-hidden="true">
      <span className="scene-glow" style={{ '--x': '34.8%', '--y': '42.8%' } as Vars} />
      <span className="scene-glow" style={{ '--x': '62.9%', '--y': '44.9%', '--d': '1.7s' } as Vars} />
      {BIRDS.map(([y, s, t, d], i) => <span key={`b${i}`} className="scene-bird" style={{ '--y': `${y}%`, '--s': s, '--t': `${t}s`, '--d': `${d}s` } as Vars}>
        <svg viewBox="0 0 24 10" width="24" height="10"><path d="M1 7 Q6 1 12 7 Q18 1 23 7" /></svg>
      </span>)}
      {LEAVES.map(([x, y, t, d, dir], i) => <span key={`l${i}`} className="scene-leaf" style={{ '--x': `${x}%`, '--y': `${y}%`, '--t': `${t}s`, '--d': `${d}s`, '--dir': dir } as Vars} />)}
      {DUST.map(([x, y, dx, dy, size, t, d], i) => <span key={`d${i}`} className="scene-dust" style={{ '--x': `${x}%`, '--y': `${y}%`, '--dx': `${dx}px`, '--dy': `${dy}px`, '--size': `${size}px`, '--t': `${t}s`, '--d': `${d}s` } as Vars} />)}
    </div>
  </figure>;
}
