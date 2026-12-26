// Konu tahtaları: sekiz ilkenin yetişkin ve çocuk oyunları ile Ariflerin
// Satrancı'nın çocuk oyunu. Bütün metinler bize ait; ayet, hadis veya büyük
// sözü içermez. Kareler sırayla yazılır, son satır varış karesidir.
//
// Yetişkin satırı: ad|anlam|soru · Çocuk satırı: resim|ad|anlam|soru
// Yollar: her ilkede aynı yerde (KONU_YOLLARI); `neden` aynı sırayla açıklar.

export const KONU_YOLLARI: [from: number, to: number][] = [[3, 9], [7, 14], [12, 18], [10, 4], [16, 8], [19, 11]];
export const COCUK_YOLLARI: [from: number, to: number][] = [[3, 9], [8, 15], [14, 22], [20, 27], [11, 5], [18, 10], [24, 16], [29, 19]];

export type Metin = { kareler: string; neden: string[] };

export const ILKE_METINLERI: Record<string, { yetiskin: Metin; cocuk: Metin }> = {
  vefa: {
    yetiskin: {
      kareler: `
Söz|Yola bir sözle çıkılır.|Bugün kendine hangi sözü veriyorsun?
Hatırlamak|Sana emeği geçeni aklında tutmak.|Bugün aklına ilk kim geldi?
Aramak|Beklemeden ilk adımı atmak.|Uzun zamandır kimi aramadın?
Unutkanlık|Günlerin içinde birini geride bırakmak.|Kimi istemeden unuttun?
Selam|Bağı ayakta tutan en kısa söz.|Son zamanlarda selamı kestiğin biri var mı?
Emanet|Sana bırakılanı koruyup geri vermek.|Sende kimin emaneti duruyor?
Sözünü tutmak|Zorlaştığında da dediğini yapmak.|Tutması zor olan hangi sözü tuttun?
Kırgınlık|Tutulmayan sözün bıraktığı iz.|Kimin gönlünü almak istersin?
Dostluk|Yılların ve yolun eskitmediği bağ.|En eski dostun kim?
Ertelemek|“Sonra ararım” deyip geçmek.|En çok kimi erteliyorsun?
Yalnızlık|Yanında kimsenin kalmaması.|Yalnız kaldığında kimi ararsın?
Zor günde kalmak|İşler kötüye gidince de gitmemek.|Zor gününde seninle kim kaldı?
Hatır|Geçmişin hakkını gözetmek.|Kimin hatırı sende büyük?
Güven|Sözünün arkasının dolu olduğunu bilmek.|Sana gözü kapalı kim güvenir?
Ahit|Allah’a ve insanlara verdiğin söz.|Yenilemek istediğin bir ahdin var mı?
Sözden dönmek|Verdiğin sözü sessizce bırakmak.|Hangi sözünden döndün?
Rahmetle anmak|Göçüp gidenleri duayla hatırlamak.|Bugün kime bir dua göndereceksin?
Kardeşlik|Kan bağı olmadan da yakın olmak.|Kime gönülden “kardeşim” dersin?
Nankörlük|Gördüğün iyiliği yok saymak.|Hangi iyiliğe teşekkür etmedin?
Dua|Yanında değilken de iyiliğini istemek.|Kimin haberi olmadan ona dua ettin?
Vefa|Verilen söze ve kurulan bağa sadakat.|Bugün kime vefa göstereceksin?`,
      neden: ['Arayan, dostunu kaybetmez.', 'Tutulan her söz güveni büyütür.', 'Zor günde kalan, kardeş olur.', 'Ertelenen, zamanla unutulur.', 'Tutulmayan söz gönül kırar.', 'İyiliği görmeyen yalnız kalır.'],
    },
    cocuk: {
      kareler: `
🤝|Söz verdim|Söz vermek, “bunu yapacağım” demektir.|Bugün hangi sözü verirsin?
👵|Büyüklerim|Bize emek veren insanlar.|Bir büyüğünün adını söyle.
📞|Ninemi aradım|Sevdiğimizi arayınca çok sevinir.|Bugün kimi arayalım?
🙈|Unuttum|Bazen unuturuz. Hatırlayınca düzeltiriz.|En son neyi unuttun?
👋|Selam verdim|Selam, güzel bir başlangıçtır.|Yanındakine selam ver!
🎁|Emanet|Bize bırakılan şeyi iyi koruruz.|Arkadaşının oyuncağını nasıl korursun?
✅|Sözümü tuttum|Dediğini yapmak insana güven verir.|Tuttuğun bir sözü anlat.
😢|Arkadaşım üzüldü|Sözümüzü tutmazsak üzülenler olur.|Üzülen birine ne söylersin?
👫|Dost oldum|Dost, seni seven ve kollayan arkadaştır.|En iyi arkadaşını anlat.
⏰|Sonra ararım|Hep “sonra” dersek unuturuz.|Neyi hep sonraya bırakıyorsun?
🪑|Yalnız kaldım|Herkes bazen yalnız kalır.|Yalnız birini görsen ne yaparsın?
🤒|Hasta ziyareti|Hasta arkadaşı sormak onu mutlu eder.|Hasta birine ne götürürdün?
📷|Eski fotoğraflar|Eski günleri hatırlamak güzeldir.|En sevdiğin anın hangisi?
🛡️|Bana güveniyorlar|Doğru olana herkes güvenir.|Sen en çok kime güveniyorsun?
✏️|Öğretmenim|Öğretmenimiz bize emek verir.|Öğretmeninden ne öğrendin?
🙅|Sözümü tutmadım|Olur böyle. Özür diler, düzeltiriz.|Nasıl özür dilenir, göster!
🤲|Dua ettim|Sevdiklerimiz için iyilik isteriz.|Kimin için dua edersin?
🫂|Kardeş gibiyiz|Birbirini kollayanlar kardeş gibidir.|Yanındakine sarıl ya da el salla!
🙄|Teşekkür etmedim|Teşekkür etmeyi unutmak kalp kırabilir.|Şimdi birine teşekkür et!
💌|Mektup yazdım|Güzel bir söz uzaktan da ısıtır.|Kime mektup yazardın?
🌟|Vefa|Sözünü tutmak, seveni unutmamak.|Bugün kimi mutlu edeceksin?`,
      neden: ['Arayan, dostunu sevindirir.', 'Sözünü tutana herkes güvenir.', 'Zor günde yanında olan, kardeş gibi olur.', 'Hep sonraya bırakınca unuttuk.', 'Sözümüzü tutmayınca arkadaşımız üzüldü.', 'Teşekkür etmeyince yalnız kaldık.'],
    },
  },
  ilim: {
    yetiskin: {
      kareler: `
Merak|Öğrenmenin kapısını açan istek.|Bugün neyi merak ettin?
Bilmiyorum|Bilmediğini söyleyebilmek.|En son ne zaman “bilmiyorum” dedin?
Sormak|Bilene varıp öğrenmek.|Sormaya çekindiğin bir şey var mı?
Yanlış bilgi|Doğru sandığın yanlış.|Hangi bilginin yanlış olduğunu sonradan öğrendin?
Kitap|Uzaktaki bir insanla konuşmak.|Seni değiştiren kitap hangisi?
Dinlemek|Cevap hazırlamadan kulak vermek.|En son kimi sonuna kadar dinledin?
Kaynağa bakmak|Sözün nereden geldiğini araştırmak.|Bugün duyduğun hangi bilgiyi araştırdın?
Şaşkınlık|Neye inanacağını bilememek.|Kafan karışınca kime danışırsın?
Hoca|Yolu senden önce yürümüş olan.|Sana en çok kim öğretti?
Kulaktan dolma|Araştırmadan inanmak ve aktarmak.|Araştırmadan paylaştığın bir söz oldu mu?
Yerinde saymak|Bildiğiyle kalıp ilerlememek.|Hangi konuda uzun zamandır yeni bir şey öğrenmedin?
Beraber okumak|Bir sayfayı birlikte anlamak.|Kiminle bir kitap okumak istersin?
Not almak|Bilgiyi unutulmaktan korumak.|En son neyi yazıp sakladın?
Doğru bilgi|Kaynağı belli, üzerine basılabilir söz.|Emin olduğun bilgiyi nereden aldın?
Sabır|Öğrenmenin zaman istediğini kabul etmek.|Neyi öğrenmek beklediğinden uzun sürdü?
Acele hüküm|Yarım bilgiyle karar vermek.|Hangi konuda erken konuştun?
Tekrar|Bildiğine yeniden dönmek.|Hangi kitabı ikinci kez okumak istersin?
Anlamak|Bilginin yerine oturması.|Son zamanlarda neyi yeni yeni anladın?
Bilgiçlik|Bildiğini üstünlük saymak.|Bildiğin bir şey seni dinlemekten alıkoydu mu?
Paylaşmak|Öğrendiğini esirgememek.|Bugün öğrendiğini kime anlatırsın?
İlim|Doğru kaynaktan, usulüyle öğrenmek.|Buradan hangi soruyla kalkıyorsun?`,
      neden: ['Soran, yol göstereni bulur.', 'Kaynağa bakan, doğruya ulaşır.', 'Beraber okuyan, daha iyi anlar.', 'Araştırılmayan söz yanlışa götürür.', 'Acele hüküm, insanı şaşkın bırakır.', '“Biliyorum” diyen, yerinde sayar.'],
    },
    cocuk: {
      kareler: `
🔍|Merak ettim|Merak, öğrenmenin başlangıcıdır.|Bugün neyi merak ediyorsun?
🤷|Bilmiyorum|Bilmemek ayıp değildir.|Bilmediğin bir şey söyle.
🙋|Soru sordum|Soran öğrenir.|Yanındakine bir soru sor!
❌|Yanlış biliyormuşum|Yanlışı düzeltmek de öğrenmektir.|Yanlış bildiğin bir şey oldu mu?
📖|Kitap açtım|Her kitap yeni bir kapıdır.|En sevdiğin kitap hangisi?
👂|Dinledim|Dinleyince daha iyi anlarız.|Gözünü kapat, hangi sesleri duyuyorsun?
🧐|Doğru mu, baktım|Duyduğumuz her şey doğru olmayabilir.|Bir bilgiyi nereden öğrenirsin?
😵|Kafam karıştı|Olur. Durup yeniden sorarız.|Kafan karışınca kime sorarsın?
👩‍🏫|Öğretmenim anlattı|Öğretmen, öğrenmene yardım eder.|Öğretmenin gibi bir şey anlat!
📢|Sormadan söyledim|Bilmeden anlatmak yanıltabilir.|Emin değilsen ne dersin?
🐌|Yerimde saydım|Çalışmayınca ilerleyemeyiz.|Neyi daha çok çalışmak istersin?
👭|Beraber okuduk|Birlikte öğrenmek daha kolaydır.|Kiminle kitap okumak istersin?
📝|Yazdım|Yazınca unutmayız.|Havaya adını yaz!
💡|Doğrusunu buldum|Araştırınca doğruyu buluruz.|Yeni öğrendiğin bir şeyi söyle.
🌱|Sabrettim|Öğrenmek zaman ister.|Öğrenmesi zor olan neydi?
🏃|Acele ettim|Acele edince yanılabiliriz.|Şimdi üçe kadar yavaşça say!
🔁|Tekrar ettim|Tekrar edince aklımızda kalır.|Ezbere bildiğin bir şey söyle.
😃|Anladım|Anlamak çok güzel bir duygudur.|En son neyi anlayınca sevindin?
🦚|“Ben hepsini bilirim”|Kimse her şeyi bilemez.|Kimden bir şey öğrenmek istersin?
🗣️|Arkadaşıma öğrettim|Bilgi paylaşınca çoğalır.|Bize bir şey öğret!
🌟|İlim|Doğruyu, doğru yerden öğrenmek.|Bugün yeni ne öğrendin?`,
      neden: ['Soru soran, öğretmenini bulur.', 'Araştıran, doğruyu bulur.', 'Beraber okuyunca daha iyi anladık.', 'Sormadan söyleyince yanlış çıktı.', 'Acele edince kafamız karıştı.', '“Hepsini bilirim” deyince yerimizde saydık.'],
    },
  },
  irfan: {
    yetiskin: {
      kareler: `
Uyanış|Kendine bir an dışarıdan bakmak.|Seni en son ne uyandırdı?
Duraksama|Koşarken bir nefes durmak.|Bugün hiç durdun mu?
Tefekkür|Gördüğünün üzerine derin düşünmek.|Son günlerde neyin üzerine düşündün?
Dalgınlık|Yaşarken yaşadığını fark etmemek.|Bugünün hangi saatini hatırlamıyorsun?
Tabiat|Bakana çok şey anlatan bir kitap.|En son ne zaman gökyüzüne baktın?
Ayna|Başkasında gördüğün kendi hâlin.|Kimde kendini gördün?
Kendini tanımak|Zayıfını ve gücünü bilmek.|Kendinde yeni ne keşfettin?
Kuru bilgi|Bilinen ama yaşanmayan söz.|Bilip de yapmadığın ne var?
Hayret|Alıştığına yeniden şaşırmak.|En son neye hayret ettin?
Acele|Bakıp geçmek, üzerinde durmamak.|Neyin yanından hızla geçtin?
Benlik|Kendini her şeyin ortasına koymak.|Bir konuşmada kaç kez “ben” diyorsun?
Yaşamak|Bildiğini gününe taşımak.|Hangi bilgi sende alışkanlık oldu?
Sükût|Susup içini duymak.|Sessizlik sana ne söyler?
İç görü|Olanın arkasındaki sebebi sezmek.|Seni en çok kızdıran şeyin altında ne var?
Tevazu|Olduğundan fazla görünmemek.|Kimin sadeliğine imreniyorsun?
Gösteriş|Yaşamadığını yaşıyor gibi anlatmak.|Olduğundan iyi göründüğün bir yer var mı?
Şükür|Elindekinin farkına varmak.|Bugün neyin varlığına sevindin?
Hâl|Bilginin insanda görünür olması.|Sözüyle değil hâliyle kim seni etkiledi?
Üstten bakmak|Kendini erişmiş sanmak.|Kimi küçümsediğini fark ettin?
Hikmet|Yerli yerinde bilmek ve yapmak.|Hayatında hangi gecikme hayır çıktı?
İrfan|Bilginin kalpte hâle dönüşmesi.|Buradan hayatına ne taşıyorsun?`,
      neden: ['Düşünen, alıştığına yeniden şaşırır.', 'Kendini tanıyan, sebebi görür.', 'Yaşanan bilgi, hâl olur.', 'Aceleyle geçen, gününü fark etmez.', 'Gösterişle anlatılan, kuru söz kalır.', 'Üstten bakan, benliğine döner.'],
    },
    cocuk: {
      kareler: `
🌅|Uyandım|Yeni gün, yeni bir hediyedir.|Bugün seni ne mutlu etti?
🛑|Durdum|Bazen durup etrafa bakarız.|On saniye hiç kıpırdama!
🤔|Düşündüm|Düşününce daha çok şey görürüz.|Karınca nereye gidiyor olabilir?
💭|Dalmışım|Bazen aklımız uçup gider.|En çok neyin hayalini kurarsın?
🌳|Ağaca baktım|Tabiat çok güzel yaratılmış.|En sevdiğin ağaç ya da çiçek ne?
🪞|Aynaya baktım|Yüzümüz duygumuzu gösterir.|Mutlu bir yüz yap!
🙂|Kendimi tanıdım|Neyi sevdiğimizi, neye üzüldüğümüzü biliriz.|Seni ne sevindirir, ne üzer?
📦|Bildim ama yapmadım|Bildiğimizi yapınca güzelleşir.|Bilip de yapmadığın ne var?
😮|Hayret ettim|“Vay, ne güzel!” demek.|En son neye “vay” dedin?
💨|Hızla geçtim|Koşarken güzel şeyleri kaçırırız.|Yolda en son ne gördün?
🙋‍♂️|Hep ben, hep ben|Bazen sırayı başkasına veririz.|Şimdi yanındakine söz ver!
🌻|Öğrendiğimi yaptım|İyi şeyler yapınca bizim olur.|Bugün hangi iyi şeyi yaptın?
🤫|Sustum, dinledim|Sessizlikte küçük sesler duyulur.|Susalım! Ne duyuyorsun?
❤️|Duygumu anladım|Duygunun adını bilince rahatlarız.|Şu an nasıl hissediyorsun?
🐜|Küçüğüm ama değerliyim|Herkes değerlidir, karınca bile.|Karınca gibi yürü!
🎭|Gösteriş yaptım|Olduğumuz gibi güzeliz.|Seni sen yapan ne?
🙏|Şükrettim|Elimizdekilere sevinip Allah’a teşekkür ederiz.|Üç şey say: sahip olduğun için sevindiğin.
🌤️|İçim aydınlandı|İyilik yapınca içimiz ısınır.|İçini ısıtan bir anını anlat.
👑|Ben daha iyiyim|Kimse kimseden değerli değildir.|Yanındakinin güzel bir yanını söyle!
🦉|Bilgece davrandım|Önce düşündüm, sonra yaptım.|Kızınca ne yapmak iyi gelir?
🌟|İrfan|Öğrendiğini kalbinle yaşamak.|Bugün öğrendiğin neyi yapacaksın?`,
      neden: ['Düşününce ne kadar güzel olduğunu gördük.', 'Kendini tanıyan, duygusunu anlar.', 'Öğrendiğini yapanın içi aydınlanır.', 'Hızla geçince dalıp gitmişiz.', 'Gösteriş yaptık, ama yapmayı unuttuk.', '“Ben daha iyiyim” deyince hep “ben” dedik.'],
    },
  },
  edep: {
    yetiskin: {
      kareler: `
Kapı|Girmeden önce izin istemek.|Kimin sınırına izinsiz girdin?
Ses tonu|Sözden önce duyulan şey.|Bugün sesin nasıldı?
Söz kesmemek|Karşındakinin cümlesini beklemek.|En çok kimin sözünü kesiyorsun?
Kırıcı söz|Ağızdan çıkıp gönülde kalan.|Geri almak istediğin bir söz var mı?
Teşekkür|İyiliği fark ettiğini göstermek.|Bugün kime teşekkür ettin?
Sır saklamak|Sana açılanı sende tutmak.|Sana sırrını kim açar?
Özür dilemek|“Ama” demeden yanlışını kabul etmek.|“Ama”sız bir özür borcun var mı?
Mesafe|Bir sözden sonra araya giren soğukluk.|Kiminle aranız soğudu?
Dinleniş|Dinleyenin de dinlenmesi.|Kim seni gerçekten dinler?
Alay|Birinin üzerinden gülmek.|Güldüğün bir şey birini incitti mi?
Mahcubiyet|Yaptığından yüzün kızarması.|En son neden mahcup oldun?
Göz yummak|Gördüğün kusuru yüzüne vurmamak.|Kimin kusurunu örttün?
Yer vermek|Başkasını kendinden önce düşünmek.|Bugün kime öncelik verdin?
Barışma|Kopan bağın yeniden kurulması.|Kiminle barışmak sana iyi gelirdi?
Ölçü|Ne eksik ne fazla.|Hangi konuda ölçüyü kaçırıyorsun?
Dedikodu|Yanında olmayanı konuşmak.|O burada olsaydı aynı şeyi söyler miydin?
Nezaket|Küçük şeylerde özen.|Bugün sana kim nazik davrandı?
Hürmet|Yaşına, emeğine, insanlığına değer vermek.|En çok kime hürmet edersin?
Kabalık|Haklıyken bile incitmek.|Haklı olup kırdığın biri oldu mu?
Haya|Kimse görmezken de kendine yakışanı yapmak.|Kimse görmezken neye dikkat edersin?
Edep|Söze, kişiye ve yola gösterilen özen.|Bugün hangi sözüne özen göstereceksin?`,
      neden: ['Dinleyen, dinlenir.', 'Samimi bir özür barıştırır.', 'Kusur örten, hürmet görür.', 'Alay, kırıcı bir söz olarak kalır.', 'Dedikodu araya mesafe koyar.', 'Kabalığın sonu mahcubiyettir.'],
    },
    cocuk: {
      kareler: `
🚪|Kapıyı çaldım|Girmeden önce kapı çalınır.|Tık tık! Kapı nasıl çalınır, göster.
🔉|Yavaş konuştum|Yumuşak ses kulağı incitmez.|Fısıldayarak adını söyle!
🤐|Sözünü kesmedim|Arkadaşımız bitirince konuşuruz.|Yanındaki konuşsun, sen dinle!
💔|Kötü söz söyledim|Kötü söz kalbi acıtır.|Onun yerine ne diyebilirdik?
💐|Teşekkür ederim|İki kelime, kocaman bir gülümseme.|Birine “teşekkür ederim” de!
🗝️|Sır tuttum|Arkadaşımızın sırrını yaymayız. Seni üzen bir sırrı ise büyüğüne söyle.|Güvendiğin büyük kim?
🙇|Özür diledim|Yanlış yapınca özür dileriz.|“Özür dilerim” nasıl söylenir?
🧊|Küstük|Küslük uzun sürmesin.|Küsünce kim önce konuşmalı?
😊|Beni dinlediler|Dinleyen dinlenir.|Bize kısacık bir şey anlat!
😜|Alay ettim|Bir şaka herkesi güldürmüyorsa şaka değildir.|Kimseyi üzmeyen bir şaka söyle!
😳|Utandım|Utanınca düzeltmek isteriz.|En son ne zaman utandın?
🧥|Hatasını söylemedim|Arkadaşımızı herkesin önünde utandırmayız.|Arkadaşın düşse ne yaparsın?
🚌|Yer verdim|Büyüklere ve ihtiyacı olana yer veririz.|Yerini birine ver ya da göster!
☮️|Barıştık|Barışınca oyun yeniden başlar.|Yanındakiyle el sıkış!
🍽️|Sofrada bekledim|Yemeğe hep beraber başlarız.|Yemekten önce ne deriz?
🗯️|Arkasından konuştum|Yanında söylemediğini arkasından da söyleme.|Biri hakkında güzel bir söz söyle!
🎀|Nazik oldum|“Lütfen” sihirli bir kelimedir.|İçinde “lütfen” olan bir cümle kur!
🧓|Saygı gösterdim|Büyüklerimize saygı gösteririz.|Bir büyüğüne nasıl yardım edersin?
😠|Kaba davrandım|Kızgınken bile nazik olabiliriz.|Kızınca derin bir nefes al!
🌙|Kimse görmese de|Kimse görmezken de doğrusunu yaparız.|Yerde çöp görsen ne yaparsın?
🌟|Edep|Güzel söz, güzel davranış.|Bugün kime nazik davranacaksın?`,
      neden: ['Dinleyeni herkes dinler.', 'Özür dileyince barıştık.', 'Arkadaşını koruyan, saygı görür.', 'Alay etmek kötü söz gibi acıtır.', 'Arkasından konuşunca küstük.', 'Kaba davranınca sonra utandık.'],
    },
  },
  muhabbet: {
    yetiskin: {
      kareler: `
Tebessüm|Sözsüz bir hoş geldin.|Bugün kime gülümsedin?
Selam|Aradaki duvarı indiren söz.|Tanımadığın kime selam verdin?
Hâl hatır sormak|Cevabını gerçekten merak ederek sormak.|“Nasılsın?” deyip dinledin mi?
Soğukluk|İlgisizliğin bıraktığı üşüme.|Kimin yanında üşüyorsun?
Sofra|Ekmeği bölüşmek.|Sofrana kimi çağırmak istersin?
Güzel söz|Gönle konan bir iyilik.|Sana söylenen hangi söz hâlâ içini ısıtır?
Karşılıksız vermek|Hesap tutmadan iyilik etmek.|Kimsenin bilmediği bir iyiliğin var mı?
Hesap tutmak|“Ben yaptım, o yapmadı” demek.|Kiminle aranda bir hesap var?
Yakınlık|Yanında rahat susabilmek.|Kiminle susmak rahattır?
İlgisizlik|Yanındakini görmemek.|Bugün telefona mı baktın, yüzüne mi?
Kıskançlık|Sevdiğini paylaşamamak.|Kimi paylaşmakta zorlanıyorsun?
Affetmek|Kırgınlığı taşımayı bırakmak.|Kimi affetsen yükün hafifler?
Hediye|Aklımdaydın demenin yolu.|En sevdiğin hediye neydi?
Gönül zenginliği|Verdikçe eksilmediğini görmek.|Verince çoğalan ne biliyorsun?
Özlemek|Sevginin uzaktan hâli.|Şu an kimi özlüyorsun?
Beklenti|Sevgiyi şarta bağlamak.|Sevgini hangi şarta bağlıyorsun?
Kucaklamak|Birini eksiğiyle kabul etmek.|Kim seni olduğun gibi sever?
Gönül birliği|Aynı şeye birlikte sevinmek.|Kimin sevinci senin sevincin?
Sahiplenmek|Sevdiğini kendine ait sanmak.|Sevdiğin birini fazla mı sıkıyorsun?
Sevdiğini söylemek|İçindekini söze dökmek.|Bugün kime sevdiğini söyleyeceksin?
Muhabbet|Karşılık beklemeyen gönül bağı.|Bugün hangi gönlü ısıtacaksın?`,
      neden: ['Hâl hatır soran, yakın olur.', 'Karşılıksız veren, zenginleşir.', 'Affeden, gönülleri birleştirir.', 'İlgisizlik arayı soğutur.', 'Beklenti, hesap tutmaya götürür.', 'Sahiplenen, kıskanır.'],
    },
    cocuk: {
      kareler: `
😊|Gülümsedim|Gülümsemek bulaşıcıdır.|Herkese gülümse!
👋|Merhaba dedim|Bir merhaba, yeni bir arkadaş demek.|Üç farklı şekilde selam ver!
💬|“Nasılsın?” dedim|Sormak, seni önemsiyorum demektir.|Yanındakine nasıl olduğunu sor!
🥶|Kimse bakmadı|İlgi görmeyince üşümüş gibi oluruz.|Yeni gelen birine ne dersin?
🍪|Kurabiyemi paylaştım|Paylaşınca tadı artar.|En son neyi paylaştın?
🌸|Güzel söz söyledim|Güzel söz, kalbe çiçek eker.|Yanındakine güzel bir söz söyle!
🎈|Karşılıksız verdim|İyilik yapıp bir şey beklemedim.|Bugün kime sürpriz yapalım?
🧮|“Ama ben verdim”|İyilik sayılmaz, yapılır.|Saymadan yaptığın bir iyilik var mı?
🤗|Yakın arkadaş oldum|Birbirini soranlar yakınlaşır.|En yakın arkadaşın kim?
📱|Ekrana daldım|Yanımızdakini görmeyi unuttuk.|Yanındakinin gözü ne renk?
😒|Kıskandım|Bu duygu gelir geçer, söyleyince hafifler.|Kıskanınca ne iyi gelir?
🕊️|Affettim|Affedince içimiz kuş gibi hafifler.|Kuş gibi kollarını çırp!
🎁|Hediye verdim|Bir resim bile güzel bir hediyedir.|Kime ne çizmek istersin?
💛|Kalbim büyüdü|Sevgi verince azalmaz.|Kollarınla “ne kadar sevdiğini” göster!
🏡|Özledim|Uzakta olanı özleriz.|Şu an kimi özlüyorsun?
☝️|“Verirsen severim”|Sevgi şart istemez.|Seni her zaman seven kim?
🐣|Küçükleri sevdim|Küçüklere yumuşak davranırız.|Bir kediyi nasıl seversin, göster!
🎉|Beraber sevindik|Arkadaşının sevinci senin de sevincindir.|Hep birlikte alkış!
🧸|“O sadece benim”|Arkadaşımızı da oyunumuzu da paylaşabiliriz.|Oyuna başka kimi çağıralım?
🥰|“Seni seviyorum” dedim|Sevdiğimizi söylemek çok güzeldir.|Şimdi kime söyleyeceksin?
🌟|Muhabbet|Karşılık beklemeden sevmek.|Bugün kimi güldüreceksin?`,
      neden: ['“Nasılsın?” diyen, arkadaş kazanır.', 'Karşılıksız verince kalbimiz büyüdü.', 'Affedince beraber sevindik.', 'Ekrana dalınca arkadaşımıza kimse bakmadı.', 'Şart koşunca iyiliği saymaya başladık.', '“Sadece benim” deyince kıskandık.'],
    },
  },
  tezkiye: {
    yetiskin: {
      kareler: `
Fark etmek|İçinde olup bitene bakmak.|Şu an içinde ne var?
İtiraf|Kendine dürüst olmak.|Kendinden sakladığın bir şey var mı?
Muhasebe|Günün sonunda kendini yoklamak.|Dün akşam günün nasıl geçti?
Alışkanlık|Fark etmeden tekrarladığın.|Hangi alışkanlığın seni yoruyor?
Az konuşmak|Sözü ihtiyaç kadar kullanmak.|Bugün söylemesen de olurdu dediğin ne var?
Az yemek|Doymadan kalkabilmek.|En çok neyi fazla kaçırıyorsun?
Tövbe|Yanlıştan dönmek ve dönmemeye niyet etmek.|Neyi geride bırakmak istiyorsun?
Ağırlık|Bırakılmayan yanlışın yükü.|İçinde neyi taşıyorsun?
Berraklık|Kendini açık görmek.|Hangi konuda için net?
Bahane|Yanlışa güzel bir kılıf bulmak.|En sık kullandığın bahane ne?
Hırs|Yetmeyen, durmayan istek.|Neyin fazlası seni huzursuz ediyor?
Kendini tutmak|İstediğin hâlde yapmamak.|Bugün neye “hayır” dedin?
Yalnızlık vakti|Kendinle baş başa kalmak.|Kendinle kalınca ne yaparsın?
Hafifleme|Bırakınca gelen ferahlık.|Neyi bırakınca rahatladın?
Kanaat|Olanla yetinebilmek.|Neyin sana yetiyor?
İnat|Yanlışını bile bile sürdürmek.|Hangi konuda sadece inat ediyorsun?
Temizlik|Dışını da içini de arındırmak.|İçinde neyi temizlemek istersin?
Hürriyet|İsteğinin esiri olmamak.|Neye bağımlı olmadan yaşamak isterdin?
Doymamak|Elde ettikçe daha fazlasını istemek.|“Bu kadarı yeter” dediğin son şey neydi?
Sükûn|Nefsin yatışması.|Seni ne yatıştırır?
Tezkiye|Nefsi tanımak ve arındırmak.|Bu hafta kendinde neye dikkat edeceksin?`,
      neden: ['Kendini yoklayan, kendini açık görür.', 'Yanlıştan dönen hafifler.', 'İsteğine “dur” diyen, özgürleşir.', 'Bahane, yanlışı alışkanlık yapar.', 'İnat, yükü ağırlaştırır.', 'Doymayan istek hırsı büyütür.'],
    },
    cocuk: {
      kareler: `
👀|İçime baktım|Duygularımızı fark edebiliriz.|Bugün hangi duyguyu yaşadın?
🗨️|Doğruyu söyledim|Doğru söylemek cesaret ister.|En sevdiğin yemeği doğru söyle!
🌜|Günümü düşündüm|Yatmadan önce günümüzü hatırlarız.|Bugünün en güzel anı neydi?
🔂|Hep aynısını yaptım|Bazı alışkanlıkları değiştirebiliriz.|Hangi alışkanlığını değiştirmek istersin?
🤏|Yeteri kadar konuştum|Bazen dinlemek daha güzeldir.|Beş saniye sessiz kal!
🥗|Tabağıma yetecek kadar aldım|İsraf etmeyiz.|Tabağında kalan yemeği ne yaparsın?
↩️|Yanlışımdan döndüm|Yanlış yapınca durur, düzeltiriz.|Nasıl düzeltirsin, bir örnek ver.
🎒|İçim ağırlaştı|Bir derdi anlatınca hafifler.|Derdini kime anlatırsın?
💎|İçim pırıl pırıl|Doğru olunca içimiz rahat eder.|Pırıl pırıl gülümse!
🤥|Bahane buldum|“Ben yapmadım” demek yerine doğruyu söyleriz.|Bardak kırılsa ne dersin?
🍬|Hepsini istedim|Hepsi değil, yeteri kadarı güzeldir.|Bir tane seç: şeker mi, meyve mi?
✋|Kendime “dur” dedim|İstediğimiz her şeyi hemen yapmayız.|“Dur” deyince don!
🧩|Tek başıma oynadım|Kendi kendimize kalmak da güzeldir.|Tek başına en çok ne yaparsın?
🪶|Hafifledim|Yanlışı düzeltince tüy gibi oluruz.|Tüy gibi süzül!
👌|Bu bana yeter|Elimizdekiyle mutlu olabiliriz.|Sana yeten bir şey söyle.
🐐|İnat ettim|İnat bazen bizi yorar.|İnatlaşan iki keçi ne yapmalı?
🧼|Tertemiz oldum|Elimizi, odamızı, kalbimizi temiz tutarız.|Ellerini yıkar gibi yap!
🦅|Özgürüm|Kendine “dur” diyebilen güçlüdür.|Kartal gibi kanat aç!
🍭|Biraz daha, biraz daha|Hep fazlasını isteyince mutlu olamayız.|“Yeter” demek ne zaman zor?
🍃|Sakinleştim|Nefes almak bizi sakinleştirir.|Üç kere derin nefes al!
🌟|Tezkiye|Kalbini tertemiz tutmak.|Bugün neyi düzelteceksin?`,
      neden: ['Gününü düşünen, içini rahatlatır.', 'Yanlışımızı düzeltince hafifledik.', 'Kendine “dur” diyen, güçlü ve özgür olur.', 'Bahane bulunca aynı yanlışı yine yaptık.', 'İnat edince içimiz ağırlaştı.', '“Biraz daha” deyince hepsini istedik.'],
    },
  },
  istikamet: {
    yetiskin: {
      kareler: `
Niyet|Nereye gittiğini bilerek başlamak.|Bugün neye niyet ettin?
İlk adım|Hazır hissetmeden başlamak.|Hangi işe başlamayı bekletiyorsun?
Küçük başlamak|Yapabileceğin kadarını seçmek.|Her gün beş dakika neye ayırabilirsin?
Dağınıklık|Her işe birden uzanmak.|Şu an kaç yarım işin var?
Vaktinde kalkmak|Güne sahip çıkmak.|Günün hangi saati en verimli?
Düzen|İşi yerine ve vaktine koymak.|Günün neresi dağınık?
Her gün|Az da olsa bırakmamak.|Bir yıldır sürdürdüğün bir şey var mı?
Yarım bırakmak|Başlayıp ortada kalmak.|Neyi yarım bıraktın?
Alışmak|Zorlandığının kolaylaşması.|Önceden zor olup şimdi kolay gelen ne var?
Her şeye heves|Bir işe değil, her işe atlamak.|Hevesle başlayıp bıraktığın ne oldu?
Yorgunluk|Gücünden fazlasını yüklenmek.|Neyi azaltsan rahatlarsın?
Yeniden başlamak|Düştüğün yerden kalkmak.|Kaçıncı kez başladığın ne var?
Yol arkadaşı|Seni yolda tutan insan.|Seni kim yolda tutuyor?
Kararlılık|Heves geçince de sürdürmek.|Hevesin geçtiği hâlde neyi sürdürdün?
Yön|Hız değil, doğru taraf.|Hayatının yönü seni memnun ediyor mu?
Oyalanmak|Önemli olanın yerine kolayı seçmek.|En çok neyle oyalanıyorsun?
Dua|Yolda yardım istemek.|Hangi işin için dua ediyorsun?
Sebat|Rüzgâr dönünce de durabilmek.|Seni en çok ne sarstı, nasıl durdun?
Acelecilik|Sonucu hemen istemek.|Neyin hemen olmasını istiyorsun?
Emek|Sonuçtan önce gelen gayret.|Karşılığını geç gördüğün bir emeğin var mı?
İstikamet|Az da olsa devamlı, dosdoğru yürümek.|Yarın da yapacağın küçük şey ne?`,
      neden: ['Küçük başlayan, alışır.', 'Her gün yapan, kararlı olur.', 'Yeniden başlayan, sebat eder.', 'Her şeye heves eden dağılır.', 'Oyalanan, işini yarım bırakır.', 'Acele eden çabuk yorulur.'],
    },
    cocuk: {
      kareler: `
🎯|Niyet ettim|Ne yapacağımıza karar veririz.|Bugün ne yapmak istiyorsun?
👣|İlk adımı attım|Her yol bir adımla başlar.|Bir adım at!
🌰|Küçücük başladım|Küçük tohum, koca ağaç olur.|Tohum gibi büzül, ağaç gibi uzan!
🌀|Dağıldım|Her şeyi birden yapınca karışır.|Önce hangisi: oyun mu, ödev mi?
⏰|Vaktinde kalktım|Erken kalkanın günü uzun olur.|Sabah ilk ne yaparsın?
🧺|Odamı topladım|Her şeyin bir yeri vardır.|Etrafta bir şeyi yerine koy!
📅|Her gün yaptım|Az az, ama her gün.|Her gün yaptığın bir şey söyle.
🧱|Yarım bıraktım|Yarım kalanı tamamlayabiliriz.|Yarım bıraktığın bir şey var mı?
🚲|Alıştım|Zor olan, yaptıkça kolaylaşır.|Bisiklet sürer gibi yap!
🎪|Hepsine atladım|Hangisini yapacağımızı şaşırdık.|En çok hangi işi seviyorsun?
🥱|Yoruldum|Yorulunca dinleniriz.|Kocaman bir esne!
💪|Yeniden denedim|Düşen kalkar, yine dener.|Neyi çok deneyip başardın?
🧑‍🤝‍🧑|Arkadaşımla yürüdüm|Beraber yürümek kolaydır.|Yanındakiyle aynı anda adım at!
🏋️|Vazgeçmedim|İstemesek de iyi olanı sürdürürüz.|Sana kim “haydi” der?
🧭|Yolumu buldum|Nereye gideceğimizi biliriz.|Kapı hangi tarafta, göster!
🦋|Oyalandım|Kelebeğin peşine düştük, işi unuttuk.|Seni en çok ne oyalar?
🤲|Dua ettim|Çalışır, Allah’tan yardım isteriz.|Ne için dua etmek istersin?
🌲|Ağaç gibi sağlam|Rüzgâr esse de köklerimiz sağlam.|Tek ayak üstünde dur!
🐇|Hemen olsun istedim|Güzel şeyler zaman ister.|Beklemesi en zor şey ne?
🐢|Yavaş ama hiç durmadan|Kaplumbağa da varır.|Kaplumbağa gibi yürü!
🌟|İstikamet|Doğru yolda az az, her gün yürümek.|Yarın da yapacağın iyi şey ne?`,
      neden: ['Küçük başlayan, alışır.', 'Her gün yapan, vazgeçmez.', 'Yeniden deneyen, ağaç gibi sağlam durur.', 'Hepsine atlayınca dağıldık.', 'Oyalanınca iş yarım kaldı.', '“Hemen olsun” deyince yorulduk.'],
    },
  },
  hizmet: {
    yetiskin: {
      kareler: `
Görmek|İhtiyacı söylenmeden fark etmek.|Bugün kimin neye ihtiyacı vardı?
Evden başlamak|İyiliğe en yakından başlamak.|Evde en son kimin işini gördün?
Yük almak|Birinin işini omuzlamak.|Kimin yükünü alabilirsin?
Görmezden gelmek|“Biri yapar” deyip geçmek.|Neyi görüp de geçtin?
Komşu|Kapısı kapına en yakın olan.|Komşunun adını biliyor musun?
Vakit ayırmak|En değerli olanı vermek.|Bu hafta kime bir saat ayırırsın?
Gizli iyilik|Kimseye söylemeden yapmak.|Adın anılmasa da yapar mıydın?
Başa kakmak|İyiliği hatırlatıp incitmek.|Yaptığın iyiliği hiç yüzüne vurdun mu?
Dayanışma|Yükü birlikte taşımak.|Kiminle omuz omuza verdin?
“Bana ne”|Kendini dertlerden uzak tutmak.|Hangi derde sırtını döndün?
Tükenmek|Herkese yetişmeye çalışırken bitmek.|Yardım istemen gereken bir yük var mı?
Birlikte yapmak|İşi paylaşınca çoğalmak.|Hangi iyiliği tek başına yapamazsın?
Ustalık|Elinden geleni en iyi yapmak.|Elinden en iyi ne gelir?
İhlas|Karşılığını yalnız Allah’tan beklemek.|Kimin için yapıyorsun?
Yetime, yaşlıya bakmak|Kimsesi az olanı gözetmek.|Kimin kapısı az çalınıyor?
Alkış beklemek|Görülmek için yapmak.|Teşekkür edilmese kırılır mısın?
İkram|Elindekinden sunmak.|En son kime ne ikram ettin?
Bereket|Azın çoğa yetmesi.|Az olup yeten ne gördün?
Her işe yetişmek|“Hayır” diyememek.|Kime “şimdi yapamam” demen gerekiyor?
Teşekkürü unutturmak|Yapıp geçmek, beklememek.|Unuttuğun bir iyiliği sana kim hatırlattı?
Hizmet|Bir başkasının yükünü taşımak.|Yarın kimin işini göreceksin?`,
      neden: ['Yük alan, yalnız taşımaz.', 'Gizli iyilik niyeti temizler.', 'Birlikte yapılan işin bereketi olur.', '“Bana ne” diyen, görmemeye alışır.', 'Alkış bekleyen, iyiliğini hatırlatır.', 'Her işe yetişmeye çalışan tükenir.'],
    },
    cocuk: {
      kareler: `
👁️|Fark ettim|Kimin yardıma ihtiyacı var, bakarız.|Etrafına bak, neyi düzeltebilirsin?
🏠|Evde yardım ettim|İyilik evden başlar.|Evde hangi işi yaparsın?
🛍️|Poşeti taşıdım|Yükü paylaşınca hafifler.|Ağır bir çanta taşır gibi yap!
🙉|Görmezden geldim|Bazen bakıp geçeriz. Dönüp yardım edebiliriz.|Biri düşse ne yaparsın?
🏘️|Komşuma uğradım|Komşular birbirine yardım eder.|Komşunun adını biliyor musun?
⏳|Vakit ayırdım|Birlikte vakit geçirmek güzel bir hediyedir.|Kardeşinle ya da arkadaşınla ne oynarsın?
🤫|Gizlice iyilik yaptım|İyiliği söylemeden yapmak ne tatlıdır.|Gizli bir iyilik planla!
📣|“Bak ben yaptım!”|İyiliği yüzüne vurursak kalp kırılır.|Yardım edince ne demek güzel olur?
🙌|Hep beraber taşıdık|Birlikte daha güçlüyüz.|Hep birlikte bir “hop” çekin!
🤷‍♀️|“Bana ne” dedim|Arkadaşımızın derdi bizi de ilgilendirir.|Üzgün birine ne sorarsın?
🔋|Pilim bitti|Yorulunca biz de yardım isteriz.|Yardım istemeyi dene: “Bana yardım eder misin?”
🐝|Arı gibi çalıştık|Arılar balı beraber yapar.|Arı gibi vızılda!
🎨|Elimden geleni yaptım|Herkesin iyi yaptığı bir şey vardır.|Sen en iyi neyi yaparsın?
💚|İçimden geldi|Allah her iyiliği görür.|Kimse görmese de ne yaparsın?
🐦|Kuşlara su koydum|Hayvanlara da iyilik ederiz.|Bir kuş gibi öt!
👏|Alkış bekledim|Alkış olmasa da iyilik iyiliktir.|Sessizce birine yardım et!
🍲|Çorba götürdüm|İkram, kalpleri ısıtır.|Kime ne ikram etmek istersin?
🍯|Bereketlendi|Paylaşınca herkese yetti.|Neyi paylaşmak istersin?
🤹|Hepsini ben yaparım|Bazı işleri arkadaşlarımıza bırakabiliriz.|Bir işi kiminle paylaşırsın?
🌍|Dünyayı temiz tuttum|Dünya hepimizin evi.|Etraftan bir çöpü kaldır!
🌟|Hizmet|Başkasına yardım etmek.|Bugün kime yardım edeceksin?`,
      neden: ['Yükü paylaşınca hep beraber taşıdık.', 'Gizlice yapılan iyilik içten gelir.', 'Beraber çalışınca iş bereketlendi.', '“Bana ne” deyince görmezden geldik.', 'Alkış bekleyince “bak ben yaptım” dedik.', 'Hepsini tek başımıza yapınca yorulduk.'],
    },
  },
};

/** Ariflerin Satrancı'nın çocuk oyunu: eski tahtadan seçilen hâller, çocuk diliyle. */
export const VISAL_COCUK: Metin = {
  kareler: `
🌸|Güzellik|Allah her şeyi ne güzel yaratmış!|Etrafında güzel bir şey göster!
🌈|Umut|Allah’ın bizi sevdiğini ve bağışladığını biliriz.|Ne olmasını umuyorsun?
💧|Merhamet|Acıyıp yardım etmek.|En son kime ya da hangi hayvana yardım ettin?
👋|Selam|Selam, güzel bir başlangıçtır.|Yanındakine selam ver!
🥊|Kavga|Kavgada herkes kaybeder.|Kavga etmeden nasıl anlaşırız?
⏱️|Zaman|Vakit çok değerlidir.|Bugün en çok ne yaptın?
🐾|Yola çıktım|Yürüyen bir yere varır.|Olduğun yerde beş adım yürü!
🌿|Fırsat|İyilik için güzel bir an.|Şu an hangi iyiliği yapabilirsin?
😌|Gönlüm rahat|İyilik edince içimiz rahatlar.|Rahat bir nefes al!
🎭|Doğru söylemedim|Yalan bizi dostlarımızdan uzaklaştırır.|Doğruyu söylemek neden iyi?
😤|Kıskandım|Arkadaşının sevincine sevinmeyi öğreniriz.|Birini tebrik et!
🤝|Söz|Verdiğimiz sözü tutarız.|Hangi sözü tuttun?
💭|Düşündüm|Önce düşün, sonra yap.|Gözünü kapat, üçe kadar say!
🌹|Güzel ahlak|Güzel davranışlar.|En güzel huyun hangisi?
🏡|Allah’ı hatırladım|Bazı yerler ve güzellikler bize O’nu hatırlatır.|Sana Allah’ı ne hatırlatır?
😳|Utandım|Yanlışımıza utanır, düzeltiriz.|Nasıl düzeltirsin?
🌬️|Sakinleştim|Durup dinlenmek iyi gelir.|Rüzgâr gibi yavaşça üfle!
🃏|Hile yaptım|Hile yapınca oyunun tadı kaçar.|Kaybedince ne dersin?
🌧️|Zor gün|Zor günler de geçer.|Zor gününde sana kim sarıldı?
🌳|Sabır|Beklemeyi ve dayanmayı bilmek.|Neyi beklemek zor geliyor?
🎶|Neşe|İçimizden gelen sevinç.|Neşeli bir ses çıkar!
😇|Güzel insan|Güzel ahlak yüzümüze yansır.|Kimin yanında mutlu olursun?
🫶|Affettim|Affetmek büyük bir iyiliktir.|“Affettim” demek kolay mı?
😡|Öfkelendim|Kızmak normaldir, incitmek değil.|Kızınca derin bir nefes al!
🤍|Vefa|Sevdiklerimizi unutmayız.|Bugün kimi arayalım?
🌱|Yeniden başladım|Yanlış yapınca özür diler, yeniden başlarız.|Neyi yeniden denemek istersin?
🙏|Şükür|Allah’a teşekkür etmek.|Bugün neye şükredersin?
🫂|Sevgi|Karşılık beklemeden sevmek.|Sevdiğin birine sarıl ya da el salla!
👑|Kibirlendim|Kimse kimseden üstün değildir.|Yanındakinin iyi yaptığı bir şeyi söyle!
🤲|Dua|Allah’la konuşmak.|Ne için dua etmek istersin?
💫|Kavuşma|Yolun sonu: Allah’ı sevmek ve sevdiği gibi yaşamaya çalışmak.|Bu yolda en çok hangi kareyi sevdin?`,
  neden: ['Merhamet edenin gönlü rahat olur.', 'Her iyilik bize Allah’ı hatırlatır.', 'Güzel ahlak insanı güzelleştirir.', 'Sabreden, şükretmeyi de öğrenir.', 'Kıskanınca kavga ettik.', 'Hile yapınca doğruyu söyleyemedik.', 'Öfkelenip kırınca utandık.', 'Kibirlenen, zor günde yalnız kalır.'],
};
