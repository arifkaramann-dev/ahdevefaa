# Ahde Vefa — Geliştirme Yol Haritası

> Kod tabanının tamamı (API, arayüz, 18 migration) incelenerek 20 Aralık 2026'da çıkarıldı.
> `TODO.md` ilk teslimin durum belgesidir; bu dosya bundan sonraki çalışma listesidir.
> Her madde bir commit/iş paketi olacak şekilde yazıldı. Tamamlanan maddeler `[x]` ile işaretlenir.

## Genel durum

- `pnpm typecheck` ve `pnpm build` hatasız geçiyor.
- Kişisel oda (hâl, namaz, ibadet, vird, rüya, muhasebe, takvim), Rutinlerim panosu, kitaplık/dersler ve hoca başvuru/vazife akışı kodda büyük ölçüde hazır.
- Sosyal alan, mesajlaşma, bildirimler, yönetim ve içerik yayınlama ise iskelet seviyesinde: API'lerin bir kısmı var, arayüz ya eksik ya da veritabanı yetkileri buna izin vermiyor.
- Hiç otomatik test ve lint yok. Bu yüzden aşağıdaki hataların çoğu fark edilmeden kalmış.

---

## P0 — Kritik: çalışmayan özellikler ve güvenlik açıkları

- [x] **Mesajlaşma RLS'i bozuk.** `20261125020000_remaining_platform.sql` içinde:
  - `conversation_members_self_read` politikası kendi tablosunu sorguluyor. PostgreSQL bunu "infinite recursion" hatasıyla reddeder. Ayrıca alt sorgudaki nitelenmemiş `conversation_id`, `me.conversation_id`'ye çözülüyor; yani koşul her zaman doğru.
  - `conversations_member_read` içindeki `cm.conversation_id=id` ifadesinde `id`, `cm.id`'ye çözülüyor. Sonuç: hiçbir konuşma görünmez.
  - Çözüm: yeni migration'da `security definer` bir `private.is_conversation_member()` yardımcı fonksiyonu yazmak ve politikaları buna bağlamak.
- [x] **Mesajlar değiştirilebiliyor.** `grant update on messages` ve `messages_member_update` birlikte, konuşmadaki herkesin karşı tarafın mesaj metnini değiştirmesine izin veriyor. UPDATE yetkisi kaldırılmalı; okundu bilgisi zaten `mark_conversation_read` RPC'siyle tutuluyor.
- [x] **Herkese mektup gönderilebiliyor.** `letters` tablosunda insert/update yetkisi tüm kolonları kapsıyor ve `recipient_id` serbest. Herhangi bir kullanıcıya istenmeyen mektup gönderilebilir, `status` ve `delivered_at` elle değiştirilebilir. Kolon yetkileri daraltılmalı; alıcı yalnızca kendisi ya da bağlantılı hoca/derviş olabilmeli.
- [x] **Kısmi güncellemeler veriyi siliyor** (zod 4 `.partial()` / `.optional()` boş alanlara varsayılan değer yazıyor; doğrulandı):
  - Kitaplığım'da bir kitabın durumu değiştirilince **yazar bilgisi silinir**, başlangıç ve bitiş tarihleri `null` olur (`/api/study` PATCH).
  - Ders güncellemesi açıklamayı ve kategoriyi sıfırlar.
  - `update_assignment` başlangıç tarihini sunucunun açıldığı güne, açıklamayı boşa çeker.
  - Çözüm: güncelleme şemalarını varsayılansız ayrı tanımlamak.
- [x] **Bildirimler oluşturulamıyor.** Hoca vazife verdiğinde `/api/teacher` öğrenci için `notifications` tablosuna doğrudan yazmaya çalışıyor. Ancak bu tabloda insert yetkisi ve politikası yok; hata da sessizce yutuluyor. Sadece mesaj bildirimi çalışıyor. Çözüm: `security definer` bir `notify_user()` fonksiyonu yazmak ya da tetikleyiciler kullanmak (vazife, bağlantı onayı, hoca onayı, yorum).
- [x] **İstek sınırlama tek kovaya düşebiliyor.** `rate-limit.ts` yalnızca `x-real-ip` başlığına bakıyor. Bu başlık yoksa bütün kullanıcılar `unknown-client` kovasını paylaşır. Örneğin 10 dakikada toplam 12 giriş denemesinden sonra **kimse giriş yapamaz**. Sınırlayıcı ayrıca sunucu belleğinde tutulduğu için birden fazla sunucu kopyasında işe yaramaz. Önce yayın ortamı netleşmeli.
- [x] **İleri tarihli mektup hemen okunuyor.** "Kendime gönder" seçeneğinde `recipient_id` boş kalıyor. Bu yüzden teslim mantığı hiç çalışmıyor ve mektup yazıldığı anda arşivde tam metniyle görünüyor. Teslim tarihine kadar içerik gizlenmeli.
- [x] **Ana sayfa görseli kırık.** `home-page.tsx` görseli `/manus-storage/...` adresinden yüklüyor ama bu dosya `public/` içinde yok. Görsel projeye eklenmeli. `next.config.ts` içindeki Manus kaynağı ve `app.config.ts` de temizlenmeli.

## P1 — Veri tutarlılığı ve kullanıcı deneyimi hataları

- [x] Rutinlerim panosunda vazife miktarı kaydedildikten veya vazife başka vakte taşındıktan sonra **pano güncellenmiyor**. `load()` yalnızca rutinleri yeniliyor, vazife verisi ise `useWorkspace` içinde ve orada yenilenmiyor.
- [x] **Tek seferlik vazife** tamamlandıktan sonra bitiş tarihine kadar her gün yeniden açık görünüyor, çünkü tamamlanma yalnızca o günün kaydına bakılarak hesaplanıyor.
- [x] Namaz durumu iki ayrı yerden okunuyor (`/api/routines` ve workspace). Rutinlerim'de işaretlenen namaz ana sayfada ve Kayıtlarım'da yenilemeden görünmüyor. Tek kaynak olmalı.
- [x] Bildirim tercihleri kayıtlı değerleri yüklemiyor. Her açılışta hepsi "açık" görünüyor ve kaydedilince önceki seçimlerin üzerine yazılıyor. Etiketler de İngilizce anahtar olarak görünüyor (`audio message`).
- [x] Görev panosundaki kişisel rutin kartında kalem ikonu süs olarak duruyor, tıklanınca bir şey olmuyor. Kişisel rutinler vakit, saat veya tarih değiştirilerek taşınamıyor ve ertelenemiyor (`TODO.md` 95. madde).
- [x] "Manevî başlangıç" hazır planı, namaz omurgasının kopyası olan gereksiz bir "Beş vakit namaz" rutini oluşturuyor.
- [x] `/api/teacher` içinde `start_date` varsayılanı modül yüklenirken hesaplanıyor. Uzun süre açık kalan sunucuda eski bir tarih kullanılıyor.
- [x] Sosyal akıştaki "Kaydet" düğmesi yalnızca kaydediyor. Kaydı geri alma ve kaydedilenler listesi yok.
- [x] Şikâyet akışı `window.prompt`, silme işlemleri `window.confirm` kullanıyor. Bunlar uygulamanın kendi diyalog bileşeniyle değiştirilmeli.

## P2 — Eksik özellikler (`TODO.md`'deki açık maddeler)

### Hoca ve derviş
- [x] Dervişin hocasıyla **paylaştığı rüya, hâl ve muhasebe kayıtlarını hocanın göreceği bir ekran yok**. API ve arayüzde yalnızca namaz, ibadet ve vird özeti gösteriliyor.
- [x] Hoca verdiği vazifeyi düzenleyemiyor ve silemiyor. API'de güncelleme var, silme yok; arayüzde ikisi de yok.
- [x] Bağlantıyı sonlandırma akışı yok: ne hoca ne derviş ilişkiyi bitirebiliyor. Bağlantı bitince rol ve paylaşım izinleri de geri alınmalı.
- [x] Derviş, Hocam sayfasında aktif bağlantısını göremiyor; sayfa hoca dizinini göstermeye devam ediyor.
- [x] Talebe detayında "mesaj gönder" kısayolu yok.

### Mesajlaşma ve bildirimler
- [x] Konuşma başlatma arayüzü yok; API'de `start` var ama hiçbir ekran onu çağırmıyor.
- [x] Gerçek zamanlı güncelleme yok. *(Çözüm: açık sekmede 15 sn'de bir yoklama; Supabase Realtime ileride eklenebilir.)* `/api/realtime` hiçbir yerde kullanılmıyor.
- [x] Sesli mesaj ve dosya gönderimi yok (`/api/files` hazır ama kullanılmıyor).
- [x] Bildirim zili ikonlu ve okunmamış sayısıyla gösterilmeli; bildirime tıklayınca ilgili sayfaya gitmeli ve okundu sayılmalı.

### Topluluk
- [x] Gönderilerde yazar adı ve avatarı, yorumlarda yorumu kimin yazdığı görünmüyor.
- [x] Kullanıcı kendi gönderisini ve yorumunu silemiyor (yetkisi var, arayüzü yok).
- [x] Engelleme arayüzü yok; engellenen kullanıcının içeriği akışta gizlenmiyor.
- [x] Gönderi türü seçimi yok (kıssa, soru, dua talebi vb.).

### Yönetim
- [x] İstatistikler API'den geliyor ama ekranda gösterilmiyor.
- [x] Şikâyet inceleme ekranı yok; yöneticinin `reports` tablosunu okuma yetkisi de yok.
- [x] Kullanıcı arama, rol değiştirme ve askıya alma arayüzü yok (RPC'ler hazır).
- [x] Hoca başvurularında başvuranın adı görünmüyor.

### İçerik (sohbetler, kütüphane, etkinlikler)
- [x] Hoca ve yönetici için yayınlama arayüzü yok. `lessons`, `library_items` ve `events` tablolarında insert politikası olmadığı için `/api/content` POST şu an **her zaman başarısız oluyor**.
- [x] Etkinliğe katılım (RSVP) arayüzü yok (`event_registrations` tablosu hazır).
- [x] Mektuplarda alıcı seçimi (hoca veya derviş) yok.

## P3 — Teknik borç ve altyapı

- [x] `.github/workflows/supabase-migrations.yml`: her satırın arasında fazladan boş satır var; temizlenmeli. 7 Aralık'tan beri push'la tetiklenen son 3 çalıştırma başarısız oldu; bugünkü elle başlatılan çalıştırma başarılı.
- [x] Kullanılmayan `/api/realtime` kaldırılmalı. Sunucuda uzun süre açık kalan SSE bağlantısı ve filtresiz `messages` aboneliği var; bunun yerine istemci tarafında Supabase Realtime kullanılmalı.
- [x] Kullanılmayan `teacher_notes` tablosu kaldırılmalı. Politikası öğrencinin bu tabloya yazmasına da izin veriyor.
- [x] `/api/workspace` kişisel kayıtların tüm geçmişini sınırsız çekiyor. Tarih aralığı veya sayfalama eklenmeli.
- [x] Hesap silindiğinde Storage'daki avatar ve medya dosyaları silinmiyor (KVKK açısından sorun).
- [ ] *(Kısmen: API dosyaları ve topluluk/mesaj/içerik ekranları yeniden yazıldı; `study.tsx` kaldı.)* Tek satıra sıkıştırılmış dosyalar okunabilir biçime getirilmeli: `api/admin`, `api/content`, `api/files`, `api/notifications`, `features/messaging`, `features/content`, `features/social`, `features/personal/study.tsx`.
- [ ] ESLint ve Prettier eklenmeli; ortak `DateControl` gibi tekrar eden bileşenler birleştirilmeli.
- [x] *(vitest birim testleri + PGlite üzerinde 19 RLS senaryosu; CI her push'ta çalıştırıyor.)* Testler: önce API doğrulama şemaları için birim testleri, ardından RLS politikaları için pgTAP veya `supabase test db`.
- [x] `TODO.md`, `plan.md`, `README.md` ve `docs/` güncellenmeli; Manus'a ait önizleme ve checkpoint anlatımları temizlenmeli.

## Önerilen sıra

1. P0'daki RLS ve yetki düzeltmeleri tek bir migration'da toplanır (mesajlaşma, mesaj güncelleme, mektuplar, bildirim fonksiyonu, `teacher_notes`).
2. P0'daki uygulama kodu düzeltmeleri (kısmi güncelleme, istek sınırlama, mektup teslimi, ana sayfa görseli).
3. P1 hataları.
4. P2 özellikleri: önce hoca ve derviş akışı, sonra mesajlaşma, yönetim, topluluk ve içerik.
5. P3 maddeleri her pakette fırsat buldukça.
