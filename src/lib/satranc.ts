// Ariflerin satrancı (Şatranc-ı Urefâ): the Sufi ancestor of snakes and ladders.
//
// Square names, their order, and all 13 arrows and 13 snakes follow the Ottoman
// board reproduced in: E. Hatun, Y. Söylemez, B. Arıcı, "Satranc-ı Urefa
// Oyununun Okul Öncesi Dönemde Değerler Eğitiminde Kullanımına Yönelik Örnek
// Bir Çalışma", EKEV Akademi Dergisi 65 (2016), Şekil 1.
// The plain-Turkish names, meanings and questions are ours, not the board's.

import { PRINCIPLES } from './principles';
import { COCUK_YOLLARI, ILKE_METINLERI, KONU_YOLLARI, VISAL_COCUK, type Metin } from './satranc-konular';

export type Square = { n: number; ad: string; sade?: string; anlam: string; soru: string; resim?: string };
export type Link = { from: number; to: number; neden: string };

const ROWS: [ad: string, sade: string, anlam: string, soru: string][] = [
  ['Zillet', 'Düşkünlük', 'İnsanın kendi değerini yitirmesi.', 'Kendini en küçülmüş hissettiğinde seni ne ayağa kaldırdı?'],
  ['Teessüf', 'Üzülme', 'Olan bir şeye içten üzülmek.', 'Bugün neye üzüldün?'],
  ['Recâ', 'Umut', 'Allah’ın rahmetinden ümit kesmemek.', 'Şu sıra neyi umuyorsun?'],
  ['Gavga', 'Kavga', 'Gürültü, çekişme.', 'Son tartışmanda haklı çıkmak mı istedin, anlaşmak mı?'],
  ['Nedâmet', 'Pişmanlık', 'Yanlışını görüp içten pişman olmak.', 'Bugün olsa neyi farklı yapardın?'],
  ['Adâvet', 'Düşmanlık', 'Birine karşı düşmanlık beslemek.', 'Kırgınlığın ne zaman düşmanlığa döndüğünü fark eder misin?'],
  ['Hicrân', 'Ayrılık acısı', 'Sevdiğinden ayrı düşmenin sızısı.', 'Kimi özlüyorsun?'],
  ['Gurbet', 'Yabanda olmak', 'Yurdundan ya da kendinden uzak kalmak.', 'Kendini nerede evinde hissedersin?'],
  ['Karâr', 'Karar', 'Bir yerde sabit durmak, kararlı olmak.', 'Hangi kararının arkasında duruyorsun?'],
  ['Rızâ', 'Hoşnutluk', 'Başına gelene gönülden razı olmak.', 'Neyi değiştiremeyeceğini kabul ettin?'],
  ['Sohbet-i seg', 'Kötü arkadaşlık', 'İnsanı aşağı çeken çevre.', 'Kimin yanından ağırlaşarak ayrılıyorsun?'],
  ['Mihnet', 'Sıkıntı', 'Dert, eziyet.', 'Sıkıntın sana ne öğretti?'],
  ['Dûzah', 'Cehennem', 'Azap yeri; burada insanın içini yakan hâl.', 'İçini en çok ne yakıyor?'],
  ['Zevâl', 'Sona erme', 'Yükselen bir şeyin inişe geçmesi.', 'Geçici olduğunu unuttuğun ne var?'],
  ['Ta‘n-ı halk', 'Kınanma', 'İnsanların ayıplaması, çekiştirmesi.', '“El ne der?” diye neden vazgeçtin?'],
  ['Zahmet', 'Zahmet', 'Emek isteyen güçlük.', 'Zahmetine değen bir şey söyler misin?'],
  ['Meşakkat', 'Ağır yük', 'Uzun süren zorluk, yorgunluk.', 'Yükünü kiminle paylaşıyorsun?'],
  ['Hacâlet', 'Utanç', 'Yaptığından utanmak.', 'Utanmak sana bir şey öğretti mi?'],
  ['Adem', 'Yokluk', 'Hiçlik, var olmama.', 'Neyin yokluğu sana kıymetini gösterdi?'],
  ['Ârzû', 'İstek', 'Bir şeyi gönülden istemek.', 'En çok istediğin şeyi neden istiyorsun?'],
  ['İstiğnâ', 'Kimseye muhtaç olmama', 'Tok gözlülük; aşırısı, kendini herkesten uzak ve üstün görmek.', 'Yardım istemek sana neden zor gelir?'],
  ['Kîn', 'Kin', 'Öfkeyi içinde saklamak.', 'İçinde hâlâ taşıdığın bir öfke var mı?'],
  ['Hased', 'Kıskançlık', 'Başkasındaki nimetin yok olmasını istemek.', 'Kimin sevincine sevinmekte zorlandın?'],
  ['Cefâ', 'Eziyet görme', 'Haksızlığa, sıkıntıya uğramak.', 'Zor bir dönemden nasıl çıktın?'],
  ['Merhamet', 'Merhamet', 'Acıyıp iyilik etmek.', 'En son kime merhamet ettin?'],
  ['Zamân', 'Zaman', 'Akıp giden vakit.', 'Bugün vaktin nereye gitti?'],
  ['Fırsat', 'Fırsat', 'Elverişli an.', 'Hangi iyiliği erteliyorsun?'],
  ['Eyyâm', 'Günler', 'Gelip geçen günler.', 'Hangi gününü yeniden yaşamak isterdin?'],
  ['Rakîb', 'Rakip', 'Aynı şeyi isteyen, yarıştığın kişi.', 'Kendini kiminle kıyaslıyorsun?'],
  ['Devâm', 'Devamlılık', 'Başladığını sürdürmek.', 'Az da olsa her gün yaptığın ne var?'],
  ['Safâ', 'Gönül rahatlığı', 'İç huzuru, duruluk.', 'Gönlün en son ne zaman rahattı?'],
  ['Ağyâr', 'Yabancılar', 'Dost olmayanlar; gönlü asıl sevgiden alıkoyanlar.', 'Dikkatini en çok ne dağıtıyor?'],
  ['Akl', 'Akıl', 'Düşünüp tartma gücü.', 'Aklının yetmediği yerde ne yaparsın?'],
  ['Nifâk', 'İkiyüzlülük', 'İçi başka, dışı başka olmak.', 'Nerede olduğundan farklı görünüyorsun?'],
  ['İntizâr', 'Bekleyiş', 'Umutla beklemek.', 'Neyi bekliyorsun?'],
  ['Encâm', 'Son', 'Bir işin varacağı yer.', 'Bugünkü yolun nereye varır?'],
  ['Fikr', 'Düşünce', 'Derin düşünmek, tefekkür.', 'Son günlerde aklından çıkmayan ne?'],
  ['Aşk', 'Aşk', 'Gönlü bütünüyle saran sevgi.', 'Neyi yaparken kendini unutursun?'],
  ['Sevdâ', 'Tutku', 'İnsanı kendinden alan düşkünlük.', 'Hangi düşkünlük seni yönetiyor?'],
  ['Sitem', 'Sitem', 'Haksızlık; kırgınlığını söylemek.', 'Söyleyemediğin bir sitem var mı?'],
  ['Âzâr', 'İncinme', 'Kırılmak, gönlün incinmesi.', 'Seni inciten şeyi kime anlattın?'],
  ['Tesyâr', 'Yola çıkma', 'Yürümek, yolculuk etmek.', 'Seni değiştiren bir yolculuk oldu mu?'],
  ['Kemâl', 'Olgunluk', 'Eksiği kalmamış olma hâli.', '“Ben oldum” dediğin bir konu var mı?'],
  ['Ârâm', 'Dinlenme', 'Durup soluklanmak, sükûn.', 'Nasıl dinlenirsin?'],
  ['İttisâf', 'Huy edinme', 'Bir güzel özelliği kendine huy yapmak.', 'Hangi huyu edinmek istersin?'],
  ['Kûy-i cânân', 'Sevgilinin mahallesi', 'Sevilene yakın yer.', 'Sana Allah’ı hatırlatan bir yer var mı?'],
  ['Celâl', 'Hiddet', 'Ululuk, heybet; insanda öfke olarak görünür.', 'Öfkelenince ilk ne yaparsın?'],
  ['Firkat', 'Ayrı kalma', 'Dosttan uzak düşmek.', 'Aranın açıldığı bir dostun var mı?'],
  ['Ümîd', 'Ümit', 'İyi bir şeyin geleceğine güvenmek.', 'Sana kim ümit veriyor?'],
  ['Haslet', 'Huy', 'İnsanın yaratılışındaki özellik.', 'Seni tanıyan hangi huyunu söyler?'],
  ['Selâmet', 'Esenlik', 'Tehlikeden kurtulup güvende olmak.', 'Kendini kimin yanında güvende hissedersin?'],
  ['Zevk-i dil', 'Gönül tadı', 'Gönlün aldığı manevî lezzet.', 'Gönlüne ne iyi gelir?'],
  ['Terahhum', 'Acıma', 'Zorda olana şefkatle bakmak.', 'Bugün kimin hâlini fark ettin?'],
  ['Ahlâk-ı hamîde', 'Güzel ahlak', 'Övülmeye değer huylar.', 'Kimin ahlakına imrenirsin?'],
  ['Afv', 'Bağışlama', 'Hakkın varken affetmek.', 'Kimi affetmek sana iyi gelirdi?'],
  ['Tecrübe', 'Tecrübe', 'Yaşayarak öğrenmek.', 'Hayat sana neyi zor yoldan öğretti?'],
  ['Kesret', 'Çokluk', 'Dünyanın kalabalığı, dağınıklığı.', 'Hayatında neyi azaltmak istersin?'],
  ['Hasret', 'Özlem', 'Uzakta olanı özlemek.', 'Neyin özlemini çekiyorsun?'],
  ['Haml', 'Yük taşıma', 'Bir yükü üstlenmek.', 'Kimin yükünü taşıdın?'],
  ['Sadâkat', 'Bağlılık', 'Dostluğunda sağlam ve içten olmak.', 'Zor gününde yanında kim kaldı?'],
  ['Tecellî', 'Görünme', 'İlahî kudretin eserlerinde belirmesi.', 'Bugün neye bakıp hayret ettin?'],
  ['Nazar', 'Bakış', 'Dikkatle ve ibretle bakmak.', 'Uzun zamandır bakıp da görmediğin ne var?'],
  ['Tesellî', 'Teselli', 'Acıyı hafifleten söz ya da hâl.', 'Seni en iyi ne teselli eder?'],
  ['Uşşâk', 'Âşıklar', 'Gönlünü sevgiye verenler.', 'Bir işi aşkla yapan kimi tanıyorsun?'],
  ['Sahrâ-yı cünûn', 'Delilik çölü', 'Aşkın aklı aştığı yer.', 'Sevdiğin için yaptığın en çılgın şey neydi?'],
  ['Ahd-i necât', 'Kurtuluş sözü', 'Kurtuluş için verilen söz.', 'Kendine verdiğin hangi sözü tuttun?'],
  ['Şüphe', 'Şüphe', 'Emin olamamak, içe düşen kuşku.', 'Şüphe seni aramaya mı götürür, vazgeçmeye mi?'],
  ['Şûriş', 'Karışıklık', 'İçin karışması, coşup taşması.', 'İçin karışınca ne yaparsın?'],
  ['Güzel', 'Güzel', 'Gönlü çeken, hoşa giden.', 'Bugün gördüğün en güzel şey neydi?'],
  ['İttihâd', 'Birlik', 'Gönüllerin bir olması.', 'Kiminle aynı şeye gönül verdin?'],
  ['Evhâm', 'Kuruntu', 'Olmayan şeyden kaygılanmak.', 'Hangi korkun hiç gerçekleşmedi?'],
  ['Rü’yet', 'Görme', 'Gerçeği olduğu gibi görmek.', 'Kendinde en geç gördüğün şey neydi?'],
  ['Aşk-ı mecâzî', 'Yaratılana sevgi', 'Bir insana, geçici olana duyulan aşk.', 'Birini sevmek seni nasıl değiştirdi?'],
  ['Kerem', 'Cömertlik', 'Karşılık beklemeden vermek.', 'Sana yapılan hangi iyiliği unutmazsın?'],
  ['Vicdân', 'Vicdan', 'İçindeki doğruyu ve yanlışı söyleyen ses.', 'Vicdanın bugün sana ne dedi?'],
  ['Ferah', 'Ferahlık', 'Gönlün açılması, sevinç.', 'Seni ne ferahlatır?'],
  ['Vefâ', 'Vefa', 'Sözüne ve dostuna bağlı kalmak.', 'Kime bir vefa borcun var?'],
  ['Devâm', 'Devamlılık', 'Yolda kalmak, bırakmamak.', 'Vazgeçmek üzereyken seni ne tuttu?'],
  ['Mücâhede', 'Gayret', 'Nefsin isteğine karşı çabalamak.', 'Şu sıra kendinde neyle uğraşıyorsun?'],
  ['Mahv', 'Benliği silme', '“Ben” demekten geçmek.', 'Adın anılmadan yaptığın bir iyilik var mı?'],
  ['Cemâl', 'Güzellik', 'İlahî güzellik; güzel ahlakın yüze vurması.', 'Kimin yüzünde huzur görürsün?'],
  ['Şefkat', 'Şefkat', 'Koruyarak, incitmeden sevmek.', 'Kendine şefkat gösterir misin?'],
  ['Edeb', 'Edep', 'Yerini, sözünü ve sınırını bilmek.', 'Hangi davranışta edebi gördün?'],
  ['Esrâr', 'Sırlar', 'Herkese söylenmeyen, ehline açılan.', 'Sana emanet edilen bir sırrı nasıl korursun?'],
  ['Neşât', 'Neşe', 'İçten gelen canlılık, sevinç.', 'Seni ne neşelendirir?'],
  ['Sabr', 'Sabır', 'Zorluk karşısında dayanıp yoldan dönmemek.', 'Şu an neye sabrediyorsun?'],
  ['Muhabbet', 'Sevgi', 'Karşılık beklemeyen gönül bağı.', 'Sevdiğini en son kime söyledin?'],
  ['Müşâhede', 'Gönülle görme', 'Hakikati kalp gözüyle görmek.', 'Gözünün önündeki hangi nimeti yeni fark ettin?'],
  ['İzzet', 'Değer', 'Gerçek itibar, şeref.', 'İnsana değerini ne verir?'],
  ['Vahdet', 'Bir’i bilme', 'Çokluğun ardında Allah’ın birliğini bilmek.', 'Dağılan gönlünü ne toplar?'],
  ['Gurûr', 'Kibir', 'Kendini büyük görmek, kendine aldanmak.', 'En çok neyinle övünüyorsun?'],
  ['İftihâr', 'Övünme', 'Bir şeyden kıvanç duymak.', 'Şükretmekle övünmek arasında ne fark var?'],
  ['Rağbet', 'Gönülden yönelme', 'Bir şeyi isteyerek ona yönelmek.', 'Gönlün en çok neye meylediyor?'],
  ['Aşk-ı hakîkî', 'Allah sevgisi', 'Bütün sevgilerin aslı olan sevgi.', 'Allah’ı sevmek gününde neyi değiştirir?'],
  ['Maksûd', 'Asıl istenen', 'Yolun sonunda aranan.', 'Bütün isteklerinin ardında asıl ne arıyorsun?'],
  ['Hâl', 'Hâl', 'Gönle gelip geçen manevî duygu.', 'Şu an hâlin nasıl?'],
  ['Mürüvvet', 'İnsanlık', 'İyiliği insanlığın gereği bilmek.', 'Sana insanlığı kim öğretti?'],
  ['Bâd-ı aşk', 'Aşk rüzgârı', 'Gönlü önüne katıp götüren sevgi.', 'Seni en son ne heyecanlandırdı?'],
  ['Hâlet', 'Bulunulan hâl', 'İnsanın içinde bulunduğu durum.', 'Bugünkü hâline bir ad versen ne olurdu?'],
  ['Kazâ', 'Takdirin gelişi', 'Allah’ın takdir ettiğinin gerçekleşmesi.', 'Planın bozulduğunda ne yaparsın?'],
  ['Visâl', 'Kavuşma', 'Yolun sonu: sevilene kavuşmak.', 'Bu yolda en çok hangi kare sana dokundu?'],
];

export const SQUARES: Square[] = ROWS.map(([ad, sade, anlam, soru], i) => ({ n: i + 1, ad, sade, anlam, soru }));
export const GOAL = 101;
/** Yol pişmanlıkla açılır. Geleneksel oyunda bu kareye girmek için beklenir; burada herkes oradan başlar. */
export const START = 5;

export const ARROWS: Link[] = [
  { from: 24, to: 31, neden: 'Çekilen cefa, gönlü rahatlığa çıkarır.' },
  { from: 27, to: 46, neden: 'Fırsatı bilen, sevdiğine yaklaşır.' },
  { from: 38, to: 65, neden: 'Aşk, aklın sınırını aşırır.' },
  { from: 41, to: 62, neden: 'İncinen gönül, daha dikkatli bakar.' },
  { from: 42, to: 53, neden: 'Yola çıkan, başkasının hâlini görür.' },
  { from: 54, to: 81, neden: 'Güzel ahlak insanı güzelleştirir.' },
  { from: 60, to: 76, neden: 'Bağlılık gönle ferahlık verir.' },
  { from: 73, to: 94, neden: 'Yaratılanı sevmek, Yaradan’ı sevmeye götürür.' },
  { from: 77, to: 84, neden: 'Sırlar vefalı olana açılır.' },
  { from: 79, to: 88, neden: 'Gayret edenin gönül gözü açılır.' },
  { from: 80, to: 89, neden: '“Ben” demeyen, gerçek değeri bulur.' },
  { from: 86, to: 95, neden: 'Sabreden aradığına erer.' },
  { from: 87, to: 101, neden: 'Muhabbet doğrudan kavuşturur.' },
];

export const SNAKES: Link[] = [
  { from: 11, to: 2, neden: 'Kötü arkadaşlığın sonu üzüntüdür.' },
  { from: 21, to: 3, neden: 'Kendini kimseye muhtaç görmeyen, yeniden ummayı öğrenir.' },
  { from: 22, to: 13, neden: 'Kin, önce taşıyanı yakar.' },
  { from: 23, to: 12, neden: 'Kıskanan, sıkıntıyı kendine çeker.' },
  { from: 29, to: 6, neden: 'Yarışmak düşmanlığa döner.' },
  { from: 32, to: 4, neden: 'Gönlü dağılan, çekişmeye düşer.' },
  { from: 33, to: 5, neden: 'Yalnız aklına güvenen, pişman olur.' },
  { from: 34, to: 7, neden: 'İkiyüzlülük dostları ayırır.' },
  { from: 39, to: 15, neden: 'Tutkusunun peşinde giden, dile düşer.' },
  { from: 43, to: 14, neden: '“Oldum” diyen, inişe geçer.' },
  { from: 47, to: 18, neden: 'Öfkeyle kalkan, utançla oturur.' },
  { from: 91, to: 1, neden: 'Kibir insanı en başa düşürür.' },
  { from: 100, to: 10, neden: 'Takdir gelince yol rızadan geçer.' },
];

const LINKS = new Map([...ARROWS, ...SNAKES].map((l) => [l.from, l]));
export const square = (n: number): Square => SQUARES[Math.min(Math.max(n, 1), GOAL) - 1];
export const linkAt = (n: number): Link | undefined => LINKS.get(n);
export const isArrow = (l: Link) => l.to > l.from;
/** Çarkla varılan kare. Fazla gelen sayı oyunu uzatmaz, yol tamamlanır. */
export const advance = (from: number, roll: number) => Math.min(from + roll, GOAL);

/** Tahtadaki yer, yüzde değil 100×110 birimlik çizim alanında. 1 sol altta, her sıra soldan başlar; Visâl en üstte ortada. */
export function pointOf(n: number): { x: number; y: number } {
  if (n >= GOAL) return { x: 50, y: 5 };
  return { x: ((n - 1) % 10) * 10 + 5, y: 105 - Math.floor((n - 1) / 10) * 10 };
}

// ---------------------------------------------------------------------------
// Tahtalar: büyük oyun, çocuk oyunu ve sekiz ilkenin ikişer tahtası.

export type Slice = [value: number, weight: number];
export type Tahta = {
  id: string; ad: string; cocuk: boolean; ilke?: string;
  squares: Square[]; arrows: Link[]; snakes: Link[];
  start: number; goal: number; cols: number; rows: number;
  /** Çarkın dilimleri: sayı ve payı. Dilimin genişliği, o sayının gelme ihtimaliyle aynıdır. */
  slices: Slice[];
};

export const KLASIK: Tahta = {
  id: 'urefa', ad: 'Ariflerin satrancı', cocuk: false, squares: SQUARES, arrows: ARROWS, snakes: SNAKES,
  start: START, goal: GOAL, cols: 10, rows: 10,
  slices: [[7, 6], [2, 1], [8, 5], [12, 1], [6, 5], [3, 2], [9, 4], [11, 2], [5, 4], [10, 3], [4, 3]],
};

function kur(id: string, ad: string, cocuk: boolean, metin: Metin, yollar: [number, number][], cols: number, ilke?: string): Tahta {
  const squares = metin.kareler.trim().split('\n').map((row, i): Square => {
    const parts = row.split('|');
    const [resim, name, anlam, soru] = cocuk ? parts : [undefined, ...parts];
    return { n: i + 1, ad: name!, anlam: anlam!, soru: soru!, resim };
  });
  const links = yollar.map(([from, to], i): Link => ({ from, to, neden: metin.neden[i] }));
  return {
    id, ad, cocuk, ilke, squares, arrows: links.filter(isArrow), snakes: links.filter((l) => !isArrow(l)),
    start: 1, goal: squares.length, cols, rows: (squares.length - 1) / cols,
    slices: [[1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1]],
  };
}

export const TAHTALAR: Tahta[] = [
  KLASIK,
  kur('urefa-cocuk', 'Kavuşma yolu', true, VISAL_COCUK, COCUK_YOLLARI, 6),
  ...PRINCIPLES.flatMap((p) => [
    kur(p.slug, p.name, false, ILKE_METINLERI[p.slug].yetiskin, KONU_YOLLARI, 5, p.slug),
    kur(`${p.slug}-cocuk`, p.name, true, ILKE_METINLERI[p.slug].cocuk, KONU_YOLLARI, 5, p.slug),
  ]),
];
export const tahtaBul = (id?: string): Tahta | undefined => TAHTALAR.find((t) => t.id === (id ?? 'urefa'));
export const yolBul = (t: Tahta, n: number): Link | undefined => [...t.arrows, ...t.snakes].find((l) => l.from === n);
/** Tahtadaki yer: genişlik 100 birim, varış karesi en üstte ortada kendi sırasında.
 *  Büyük oyunda her sıra eski levhadaki gibi soldan başlar; ötekilerde yol sıra sonunda kıvrılıp geri döner. */
export function yerBul(t: Tahta, n: number): { x: number; y: number } {
  const size = 100 / t.cols;
  if (n >= t.goal) return { x: 50, y: size / 2 };
  const row = Math.floor((n - 1) / t.cols); const step = (n - 1) % t.cols;
  const col = t !== KLASIK && row % 2 ? t.cols - 1 - step : step;
  return { x: col * size + size / 2, y: (t.rows - row + 0.5) * size };
}
