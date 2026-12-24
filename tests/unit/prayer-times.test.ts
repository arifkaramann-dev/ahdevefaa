import { describe, expect, it } from 'vitest';
import { CITIES, formatTime, prayerTimes } from '../../src/lib/prayer-times';

describe('prayer times', () => {
  it('gives plausible Istanbul times in summer and winter', () => {
    const june = prayerTimes(41.01, 28.98, '2026-06-21');
    expect(formatTime(june.Öğle)).toMatch(/^13:1\d$/); // Diyanet, 21 Haziran
    expect(formatTime(june.Akşam) >= '20:3').toBe(true);
    expect(formatTime(june.Sabah) <= '03:3').toBe(true);
    const december = prayerTimes(41.01, 28.98, '2026-12-21');
    expect(formatTime(december.Akşam)).toMatch(/^17:4\d$/);
    expect(formatTime(december.Öğle)).toMatch(/^13:0\d$/);
  });
  it('keeps the order of the day', () => {
    const t = prayerTimes(39.93, 32.86, '2026-03-20');
    const order = [t.Sabah, t.Güneş, t.Öğle, t.İkindi, t.Akşam, t.Yatsı].map((d) => d.getTime());
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
  it('stays within a minute of the Diyanet calendar', () => {
    const minutes = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));
    const official: Array<[number, number, string[]]> = [
      [41.01, 28.98, ['06:47', '08:20', '13:08', '15:27', '17:47', '19:14']],
      [39.93, 32.86, ['06:30', '08:01', '12:53', '15:14', '17:35', '19:00']],
      [38.42, 27.14, ['06:51', '08:19', '13:16', '15:42', '18:02', '19:25']],
    ];
    for (const [lat, lon, expected] of official) {
      const t = prayerTimes(lat, lon, '2026-12-24');
      [t.Sabah, t.Güneş, t.Öğle, t.İkindi, t.Akşam, t.Yatsı].forEach((at, i) => {
        expect(Math.abs(minutes(formatTime(at)) - minutes(expected[i]))).toBeLessThanOrEqual(1);
      });
    }
  });
  it('lists all 81 provinces', () => {
    expect(CITIES).toHaveLength(81);
  });
});
