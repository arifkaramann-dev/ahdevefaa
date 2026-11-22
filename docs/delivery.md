# İlk teslim — Aşama 1 ve 2

Ahde Vefa'nın ilk sürümü Next.js 16, React 19, TypeScript, Tailwind CSS ve Supabase SSR entegrasyonuyla hazırlanmıştır. Mobil alt navigasyon, masaüstü sol menü ve orman yeşili/kırık beyaz/eskitilmiş altın tasarım dili uygulanmıştır. Dergâh karşılama sayfası, giriş/kayıt, profil, kişisel oda ekranları ve açıkça sonraki aşama olarak belirtilen modüller bulunur.

## Kodlanan işlevler

Hâl kayıtları, 24 saatlik çizelge, namaz ve ibadet takibi, kişisel virdler ve miktar kayıtları, rüya defteri, muhasebe ve özel sorular, birleşik takvim için ekranlar ve gerçek API/veritabanı bağlantı kodu hazırdır. Kişisel kayıtlar tarayıcıda sahte veya geçici kalıcı veri olarak saklanmaz. Bu modüller gerçek giriş, kurulmuş şema ve onaylı derviş/hoca/yönetici rolü olmadan özel kayıt oluşturmaz.

Supabase şema dosyası 30 uygulama tablosu, foreign key ve indeksler, RLS politikaları, güvenli rol sistemi, özel depolama politikaları ve kendi hesabını silme işlevini içerir. Modül ve kayıt bazlı hoca paylaşımı kullanıcı iznine ve aktif bağlantıya bağlıdır. Yönetici rolü özel günlük ve mesajlara genel okuma yetkisi vermez.

## Doğrulanan sonuçlar

TypeScript kontrolü ve Next.js üretim derlemesi başarılıdır. Standalone sunucu çıktısı oluşmuştur. Önizleme sunucusu 3000 portunda platform tarafından yönetilir. Sağlık endpoint'i HTTP 200 döndürür; rota manifesti kaynakla eşleşen 15 sayfa içerir ve bütün sayfalar HTTP 200 ile açılmıştır. Özel mutation başlığı taşımayan değişiklik istekleri HTTP 403 ile reddedilmiştir. PWA manifesti ve statik service worker erişilebilir; service worker özel kayıtlar veya API yanıtlarını cache etmez.

Son migrationdaki 209 SQL ifadesi yerel SQL parser ile sözdizimi açısından kontrol edilmiştir. Fonksiyon revoke/grant imzaları deklarasyonlarla eşleştirilmiştir. Hâl API doğrulaması bütün 11 izinli değeri kabul edip liste dışı değerleri ve sahte sahiplik alanını reddetmiştir. Form sınırları API ile eşleştirilmiş, oturum yenilemesindeki cache başlıkları korunmuştur. Bu kaynak/sözdizimi kontrolleri gerçek Supabase RLS/trigger/grant yürütme testi yerine geçmez.

## Açık kurulum engeli

Güvenli ortamda Supabase URL ve anahtar değerleri bulunmasına rağmen biçim kontrolünde geçerli Supabase proje URL'si ve publishable/anon anahtarı doğrulanamamıştır. Değerler hiçbir mesaja, dosyaya veya loga yazılmamıştır. Bu yüzden uygulama bağlantıyı hazır göstermemekte ve gerçek giriş/kayıt veya özel veri saklamanın başarılı olduğunu iddia etmemektedir.

Migration hiçbir canlı veritabanına uygulanmamıştır. Gerçek Auth, kayıt CRUD'u, paylaşım/geri alma, Storage, hesap silme ve RLS sınırları canlı Supabase projesinde doğrulanmamıştır. Canlı kullanım için önce doğru proje bağlantı bilgileri, ardından incelenmiş migration ve Auth Site URL/e-posta ayarları gerekir. Yeni kullanıcılar üye olarak başlar; Aşama 3 hoca paneli henüz yoktur. İlk aşamada onaylı hoca/derviş bağlantıları güvenilir veritabanı sahibi tarafından kurulum belgesindeki yöntemle tanımlanır.

## Sonraki aşamalar

Aşama 3 hoca başvuru/onay ve yönetim paneli; Aşama 4 sosyal alan/kardeşlik; Aşama 5 mesajlaşma, ses kaydı, Realtime ve bildirimler; Aşama 6 sohbetler, kütüphane, etkinlik ve mektuplardır. Şema tablolarının mevcut olması bu sonraki işlevlerin uygulamada kullanılabilir olduğu anlamına gelmez.

## Kurulum belgeleri

`docs/supabase-setup.md` bağlantı, migration, Auth ve rol ayarlarını; `docs/security.md` gizlilik yaklaşımını ve üretim öncesi sınırları açıklar. `TODO.md` tamamlanan kod ile canlı kuruluma bağlı açık koşulları ayırır. Bu sürüm bağımsız güvenlik denetimi veya hukukî/KVKK uygunluk sertifikası değildir. Yayınlama ayrı bir kullanıcı kontrollü işlemdir; Önizleme canlı yayın değildir.
