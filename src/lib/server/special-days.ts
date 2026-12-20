import 'server-only';

export type SpecialDaySuggestion = { day: string; slot: 'morning' | 'evening'; title: string; message: string };

const hijriFormat = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'UTC' });

/** Hijri (Umm al-Qura) day and month of a calendar date. */
export function hijriOf(isoDay: string): { day: number; month: number; year: number } {
  const parts = hijriFormat.formatToParts(new Date(`${isoDay}T12:00:00Z`));
  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  return { day: value('day'), month: value('month'), year: value('year') };
}

function addDays(isoDay: string, days: number): string {
  const date = new Date(`${isoDay}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function istanbulToday(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

type Rule = {
  title: string;
  message: string;
  slot: 'morning' | 'evening';
  /** For evening (night) greetings the Hijri date is the one that begins at sunset, i.e. tomorrow's. */
  match: (h: { day: number; month: number }, isoDay: string) => boolean;
};

const RULES: Rule[] = [
  { title: 'Hicrî Yılbaşı', slot: 'morning', match: (h) => h.month === 1 && h.day === 1, message: 'Hicrî yeni yılınız mübarek olsun. Yeni yıl, ahde vefanın tazelendiği hayırlı bir başlangıç olsun.' },
  { title: 'Aşure Günü', slot: 'morning', match: (h) => h.month === 1 && h.day === 10, message: 'Aşure gününüz mübarek olsun. Paylaştıkça bereketlenen sofralar, birbirine kenetlenen gönüller dileriz.' },
  { title: 'Mevlid Kandili', slot: 'evening', match: (h) => h.month === 3 && h.day === 12, message: 'Mevlid Kandiliniz mübarek olsun. Bu gece O’nu anarak, ahlâkını hayatımıza taşımaya niyet edelim.' },
  { title: 'Regaip Kandili', slot: 'evening', match: (h, isoDay) => h.month === 7 && h.day <= 7 && new Date(`${isoDay}T12:00:00Z`).getUTCDay() === 5, message: 'Regaip Kandiliniz mübarek olsun. Üç ayların bu ilk kandilinde dualarımız kabul, gönüllerimiz huzurlu olsun.' },
  { title: 'Miraç Kandili', slot: 'evening', match: (h) => h.month === 7 && h.day === 27, message: 'Miraç Kandiliniz mübarek olsun. Namazın miracımız olduğunu hatırlayarak bu geceyi ihya edelim.' },
  { title: 'Berat Kandili', slot: 'evening', match: (h) => h.month === 8 && h.day === 15, message: 'Berat Kandiliniz mübarek olsun. Bu gece af, arınma ve yeniden başlama gecesi olsun.' },
  { title: 'Ramazan-ı Şerif', slot: 'evening', match: (h) => h.month === 9 && h.day === 1, message: 'On bir ayın sultanı Ramazan-ı Şerif’e kavuştuk. İlk teravih ve sahurunuz mübarek olsun.' },
  { title: 'Kadir Gecesi', slot: 'evening', match: (h) => h.month === 9 && h.day === 27, message: 'Kadir Geceniz mübarek olsun. Bin aydan hayırlı bu gecede dualarınızda kardeşlerinizi de unutmayın.' },
  { title: 'Ramazan Bayramı Arefesi', slot: 'morning', match: (h) => h.month === 9 && h.day >= 29, message: 'Ramazan Bayramı arefeniz mübarek olsun. Küs olanla barışmak, uzaktakini aramak için güzel bir gün.' },
  { title: 'Ramazan Bayramı', slot: 'morning', match: (h) => h.month === 10 && h.day === 1, message: 'Ramazan Bayramınız mübarek olsun. Oruçlarınız ve dualarınız kabul, bayramınız sevdiklerinizle bereketli olsun.' },
  { title: 'Kurban Bayramı Arefesi', slot: 'morning', match: (h) => h.month === 12 && h.day === 9, message: 'Arefe gününüz mübarek olsun. Duaların kabul olduğu bu günde bütün ümmeti dualarımıza katalım.' },
  { title: 'Kurban Bayramı', slot: 'morning', match: (h) => h.month === 12 && h.day === 10, message: 'Kurban Bayramınız mübarek olsun. Kurbanlarınız kabul, bayramınız paylaşmanın sevinciyle dolu olsun.' },
];

/**
 * Upcoming blessed days computed from the Umm al-Qura calendar. Diyanet's
 * calendar can differ by a day, so these are suggestions an admin reviews.
 */
export function suggestSpecialDays(now: Date, horizonDays: number): SpecialDaySuggestion[] {
  const out: SpecialDaySuggestion[] = [];
  const start = istanbulToday(now);
  for (let offset = 1; offset <= horizonDays; offset += 1) {
    const day = addDays(start, offset);
    const tomorrow = addDays(day, 1);
    for (const rule of RULES) {
      const isoForRule = rule.slot === 'evening' ? tomorrow : day;
      const h = hijriOf(isoForRule);
      if (rule.title === 'Ramazan Bayramı Arefesi') {
        // Arefe is simply the day before 1 Şevvâl.
        const next = hijriOf(tomorrow);
        if (next.month === 10 && next.day === 1) out.push({ day, slot: rule.slot, title: `${rule.title} ${hijriOf(day).year}`, message: rule.message });
        continue;
      }
      if (rule.match(h, isoForRule)) out.push({ day, slot: rule.slot, title: `${rule.title} ${h.year}`, message: rule.message });
    }
  }
  return out;
}
