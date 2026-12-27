import { describe, expect, it } from 'vitest';
import { altinYol, cizgiler } from '@/features/satranc/cizim';
import { ARROWS, GOAL, KLASIK, SNAKES, SQUARES, START, TAHTALAR, advance, linkAt, pointOf, square, yerBul, yolBul } from '@/lib/satranc';

describe('ariflerin satrancı', () => {
  it('has 101 fully explained squares in the order of the source board', () => {
    expect(SQUARES).toHaveLength(101);
    for (const s of SQUARES) for (const text of [s.ad, s.sade, s.anlam, s.soru]) expect(text?.trim()).toBeTruthy();
    const at = { 1: 'Zillet', 5: 'Nedâmet', 10: 'Rızâ', 18: 'Hacâlet', 47: 'Celâl', 54: 'Ahlâk-ı hamîde', 77: 'Vefâ', 81: 'Cemâl', 87: 'Muhabbet', 91: 'Gurûr', 100: 'Kazâ', 101: 'Visâl' };
    for (const [n, ad] of Object.entries(at)) expect(square(Number(n)).ad).toBe(ad);
  });
  it('sends arrows up and snakes down, never into another link', () => {
    expect(ARROWS).toHaveLength(13);
    expect(SNAKES).toHaveLength(13);
    for (const l of ARROWS) expect(l.to).toBeGreaterThan(l.from);
    for (const l of SNAKES) expect(l.to).toBeLessThan(l.from);
    const all = [...ARROWS, ...SNAKES];
    expect(new Set(all.map((l) => l.from)).size).toBe(26);
    for (const l of all) expect(linkAt(l.to)).toBeUndefined();
    expect(linkAt(START)).toBeUndefined();
  });
  it('finishes on or past the last square', () => {
    expect(advance(98, 6)).toBe(GOAL);
    expect(advance(5, 6)).toBe(11);
  });
  it('can always be finished in a reasonable number of turns', () => {
    let seed = 7;
    const roll = () => { seed = (seed * 48271) % 2147483647; return (seed % 6) + 1; };
    const turns = Array.from({ length: 2000 }, () => {
      let at = START; let count = 0;
      while (at < GOAL && count < 5000) { at = advance(at, roll() + roll()); at = linkAt(at)?.to ?? at; count++; }
      expect(at).toBe(GOAL);
      return count;
    }).sort((a, b) => a - b);
    expect(turns[1000]).toBeLessThan(25);
  });
  it('has a grown-up and a children’s board for every principle, all complete and playable', () => {
    expect(TAHTALAR).toHaveLength(18);
    expect(new Set(TAHTALAR.map((t) => t.id)).size).toBe(18);
    let seed = 11;
    const rand = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
    for (const t of TAHTALAR) {
      expect(t.squares).toHaveLength(t.cols * t.rows + 1);
      expect(t.goal).toBe(t.squares.length);
      for (const s of t.squares) {
        for (const text of [s.ad, s.anlam, s.soru]) expect(text?.trim(), `${t.id} ${s.n}`).toBeTruthy();
        expect(Boolean(s.resim), `${t.id} ${s.n}`).toBe(t.cocuk);
      }
      for (const l of [...t.arrows, ...t.snakes]) { expect(l.neden, t.id).toBeTruthy(); expect(yolBul(t, l.to)).toBeUndefined(); }
      for (const l of t.arrows) expect(l.to).toBeGreaterThan(l.from);
      for (const l of t.snakes) expect(l.to).toBeLessThan(l.from);
      const total = t.slices.reduce((sum, [, w]) => sum + w, 0);
      const turns = Array.from({ length: 300 }, () => {
        let at = t.start; let count = 0;
        while (at < t.goal && count < 2000) {
          let left = rand() * total; const value = t.slices.find(([, w]) => (left -= w) < 0)![0];
          at = Math.min(at + value, t.goal); at = yolBul(t, at)?.to ?? at; count++;
        }
        expect(at).toBe(t.goal);
        return count;
      }).sort((a, b) => a - b);
      expect(turns[150], t.id).toBeLessThan(25);
      expect(turns[150], t.id).toBeGreaterThan(4);
    }
  });
  it('draws every board like the original', () => {
    for (let n = 1; n <= 101; n++) expect(yerBul(TAHTALAR[0], n)).toEqual(pointOf(n));
  });
  it('walks the small boards back and forth, always to a neighbouring square', () => {
    for (const t of TAHTALAR) {
      if (t === KLASIK) continue;
      const h = 100 / t.cols;
      for (let n = 2; n < t.goal; n++) {
        const a = yerBul(t, n - 1); const b = yerBul(t, n);
        expect(Math.hypot(b.x - a.x, b.y - a.y), `${t.id} ${n}`).toBeCloseTo(h, 5);
      }
    }
  });
  it('draws each arrow and snake inside the board, between the squares it joins', () => {
    for (const t of TAHTALAR) {
      const h = 100 / t.cols; const height = (t.rows + 1) * h; const list = cizgiler(t);
      expect(list).toHaveLength(t.arrows.length + t.snakes.length);
      expect(altinYol(t).d).not.toMatch(/NaN|undefined|Infinity/);
      for (const c of list) {
        const name = `${t.id} ${c.link.from}`;
        for (const d of [c.govde, c.sirt, c.bas]) expect(d, name).not.toMatch(/NaN|undefined|Infinity/);
        const line = c.govde.match(/-?[\d.]+/g)!.map(Number);
        const points = Array.from({ length: line.length / 2 }, (_, i) => ({ x: line[2 * i], y: line[2 * i + 1] }));
        for (const p of points) { expect(p.x, name).toBeGreaterThan(0); expect(p.x, name).toBeLessThan(100); expect(p.y, name).toBeGreaterThan(0); expect(p.y, name).toBeLessThan(height); }
        const from = yerBul(t, c.link.from); const to = yerBul(t, c.link.to);
        // Yılanın gövdesi çift kenarlıdır: kuyruk ucu ortadadır.
        const first = points[0]; const last = points[c.ok ? points.length - 1 : points.length / 2 - 1];
        expect(Math.hypot(first.x - from.x, first.y - from.y), `${name} başı`).toBeLessThan(h * 0.75);
        if (c.link.to !== t.goal) expect(Math.hypot(last.x - to.x, last.y - to.y), `${name} ucu`).toBeLessThan(h * 0.75);
      }
    }
  });
  it('gives the big wheel the odds of two dice', () => {
    expect([...KLASIK.slices].sort((a, b) => a[0] - b[0])).toEqual(Array.from({ length: 11 }, (_, i) => [i + 2, 6 - Math.abs(i - 5)]));
  });
  it('places every square on the drawing', () => {
    expect(pointOf(1)).toEqual({ x: 5, y: 105 });
    expect(pointOf(100)).toEqual({ x: 95, y: 15 });
    expect(pointOf(101)).toEqual({ x: 50, y: 5 });
  });
});
