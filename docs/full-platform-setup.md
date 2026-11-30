# Tam platform kurulumu

Bu teslimde Aşama 3–6 için kaynak kod, API uçları ve sürümlü migrationlar hazırlandı. Repository içindeki `supabase/config.toml` ve Supabase GitHub Integration birlikte kullanılır; `main` dalına gelen yeni migrationlar canlı production veritabanına otomatik uygulanır.

1. Supabase Dashboard > Integrations > GitHub Integration bölümünde `arifkaramann-dev/ahdevefaa`, çalışma dizini `.`, production branch `main` ve **Deploy to production** açık olmalıdır. Migrationları SQL Editor'a kopyalamayın; yeni SQL yalnızca `supabase/migrations/` içine eklenir ve GitHub'a gönderilir.
2. Mevcut canlı şema daha önce SQL Editor'dan kurulmuşsa, ilk otomatik çalıştırmadan önce Supabase migration geçmişi ile şemanın eşleştirildiğini kontrol edin. Migration geçmişi boşsa eski dosyaları yeniden çalıştırmak yerine yalnızca gerçekten uygulanmış sürümleri `migration repair --status applied` ile işaretleyin. Bu işlem SQL çalıştırmaz ve tablo/veri silmez.
3. Entegrasyon sonradan bağlandıysa, bekleyen dosyaların taranmasını başlatmak için `main` dalına güvenli bir dokümantasyon değişikliği gönderin. Entegrasyon, timestamp sırasındaki bekleyen migrationları birlikte uygular; aynı migrationı SQL Editor'da ikinci kez çalıştırmayın.
4. Supabase Storage'da `avatars-private` ve migration tarafından oluşturulan `platform-media` bucket'larının private olduğundan emin olun. Storage policy'leri ve `media_files` sahiplik kayıtlarını canlı ortamda kontrol edin.
5. Auth URL, redirect ve e-posta ayarlarını gerçek uygulama origin'iyle eşleştirin. `AHDE_SUPABASE_URL` tam HTTPS project URL, `AHDE_SUPABASE_PUBLISHABLE_KEY` publishable veya legacy anon anahtarı olmalıdır; aynı değerler legacy `NEXT_PUBLIC_SUPABASE_URL`/`NEXT_PUBLIC_SUPABASE_ANON_KEY` adlarıyla da kullanılabilir; service-role anahtarı kullanılmaz.
6. Realtime publication'a `messages`, `notifications` ve ihtiyaç duyulan güvenli tabloları ekleyin; RLS'yi doğrulamadan yayın açmayın.
7. İleri tarihli mektup ve vazife hatırlatmaları için `20261122020000_scheduling.sql` migration'ını yalnızca `private.process_due_items()` idempotent biçimde tamamlandıktan ve pg_cron yetkisi incelendikten sonra etkinleştirin.

Temel Supabase bağlantısı ve önceki migrationlar doğrulanmıştır. Rutinlerim modülünün canlı Auth/CRUD/RLS akışı için rutin migration’larının ayrıca uygulanması gerekir; destek programı, rehberlik güvenlik ve haftalık değerlendirme migration’ları uygulanmadan ilgili akışlar eksik veya kullanılamaz kalır.

## Canlıda “şema hazır değil” kontrolü

Tablolar mevcut olsa bile `authenticated` rolünün tablo yetkisi yoksa uygulamanın probe sorgusu hata verebilir. Özellikle `teacher_requests` için `20261130100000_teacher_flow_reliability.sql` migration'ı `SELECT` yetkisini ve RLS politikasını tamamlar. Bu migration beklemedeyse SQL Editor'da elle çalıştırmak yerine entegrasyon ayarlarını doğrulayıp yeni bir GitHub commit'i gönderin; veriler ve tablolar korunur.
