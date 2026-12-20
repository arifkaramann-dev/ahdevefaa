import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { hijriOf, suggestSpecialDays } from '../../src/lib/server/special-days';

describe('blessed day suggestions', () => {
  it('reads Umm al-Qura dates', () => {
    expect(hijriOf('2027-01-05')).toEqual({ day: 27, month: 7, year: 1448 });
  });

  it('places nights on the evening before and feasts on the day itself', () => {
    const days = suggestSpecialDays(new Date('2026-12-20T09:00:00Z'), 400);
    const find = (title: string) => days.find((day) => day.title.startsWith(title));
    expect(find('Miraç Kandili')).toMatchObject({ day: '2027-01-04', slot: 'evening' });
    expect(find('Berat Kandili')).toMatchObject({ day: '2027-01-22', slot: 'evening' });
    expect(find('Kurban Bayramı 1448')).toMatchObject({ day: '2027-05-16', slot: 'morning' });
    expect(find('Ramazan Bayramı Arefesi')?.day).toBe('2027-03-08');
    expect(new Set(days.map((day) => `${day.day}|${day.title}`)).size).toBe(days.length);
    expect(days.every((day) => day.message.length <= 500 && day.title.length <= 120)).toBe(true);
  });
});
