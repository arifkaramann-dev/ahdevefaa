// Tahtanın çizim hesabı. Birim: tahtanın genişliği 100.
import { KLASIK, isArrow, yerBul, type Link, type Tahta } from '@/lib/satranc';

type Nokta = { x: number; y: number };
/** govde: yılanın gövdesi ya da okun sapı · sirt: yılanın sırt deseni ya da okun tüyü · bas: yılanın başı ya da okun ucu */
export type Cizgi = { link: Link; ok: boolean; govde: string; sirt: string; bas: string; gozler: Nokta[]; goz: number };

const f = (n: number) => String(Math.round(n * 100) / 100);
const yol = (points: Nokta[], close = false) => points.map((p, i) => `${i ? 'L' : 'M'}${f(p.x)} ${f(p.y)}`).join('') + (close ? 'Z' : '');
const HALKA = 0.36;
const ADIM = 48;

/** Varış levhasının ölçüsü. */
export const levha = (t: Tahta) => { const h = 100 / t.cols; return { x: 50, y: h / 2, w: t.cols === 10 ? 21 : 27, h: h * (t.cols === 10 ? 0.42 : 0.33) }; };

// Oklar ve yılanlar halkaların ve isimlerin arasından geçsin diye kıvrımları önceden hesaplandı.
/** Büyük tahta: [yana bükülme, dalga genliği, dalga boyu], kare biriminde. */
const KIVRIM: Record<number, [bukum: number, genlik: number, dalga: number]> = {
  38: [0.5, 0, 1], 54: [0.5, 0, 1], 60: [-0.3, 0, 1], 87: [0.3, 0, 1],
  11: [0, 0.13, 1.9], 21: [-0.3, -0.13, 1.41], 22: [0, 0.13, 1.9], 23: [0, 0.13, 1.9], 29: [-0.5, -0.34, 1.41], 32: [-0.5, -0.34, 1.41], 33: [-0.5, -0.34, 1.41],
  34: [0, 0.5, 1.41], 39: [0.3, -0.2, 1], 43: [0, -0.13, 1], 47: [0, -0.13, 1], 91: [-0.72, 0.13, 1.9], 100: [0.72, -0.13, 1.9],
};
/** Az kareli tahtalar: kübik eğrinin dört noktası, kare biriminde. Önce sütun sayısı, sonra başladığı kare. */
const KAVIS: Record<number, Record<number, number[]>> = {
  5: {
    3: [2.16, 4.33, 2, 4.04, 2, 3.96, 1.84, 3.67], 7: [3.87, 3.4, 4.1, 3.12, 4.1, 2.88, 3.87, 2.6], 12: [1.84, 2.33, 2, 2.04, 2, 1.96, 2.16, 1.67],
    10: [0.8, 3.73, 1, 4.33, 2.7, 3.96, 3.29, 4.19], 16: [4.16, 1.67, 3.32, 2.09, 2.94, 2.31, 2.77, 3.23], 19: [1.12, 1.55, 0.81, 1.83, 1.19, 2.17, 0.88, 2.45],
  },
  6: {
    3: [2.84, 5.33, 3, 5.04, 3, 4.96, 3.16, 4.67], 8: [4.16, 4.33, 3.83, 4.17, 3.17, 3.83, 2.84, 3.67], 14: [1.84, 3.33, 2, 3.04, 2, 2.96, 2.16, 2.67], 20: [4.16, 2.33, 3.83, 2.17, 3.17, 1.83, 2.84, 1.67],
    11: [1.8, 4.73, 2, 5.33, 3.7, 4.96, 4.29, 5.19], 18: [5.2, 3.73, 5, 4.33, 3.3, 3.96, 2.71, 4.19], 24: [0.8, 2.73, 1, 3.33, 2.7, 2.96, 3.29, 3.19], 29: [4.88, 1.55, 5.19, 1.83, 4.81, 2.17, 5.12, 2.45],
  },
};

/** Bir ok ya da yılanın izlediği eğri: başından ucuna eşit aralıklı noktalar. */
function egri(t: Tahta, link: Link): Nokta[] {
  const h = 100 / t.cols; const ok = isArrow(link);
  const kavis = t === KLASIK ? undefined : KAVIS[t.cols]?.[link.from];
  if (kavis) {
    const [x0, y0, x1, y1, x2, y2, x3, y3] = kavis.map((v) => v * h);
    const uzun = Math.hypot(x3 - x0, y3 - y0); const dalga = Math.max(2, Math.round(uzun / (h * 0.42)));
    return Array.from({ length: ADIM + 1 }, (_, i): Nokta => {
      const s = i / ADIM; const r = 1 - s;
      const dx = r * r * (x1 - x0) + 2 * r * s * (x2 - x1) + s * s * (x3 - x2); const dy = r * r * (y1 - y0) + 2 * r * s * (y2 - y1) + s * s * (y3 - y2); const n = Math.hypot(dx, dy) || 1;
      const yan = ok ? 0 : h * 0.045 * Math.sin(Math.PI * dalga * s) * Math.min(1, 6 * s, 6 * r);
      return { x: r ** 3 * x0 + 3 * r * r * s * x1 + 3 * r * s * s * x2 + s ** 3 * x3 - (dy / n) * yan, y: r ** 3 * y0 + 3 * r * r * s * y1 + 3 * r * s * s * y2 + s ** 3 * y3 + (dx / n) * yan };
    });
  }
  const a = yerBul(t, link.from); const b = yerBul(t, link.to);
  const boy = Math.hypot(b.x - a.x, b.y - a.y); const ux = (b.x - a.x) / boy; const uy = (b.y - a.y) / boy;
  // Halkanın altında karenin ismi durur: aşağıdan gelen ok da, aşağı inen yılanın başı da ismin altında kalır.
  const alt = (HALKA + 0.2 * Math.abs(uy)) * h;
  const bas = uy > 0 ? alt : HALKA * h;
  const son = link.to === t.goal ? boy * (1 - (levha(t).h * 1.35) / Math.abs(b.y - a.y)) : boy - (uy < 0 ? alt : HALKA * h);
  const [bukum, genlik, dalga] = KIVRIM[link.from] ?? [0, ok ? 0 : 0.13, 1];
  return Array.from({ length: ADIM + 1 }, (_, i): Nokta => {
    const s = i / ADIM; const d = bas + (son - bas) * s;
    const yan = h * (bukum * 4 * s * (1 - s) + genlik * Math.sin((Math.PI * (d - (dalga * h) / 2)) / (dalga * h)) * Math.min(1, 5 * s, 5 * (1 - s)));
    return { x: a.x + ux * d - uy * yan, y: a.y + uy * d + ux * yan };
  });
}

function hazirla(t: Tahta, link: Link): Cizgi {
  const h = 100 / t.cols; const ok = isArrow(link); const p = egri(t, link);
  const dik = p.map((_, i) => {
    const o = p[Math.max(0, i - 1)]; const s = p[Math.min(p.length - 1, i + 1)]; const n = Math.hypot(s.x - o.x, s.y - o.y) || 1;
    return { x: -(s.y - o.y) / n, y: (s.x - o.x) / n };
  });
  const yan = (i: number, w: number, ileri = 0): Nokta => ({ x: p[i].x + dik[i].x * w + dik[i].y * ileri, y: p[i].y + dik[i].y * w - dik[i].x * ileri });
  if (ok) {
    const z = p.length - 1; const uc = h * (t === KLASIK ? 0.21 : 0.17);
    let k = z; while (k > 0 && Math.hypot(p[k].x - p[z].x, p[k].y - p[z].y) < uc * 0.7) k--;
    const en = uc * 0.48; const tuy = [0, 0.36, 0.72].map((d) => yol([yan(0, en, uc * (d - 0.4)), yan(0, 0, uc * d), yan(0, -en, uc * (d - 0.4))])).join('');
    return { link, ok, govde: yol(p.slice(0, k + 1)), sirt: tuy, bas: yol([yan(z, 0), yan(z, uc * 0.48, -uc), yan(z, 0, -uc * 0.7), yan(z, -uc * 0.48, -uc)], true), gozler: [], goz: 0 };
  }
  const kalin = h * (t.cols === 10 ? 0.068 : 0.058);
  const en = (i: number) => { const s = i / ADIM; return kalin * (1 - s ** 1.7) * Math.min(1, 0.72 + s * 5) + h * 0.008; };
  const sol = p.map((_, i) => yan(i, en(i))); const sag = p.map((_, i) => yan(i, -en(i)));
  const b = kalin * 1.75;
  const kafa = [[-1.05, 0.55], [-0.45, 0.98], [0.35, 0.95], [1.05, 0.6], [1.5, 0]].map(([x, y]) => [x * b, y * b] as const);
  const q = (x: number, y: number) => { const n = yan(0, y, -x); return `${f(n.x)} ${f(n.y)}`; };
  // Başı gövdenin tersine, karedeki taşa bakar.
  const bas = `M${q(kafa[0][0], kafa[0][1])}C${q(kafa[1][0], kafa[1][1])} ${q(kafa[2][0], kafa[2][1])} ${q(kafa[3][0], kafa[3][1])}Q${q(kafa[4][0], kafa[3][1] * 0.6)} ${q(kafa[4][0], 0)}Q${q(kafa[4][0], -kafa[3][1] * 0.6)} ${q(kafa[3][0], -kafa[3][1])}C${q(kafa[2][0], -kafa[2][1])} ${q(kafa[1][0], -kafa[1][1])} ${q(kafa[0][0], -kafa[0][1])}Z`;
  return { link, ok, govde: yol([...sol, ...sag.reverse()], true), sirt: yol(p.slice(3, Math.round(ADIM * 0.86))), bas, gozler: [yan(0, b * 0.42, -b * 0.55), yan(0, -b * 0.42, -b * 0.55)], goz: b * 0.17 };
}

const hazir = new WeakMap<Tahta, Cizgi[]>();
export function cizgiler(t: Tahta): Cizgi[] {
  const once = hazir.get(t); if (once) return once;
  const list = [...t.snakes, ...t.arrows].map((l) => hazirla(t, l));
  hazir.set(t, list);
  return list;
}

/** Kareleri birbirine bağlayan altın yol ve üstündeki çiçeklerin yeri. */
export function altinYol(t: Tahta): { d: string; cicek: string } {
  const h = 100 / t.cols; let d = ''; const orta: Nokta[] = [];
  for (let n = 1; n < t.goal - 1; n++) {
    const a = yerBul(t, n); const b = yerBul(t, n + 1);
    if (a.y === b.y) { d += `M${f(a.x)} ${f(a.y)}H${f(b.x)}`; orta.push({ x: (a.x + b.x) / 2, y: a.y }); continue; }
    if (t === KLASIK) continue;
    const dis = a.x > 50 ? 1 : -1; const k = a.x + dis * h * 0.62;
    d += `M${f(a.x)} ${f(a.y)}C${f(k)} ${f(a.y)} ${f(k)} ${f(b.y)} ${f(b.x)} ${f(b.y)}`; orta.push({ x: a.x + dis * h * 0.465, y: (a.y + b.y) / 2 });
  }
  const son = yerBul(t, t.goal - 1); const dis = son.x > 50 ? 1 : -1; const { w, y } = levha(t);
  d += `M${f(son.x)} ${f(son.y)}C${f(son.x + dis * h * 0.62)} ${f(son.y)} ${f(son.x + dis * h * 0.5)} ${f(y)} ${f(son.x - dis * h * 0.15)} ${f(y)}H${f(50 + dis * w)}`;
  return { d, cicek: yol(orta) };
}

/** Osmanlı kitabelerindeki gibi iki ucu dilimli levha. */
export function kitabe({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
  const p = (dx: number, dy: number) => `${f(x + dx)} ${f(y + dy)}`;
  const kose = (sx: number, sy: number, out: boolean) => out
    ? `Q${p(sx * (w - h * 0.42), sy * h * 0.1)} ${p(sx * (w - h * 0.52), sy * h * 0.56)}Q${p(sx * (w - h * 0.95), sy * h * 0.5)} ${p(sx * (w - h * 1.05), sy * h)}`
    : `Q${p(sx * (w - h * 0.95), sy * h * 0.5)} ${p(sx * (w - h * 0.52), sy * h * 0.56)}Q${p(sx * (w - h * 0.42), sy * h * 0.1)} ${p(sx * w, 0)}`;
  return `M${p(-w, 0)}${kose(-1, -1, true)}L${p(w - h * 1.05, -h)}${kose(1, -1, false)}${kose(1, 1, true)}L${p(-(w - h * 1.05), h)}${kose(-1, 1, false)}Z`;
}
