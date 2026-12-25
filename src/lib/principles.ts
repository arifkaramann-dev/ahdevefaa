// The eight principles are the spine of Ahde Vefa: every room of the dergâh
// belongs to one of them, and every room opens with a word from the tradition.
//
// Quotations: only verses (sura and verse given), hadith from the two Sahîh
// collections (book chapters named, no numbers guessed) and lines whose author
// is certain (Yunus Emre's Dîvân, Mevlânâ's Mesnevî). No invented aphorisms,
// no uncertain attributions. Verse renderings are plain, literal Turkish, not
// copied from a particular published translation.

export type Quote = { text: string; source: string };
export type Room = { href: string; title: string; quote: Quote };
export type Principle = {
  slug: string;
  numeral: string;
  name: string;
  meaning: string;
  quote: Quote;
  rooms: Room[];
};

const ayet = (sure: string, verse: string) => `${sure}, ${verse}`;

export const PRINCIPLES: Principle[] = [
  {
    slug: 'vefa', numeral: 'I', name: 'Vefa',
    meaning: 'Verilen söze ve kurulan bağa sadakat.',
    quote: { text: 'Ahdi yerine getirin; çünkü ahitten sorulacaktır.', source: ayet('İsrâ', '34') },
    rooms: [
      { href: '/ahit', title: 'Ahitlerim', quote: { text: 'Ahitleştiğinizde Allah’ın ahdini yerine getirin; pekiştirdiğiniz yeminleri bozmayın.', source: ayet('Nahl', '91') } },
      { href: '/teacher', title: 'Hocam', quote: { text: 'Sana öğretilenden bana doğruyu öğretmen için sana uyabilir miyim?', source: `Hz. Mûsâ’nın Hızır’a sözü — ${ayet('Kehf', '66')}` } },
      { href: '/letters', title: 'Mektuplar', quote: { text: 'Söz ola kese savaşı, söz ola kestire başı;\nsöz ola ağulu aşı bal ile yağ ede bir söz.', source: 'Yunus Emre' } },
    ],
  },
  {
    slug: 'ilim', numeral: 'II', name: 'İlim',
    meaning: 'Doğru kaynaktan, usulüyle öğrenmek.',
    quote: { text: 'De ki: Hiç bilenlerle bilmeyenler bir olur mu?', source: ayet('Zümer', '9') },
    rooms: [
      { href: '/meclis', title: 'Okuma Meclisi', quote: { text: 'Yaratan Rabbinin adıyla oku.', source: ayet('Alak', '1') } },
      { href: '/conversations', title: 'Sohbetler', quote: { text: 'Onlar sözü dinler, en güzeline uyarlar.', source: ayet('Zümer', '18') } },
      { href: '/library', title: 'Kütüphane', quote: { text: 'Rabbim, ilmimi artır.', source: ayet('Tâhâ', '114') } },
    ],
  },
  {
    slug: 'irfan', numeral: 'III', name: 'İrfan',
    meaning: 'Bilginin kalpte hâle dönüşmesi.',
    quote: { text: 'Onlara ufuklarda ve kendi nefislerinde âyetlerimizi göstereceğiz.', source: ayet('Fussilet', '53') },
    rooms: [
      { href: '/dreams', title: 'Rüya defteri', quote: { text: 'Mü’minin rüyası, nübüvvetin kırk altı cüzünden bir cüzdür.', source: 'Buhârî, Ta‘bîr; Müslim, Rü’yâ' } },
      { href: '/books', title: 'Kitaplığım', quote: { text: 'İlim ilim bilmektir, ilim kendin bilmektir;\nsen kendini bilmezsin, ya nice okumaktır.', source: 'Yunus Emre' } },
      { href: '/satranc', title: 'Ariflerin satrancı', quote: { text: 'İnsan için ancak çalıştığının karşılığı vardır.', source: ayet('Necm', '39') } },
    ],
  },
  {
    slug: 'edep', numeral: 'IV', name: 'Edep',
    meaning: 'Söze, kişiye ve yola gösterilen özen.',
    quote: { text: 'Allah’tan edebe muvaffak olmayı dileyelim; edepsiz kişi Rabbin lütfundan mahrum kalır.', source: 'Mevlânâ, Mesnevî, I' },
    rooms: [
      { href: '/rules', title: 'Adab', quote: { text: 'Müslüman, elinden ve dilinden Müslümanların emin olduğu kimsedir.', source: 'Buhârî, Îmân; Müslim, Îmân' } },
      { href: '/privacy', title: 'Mahremiyet', quote: { text: 'Birbirinizin gizli hâllerini araştırmayın.', source: ayet('Hucurât', '12') } },
    ],
  },
  {
    slug: 'muhabbet', numeral: 'V', name: 'Muhabbet',
    meaning: 'Karşılık beklemeyen gönül bağı.',
    quote: { text: 'Birbirinizi sevmedikçe iman etmiş olmazsınız. Size, yaptığınızda birbirinizi seveceğiniz bir şey söyleyeyim mi? Aranızda selamı yayın.', source: 'Müslim, Îmân' },
    rooms: [
      { href: '/community', title: 'Kardeşlik', quote: { text: 'Mü’minler ancak kardeştir.', source: ayet('Hucurât', '10') } },
      { href: '/ilahiler', title: 'İlahiler', quote: { text: 'Aşkın aldı benden beni, bana seni gerek seni;\nben yanarım dün ü gün, bana seni gerek seni.', source: 'Yunus Emre' } },
    ],
  },
  {
    slug: 'tezkiye', numeral: 'VI', name: 'Tezkiye',
    meaning: 'Nefsi tanımak ve arındırmak.',
    quote: { text: 'Nefsini arındıran kurtuluşa ermiştir; onu örtüp kirleten ise ziyana uğramıştır.', source: ayet('Şems', '9–10') },
    rooms: [
      { href: '/reflections', title: 'Muhasebe', quote: { text: 'Ey iman edenler! Allah’tan sakının; herkes yarın için ne hazırladığına baksın.', source: ayet('Haşr', '18') } },
      { href: '/journey?alan=kayitlar', title: 'Hâl defteri', quote: { text: 'Nefsini arındıran kurtuluşa ermiştir.', source: ayet('Şems', '9') } },
    ],
  },
  {
    slug: 'istikamet', numeral: 'VII', name: 'İstikamet',
    meaning: 'Az da olsa devamlı, dosdoğru yürümek.',
    quote: { text: 'Emrolunduğun gibi dosdoğru ol.', source: ayet('Hûd', '112') },
    rooms: [
      { href: '/journey', title: 'Bugün', quote: { text: 'Amellerin Allah’a en sevimli olanı, az da olsa devamlı olanıdır.', source: 'Buhârî, Rikâk; Müslim, Salâtü’l-müsâfirîn' } },
      { href: '/wirds', title: 'Vird defteri', quote: { text: 'Bilesiniz ki kalpler ancak Allah’ı anmakla huzur bulur.', source: ayet('Ra‘d', '28') } },
    ],
  },
  {
    slug: 'hizmet', numeral: 'VIII', name: 'Hizmet',
    meaning: 'Bir başkasının yükünü taşımak.',
    quote: { text: 'İyilik ve takva üzerinde yardımlaşın; günah ve düşmanlık üzerinde yardımlaşmayın.', source: ayet('Mâide', '2') },
    rooms: [
      { href: '/hizmet-panosu', title: 'Hizmet panosu', quote: { text: 'Kul, kardeşinin yardımında olduğu sürece Allah da onun yardımındadır.', source: 'Müslim, Zikir' } },
      { href: '/dergah', title: 'Dergâh akışı', quote: { text: 'Mü’min mü’min için, parçaları birbirini tutan bir bina gibidir.', source: 'Buhârî, Salât; Müslim, Birr' } },
      { href: '/events', title: 'Buluşmalar', quote: { text: 'Gelin tanış olalım, işi kolay kılalım;\nsevelim sevilelim, bu dünya kimseye kalmaz.', source: 'Yunus Emre' } },
    ],
  },
];

export const principleBySlug = (slug: string) => PRINCIPLES.find((p) => p.slug === slug);

/** The principle and room a path belongs to (query strings ignored unless the room needs one). */
export function placeOf(path: string): { principle: Principle; room?: Room } | undefined {
  for (const principle of PRINCIPLES) {
    if (path === `/${principle.slug}`) return { principle };
    const room = principle.rooms.find((r) => r.href === path) ?? principle.rooms.find((r) => r.href.split('?')[0] === path && !r.href.includes('?'));
    if (room) return { principle, room };
  }
  if (path === '/messages') return { principle: PRINCIPLES[4], room: PRINCIPLES[4].rooms[0] };
  return undefined;
}

/** Haftanın ilkesi için her ilkenin bir ameli ve bir muhasebe sorusu var. Sözler bizim değil, yalnızca öneri. */
export const PRACTICE: Record<string, { amel: string; soru: string }> = {
  vefa: { amel: 'Uzun zamandır aramadığın birini ara.', soru: 'Verdiğim bir sözü unuttum mu?' },
  ilim: { amel: 'Her gün kaynağı belli bir sayfa oku.', soru: 'Bugün neyi öğrendim, neyi yanlış bildiğimi fark ettim?' },
  irfan: { amel: 'Okuduğun bir satırı gün içinde hatırla, üzerine düşün.', soru: 'Bildiğim bir şey bugün hâlime dokundu mu?' },
  edep: { amel: 'Bu hafta kimsenin arkasından konuşma.', soru: 'Bugün dilim birini incitti mi?' },
  muhabbet: { amel: 'Her gün bir kardeşine selam gönder.', soru: 'Bugün kimin gönlünü hoş ettim?' },
  tezkiye: { amel: 'Akşam beş dakika günü gözden geçir.', soru: 'Bugün nefsimin hangi isteğine uydum?' },
  istikamet: { amel: 'Küçük bir ameli her gün aynı vakitte yap.', soru: 'Bugün başladığım işi bitirdim mi?' },
  hizmet: { amel: 'Bu hafta karşılık beklemeden birinin bir işini gör.', soru: 'Bugün kimin yükünü hafifletebildim?' },
};

/** Sekiz haftalık döngü: her pazartesi sıradaki ilke nöbete girer. Herkes aynı hafta aynı ilkede durur. */
export function weeklyPrinciple(date = new Date()): Principle {
  const monday = new Date(date);
  monday.setHours(12, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const epoch = new Date(2026, 0, 5, 12); // bir pazartesi
  const weeks = Math.round((monday.getTime() - epoch.getTime()) / (7 * 86_400_000));
  return PRINCIPLES[((weeks % 8) + 8) % 8];
}

export const PRINCIPLE_OPTIONS = PRINCIPLES.map((p) => ({ value: p.slug, label: `${p.numeral} · ${p.name}` }));
