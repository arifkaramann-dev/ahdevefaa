import { describe, expect, it } from 'vitest';
import { ARROWS, GOAL, SNAKES, SQUARES, START, advance, linkAt, pointOf, square } from '@/lib/satranc';

describe('ariflerin satrancı', () => {
  it('has 101 fully explained squares in the order of the source board', () => {
    expect(SQUARES).toHaveLength(101);
    for (const s of SQUARES) for (const text of [s.ad, s.sade, s.anlam, s.soru]) expect(text.trim()).not.toBe('');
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
  it('places every square on the drawing', () => {
    expect(pointOf(1)).toEqual({ x: 5, y: 105 });
    expect(pointOf(100)).toEqual({ x: 95, y: 15 });
    expect(pointOf(101)).toEqual({ x: 50, y: 5 });
  });
});
