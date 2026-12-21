import { describe, expect, it } from 'vitest';
import { CITIES, formatTime, prayerTimes } from '../../src/lib/prayer-times';

describe('prayer times', () => {
  it('gives plausible Istanbul times in summer and winter', () => {
    const june = prayerTimes(41.01, 28.98, '2026-06-21');
    expect(formatTime(june.Öğle)).toMatch(/^13:0\d$/);
    expect(formatTime(june.Akşam) >= '20:3').toBe(true);
    expect(formatTime(june.Sabah) <= '03:3').toBe(true);
    const december = prayerTimes(41.01, 28.98, '2026-12-21');
    expect(formatTime(december.Akşam)).toMatch(/^17:3\d$/);
    expect(formatTime(december.Öğle)).toMatch(/^13:0\d$/);
  });
  it('keeps the order of the day', () => {
    const t = prayerTimes(39.93, 32.86, '2026-03-20');
    const order = [t.Sabah, t.Güneş, t.Öğle, t.İkindi, t.Akşam, t.Yatsı].map((d) => d.getTime());
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
  it('lists all 81 provinces', () => {
    expect(CITIES).toHaveLength(81);
  });
});
