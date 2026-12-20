# Ahde Vefa — Dijital Dergâh

“Yanlışlıktan değil, yalnızlıktan. Birbirinin yükünü hafifletmeye çalışan yol arkadaşları.”

Ahde Vefa, Next.js App Router, TypeScript, Tailwind CSS ve Supabase üzerinde mobil öncelikli manevî takip platformudur. Aşama 1–6 için kaynak kod, modül rotaları, API uçları ve migration dosyaları hazırlanmıştır; bağlantı kurulmadan çalışanmış gibi sahte veri sunulmaz.

## Çalıştırma

Node.js 22 ve `pnpm@11.25.0` ile `pnpm install --frozen-lockfile`, ardından `pnpm dev` kullanılır. Uygulama `0.0.0.0:3000` üzerinde dinler. Üretim için `pnpm build` ve `pnpm start` veya standalone `Dockerfile` kullanılır. `pnpm typecheck` kaynak kodu doğrular.

`pnpm test` birim testlerini ve RLS senaryolarını çalıştırır: tüm migrationlar PGlite (WASM PostgreSQL) içinde sırayla uygulanır ve mesajlaşma, mektup, bildirim, paylaşım izinleri ve moderasyon kuralları gerçek politikalara karşı denenir. Yeni bir migration yazdığınızda önce bu testleri çalıştırın.

Canlı sürüm Render üzerinde `Dockerfile` ile çalışır ve `main` dalından otomatik yayınlanır. GitHub Actions'taki **CI** iş akışı her push'ta typecheck, test ve build çalıştırır; **Apply Supabase migrations** iş akışı ise `supabase/migrations/` değiştiğinde yeni migrationları canlı veritabanına uygular. Bu nedenle migration içeren bir push doğrudan canlı veritabanını değiştirir.

## Supabase kurulumu

Supabase proje URL'si `AHDE_SUPABASE_URL`, publishable veya legacy anon anahtarı `AHDE_SUPABASE_PUBLISHABLE_KEY` ortam değişkenleriyle verilir. Anahtarlar güvenli ortam üzerinden sağlanır; kaynak dosyalara, Git'e veya loglara yazılmaz. Service-role veya secret anahtarı kullanılmaz. Bağlantı bilgileri yalnızca sunucu runtime'ında okunur; derleme sırasında gerekli değildir.

`supabase/migrations/` altındaki migrationlar ve `supabase/config.toml`, Supabase GitHub Integration ile production `main` dalına bağlanmıştır. Yeni bir veritabanı değişikliğinde yalnızca yeni migration dosyası ekleyip GitHub'a push etmek yeterlidir; SQL Editor'a tekrar tekrar kopyalama yapılmaz. İlk kurulumda daha önce elle uygulanmış migrationların Supabase migration geçmişiyle hizalı olduğu kontrol edilmelidir. Auth yönlendirme/e-posta ayarları ve canlı kurulum sınırları için `docs/supabase-setup.md` ile `docs/full-platform-setup.md` okunmalıdır.

Yeni kayıt normal üyedir; hoca/yönetici kendi kendine seçilemez. Hoca başvuru/onay paneli ve yönetim API'leri migrationdaki guarded RPC'lere bağlıdır. Kişisel oda erişimi hem sunucu hem RLS tarafından kontrol edilir.

## Kişisel oda

Hâl defteri tarih/saatli kayıtlar, düzenleme/silme, günlük/haftalık/aylık dönemler ve 24 saat çizelgesi içerir. Namaz takibi beş vakti, diğer ibadetler kişisel adları ve günlük/kaza/nafile kategorilerini destekler. Vird defteri tarih/sıklık/hedef ve günlük miktar kayıtlarını raporlar. Rüya defteri kişisel not ve duyguları, muhasebe defteri altı başlangıç sorusu ve kişisel soruları içerir. Birleşik takvim gün bazında kayıt türlerini ayırır.

Tek kayıt veya tüm modül için aktif hocayla paylaşım açıkça seçilir ve geri alınabilir. Modül paylaşımı gelecekteki kayıtları da kapsar. İzin geri alma önceki görüntülemeyi geri getirmez.

## Mahremiyet ve sınırlar

Hassas veriler varsayılan olarak yalnız sahibine açıktır. Yönetici rolüne tüm özel defterleri veya mesajları okuma yetkisi verilmez. RLS ve sunucu sahiplik kontrolleri güvenlik sınırıdır; arayüzde gizleme yetkilendirme değildir. Veri dışa aktarma ve yeniden şifre doğrulamasıyla hesap silme profil sayfasındadır.

PWA service worker yalnız statik offline sayfa ve ikonları cache eder. Özel sayfalar, API yanıtları veya kişisel kayıtlar offline cache/localStorage içinde saklanmaz. Uçtan uca şifreleme sunulmaz. Veritabanı sahibi ve altyapı operatörlerinin teknik erişimi olabilir. Bu ilk teslim üretim güvenlik sertifikası, bağımsız sızma testi veya hukukî/KVKK uygunluk değerlendirmesi değildir. Ayrıntılar `docs/security.md` içindedir.

## Yapı

`src/app` rotaları ve API'leri; `src/components` ortak uygulama çerçevesini; `src/features` kişisel oda, Auth, profil ve bilgi ekranlarını; `src/lib` veri sözleşmesi ve Supabase yardımcılarını içerir. `supabase/migrations` sürümlü veritabanı şemasını, `public` PWA ve marka varlıklarını, `docs` kurulum/güvenlik belgelerini tutar. Rutinlerim; namaz omurgası, günlük enerji/kapasite seçimi, sonraki küçük adım ve şefkatli ritim takibiyle yürütücü işlev destek programı olarak çalışır. Onaylanan kapsam `plan.md`, açık teslim koşulları `TODO.md` dosyasındadır.

## Uygulama içinden geliştirme istekleri (Claude)

Yönetim alanındaki **Geliştirme** sekmesinden yöneticiler Claude'a hata veya değişiklik isteği gönderebilir. Akış:

1. Uygulama isteği GitHub'da `gelistirme` etiketli bir issue olarak açar.
2. `.github/workflows/claude-dev.yml` içindeki Claude Code Action isteği uygular, `claude/issue-<no>-…` dalına commit'ler ve issue'ya Türkçe özet yazar.
3. `deliver` adımı dalı typecheck, test ve build ile doğrular.
   - Migration içermiyorsa değişikliği doğrudan `main`'e alır; Render yeni sürümü yayınlar.
   - Migration içeriyorsa bir Pull Request açar; yönetici sekmedeki **Onayla ve yayınla** düğmesiyle birleştirir.
4. Takip mesajları sekmeden yazılır (issue'ya `@claude` yorumu olarak gider).

Kurulum (bir kez):

- **GitHub secret `CLAUDE_CODE_OAUTH_TOKEN`:** Claude Pro/Max hesabıyla kendi bilgisayarınızda `claude setup-token` çalıştırıp çıkan değeri ekleyin.
- **Fine-grained GitHub token:** Yalnızca bu depo için; *Contents*, *Issues* ve *Pull requests* izinleri okuma/yazma. Aynı token'ı iki yere ekleyin:
  - GitHub secret `AHDE_BOT_TOKEN` (iş akışı dal/PR/merge işlemleri için),
  - Render ortam değişkeni `AHDE_GITHUB_TOKEN` (uygulamanın issue açabilmesi için). İsteğe bağlı `AHDE_GITHUB_REPO` (varsayılan `arifkaramann-dev/ahdevefaa`).
- Render'da **Auto-Deploy** açık olmalı.

Not: Depo herkese açıksa issue'lar, yani istek metinleri de herkese açıktır. İsteklere kişisel veri veya şifre yazılmamalıdır; depoyu özel yapmak önerilir.

## Telefon bildirimleri (Web Push)

Mesaj, vazife, arkadaşlık, yeni sohbet/buluşma, yönetici duyuruları ve mübarek gün tebrikleri uygulama kapalıyken de telefona gider. Üye, Profil → Bildirim tercihleri veya Bildirimlerim sayfasındaki “Bildirimleri aç” düğmesiyle cihazını kaydeder. iPhone'da önce siteyi ana ekrana eklemek gerekir (iOS 16.4+).

Kurulum (bir kez):

1. VAPID anahtarları: `npx web-push generate-vapid-keys`
2. Render ortam değişkenleri: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `PUSH_DISPATCH_SECRET` (en az 32 karakter rastgele bir değer).
3. Aynı `PUSH_DISPATCH_SECRET` değerini GitHub'a Actions secret olarak ekleyin (günlük tebrik iş akışı `daily-notifications.yml` kullanır).
4. Veritabanına sırrın SHA-256 özetini yazın (sırrın kendisi veritabanına girmez):
   `insert into private.push_config(id, secret_hash) values (1, encode(sha256(convert_to('<SIR>', 'UTF8')), 'hex')) on conflict (id) do update set secret_hash = excluded.secret_hash, updated_at = now();`

Sunucu hiçbir zaman ayrıcalıklı veritabanı anahtarı kullanmaz; bekleyen bildirimleri yalnızca bu sırla korunan `push_run` fonksiyonundan alır. Bildirim metinleri kısa tutulur, özel defter veya mesaj içeriği gönderilmez. Mübarek günler Yönetim → “Duyuru ve özel günler” sekmesinden yönetilir.

## Render'a yayın

Her başarılı CI çalışmasından sonra `deploy.yml` Render'ın Deploy Hook adresini çağırır; böylece `main`'e giren her değişiklik kendiliğinden yayınlanır. Yönetim → Geliştirme sekmesinde son değişiklikler, hangisinin yayında olduğu (Render'ın `RENDER_GIT_COMMIT` değişkeni) ve bir "Render'da yayınla" düğmesi bulunur.

Kurulum: Render → servis → Settings → **Deploy Hook** adresini kopyalayın; Render ortam değişkenlerine `RENDER_DEPLOY_HOOK_URL`, GitHub Actions secret'larına da aynı adla ekleyin. Bu adres gizlidir: bilen herkes yayın başlatabilir.
