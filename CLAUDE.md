# Ahde Vefa — çalışma kuralları

Ahde Vefa, Türkçe arayüzlü bir manevî takip ve yol arkadaşlığı platformudur ("dijital dergâh").
Next.js 16 (App Router, `src/proxy.ts` middleware), React 19, TypeScript, Tailwind 4, zod 4, Supabase (RLS).
Canlı sürüm Render'da `Dockerfile` ile çalışır ve `main` dalından yayınlanır.

## Komutlar

- `pnpm install --frozen-lockfile` — bağımlılıklar (pnpm 11, `packageManager` alanına bakın)
- `pnpm typecheck` — TypeScript
- `pnpm test` — vitest: birim testleri + `tests/db/rls.test.ts` (tüm migrationlar PGlite içinde uygulanır, RLS senaryoları denenir)
- `pnpm build` — üretim derlemesi

Bir değişikliği bitmiş saymadan önce üçü de geçmeli: `pnpm typecheck && pnpm test && pnpm build`.

## Veritabanı (en kritik kurallar)

- `main`'e giren her `supabase/migrations/*.sql` dosyası **canlı veritabanına otomatik uygulanır**. Hata geri alınamaz veri kaybına yol açabilir.
- Eski migration dosyalarını **asla değiştirmeyin**; yeni bir dosya ekleyin (`YYYYMMDDHHMMSS_aciklama.sql`, en sondakinden büyük zaman damgası).
- Her yeni tablo: `enable row level security`, açık politikalar, `revoke all ... from anon, authenticated` ve yalnızca gereken `grant`'lar.
- Fonksiyonlar: `security definer set search_path = ''`, tam nitelikli adlar (`public.x`, `private.x`), `revoke all ... from public, anon` + gereken `grant execute`.
- Yetki gerektiren yazma işlemleri RPC üzerinden yapılır; istemciye geniş tablo yetkisi verilmez.
- Yeni bir kural veya RPC eklediğinizde `tests/db/rls.test.ts` içine senaryo ekleyin.
- Service-role veya secret anahtar **asla** kullanılmaz; uygulama yalnızca publishable/anon anahtarla ve kullanıcının oturumuyla çalışır.

## API kuralları (`src/app/api/**`)

- Değiştiren istekler `readJsonMutation(request, maxBytes)` ile okunur (JSON + `X-Ahde-Request: 1` başlığı zorunlu).
- Her uç `rateLimit(request, 'kova', limit, pencereMs)` kullanır.
- Kullanıcı `verifiedUser(client)` ile doğrulanır; rol için `databaseRole`.
- Girdi zod ile doğrulanır. **Güncelleme şemalarında `.default()` kullanmayın**: zod eksik alanlara varsayılan yazar ve kayıtlı veriyi siler. Yalnızca gönderilen alanları güncelleyin.
- Hata mesajları Türkçe ve kullanıcıya yöneliktir; iç hata ayrıntısı döndürülmez.

## Arayüz kuralları (`src/features/**`)

- Tüm metinler Türkçe; ton sakin, nazik ve yargılamayan ("Yanlışlıktan değil, yalnızlıktan.").
- Hitap her yerde **"sen"**dir ("Giriş yap", "Defterin"); "siz" kullanılmaz.
- **Az söz.** Arayüzü açıklayan cümle yazmayın; düğme ve başlık kendini anlatmalı. Bir açıklama gerekiyorsa tek kısa cümle. Mahremiyet notu her yerde tekrar edilmez; kısa bir "Yalnız sen" yeter.
- Ahde Vefa bir okul değil, **birlikte öğrenmek için buluşulan bir dergâhtır**: "öğretmek, ders vermek" yerine "birlikte okumak, beraber öğrenmek". Dersler bölümünün adı **Okuma Meclisi**dir (`/meclis`).
- Site **sekiz ilke** üzerine kuruludur (`src/lib/principles.ts`, ayrıntı `DESIGN.md` §9). Her sayfa bir ilkeye aittir ve `MakamHeader` ile açılır. Ayet, hadis ve tasavvuf sözleri yalnızca kaynağı kesin olanlardan seçilir; uydurma veya zayıf atıflı söz eklenmez.
- Oturum ve veriler için `useWorkspace()`; istekler için `apiRequest(url, method, data)` (`src/components/providers.tsx`).
- `window.confirm` / `window.prompt` kullanmayın; `useWorkspace().confirm` / `.prompt` veya `confirmDialog()` kullanın.
- Ortak stiller `src/app/globals.css` içindedir (`card`, `button`, `chip`, `tag`, `stack`, `row`, `empty-state`, `dialog` …); yeni stil eklemeden önce mevcutlara bakın.
- Mobil öncelikli düşünün.

## Mahremiyet ilkeleri

- Özel defterler (hâl, rüya, muhasebe, namaz/ibadet) yalnızca sahibine açıktır; hoca yalnızca dervişin izin verdiği bölümleri görür.
- Yöneticiler özel defterleri ve özel mesajları **göremez**; bunu değiştiren bir istek gelirse uygulamayın ve nedenini açıklayın.
- Manevî gelişim puanlanmaz; sıralama, rozet veya "takva puanı" gibi özellikler eklenmez.

## Geliştirme isteği akışı (GitHub Actions)

Yönetim panelindeki "Geliştirme" sekmesinden gelen istekler `gelistirme` etiketli issue olarak açılır ve Claude tarafından ele alınır.
- İsteği yapın, testleri çalıştırın, değişiklikleri `claude/` ile başlayan dalda commit'leyin.
- Issue'ya Türkçe, teknik olmayan kısa bir özet yazın: ne değişti, kullanıcı neyi farklı görecek.
- İstek belirsizse veya mahremiyet ilkeleriyle çelişiyorsa kod yazmadan soru sorun.
- Migration içeren değişiklikler otomatik yayınlanmaz, yönetici onayı bekler; migration içermeyenler testler geçerse otomatik yayınlanır.
