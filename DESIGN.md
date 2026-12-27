# Ahde Vefa — Tasarım sistemi

> "Başımıza ne geldiyse yanlışlıkla değil, yalnızlıkla geldi."

Ahde Vefa bir sosyal ağ değil, **birlikte öğrenmek için buluşulan bir dijital dergâhtır**. Kimse kimseye yukarıdan ders vermez; yol arkadaşları yan yana öğrenir. Arayüz bir yazma eserin
sayfası, bir avlunun düzeni gibi kurulur: sakin, ölçülü, okunaklı. Süs değil **düzen** konuşur.

## 1. Görsel kimlik — "Mürekkep ve Taş"

| İlke | Arayüzde karşılığı |
|---|---|
| **Edep** | Ölçülü boşluk, sakin renk, bağırmayan düğmeler. |
| **İlim** | Tipografi önce gelir; hiyerarşi kutularla değil, yazıyla kurulur. |
| **İstikamet** | Izgara ve cetvel çizgileri; her öğe bir hizaya oturur. |
| **Vefa** | Tekrar eden imzalar: şemse işareti, fihrist numaraları, çift cetvel. |
| **Muhabbet** | Topluluk alanlarında sıcak kâğıt tonu, kişiye hitap eden dil. |

Esin kaynakları soyut ve seçicidir: yazma eser sayfa düzeni (metin + hâşiye), mimari geometri,
klasik kitap tasarımı, sekiz kollu yıldız (şemse). **Asla** dinî afiş gibi süslenmez.

## 2. Renk

Temel tema **Dergâh** (varsayılan). Sade ve Gece aynı belirteçlerle çalışır.

| Belirteç | Dergâh | Anlam |
|---|---|---|
| `--bg` | `#f4efe4` sıcak fildişi | Sayfa zemini |
| `--surface` | `#fbf8f1` kâğıt | Okuma ve form yüzeyleri |
| `--surface-2/3` | `#f0eadd` / `#e8e0cf` | Gruplama, seçili alan |
| `--ink` | `#1f1c18` koyu kömür | Metin |
| `--ink-2` / `--muted` / `--faint` | `#3d3830` / `#665e52` / `#8a8174` | İkincil metin (AA kontrast) |
| `--line` / `--line-strong` | `#ddd4c3` / `#c2b7a2` taş | Cetveller, kenarlar |
| `--brand` | `#1e3a2f` derin orman | Ana eylem, seçili durum |
| `--accent` / `--accent-ink` | `#a8874f` / `#6b4f2e` antik altın / toprak | Numara, cetvel, vurgu — **az** |
| `--danger` | `#9a3d2e` tuğla | Silme, hata |

Kurallar: altın yalnızca **işaret** için (numara, ince cetvel, odak halkası); geniş alan boyamaz.
Renkler `src/app/globals.css` içindeki belirteçlerden gelir; bileşende sabit renk yazılmaz.

## 3. Tipografi

- **Fraunces** (başlık, alıntı, rakam) — optik boyutlu, editoryal serif; Türkçe karakterler tam.
- **Instrument Sans** (arayüz) — sakin, okunaklı grotesk.
- `next/font` ile kendi sunucumuzdan yüklenir (dış istek yok).

Ölçek (1.25): `--fs-xs 12` · `--fs-sm 14` · `--fs-base 16` · `--fs-md 18` · `--fs-lg 22` ·
`--fs-xl 28` · `--fs-2xl 36` · `--fs-3xl 48` · `--fs-display clamp(48→96)`.
Gövde metni en az 16 px, yardımcı metin en az 13 px. Satır uzunluğu en fazla ~68 karakter.

## 4. Boşluk ve ızgara

4'lük taban: `--sp-1 4` … `--sp-2 8`, `--sp-3 12`, `--sp-4 16`, `--sp-5 24`, `--sp-6 32`, `--sp-7 48`, `--sp-8 64`, `--sp-9 96`.
Masaüstü: 12 sütun; editoryal sayfalarda **hâşiye sütunu** (sol dar sütunda bölüm numarası ve etiket).
Mobil: tek sütun, 20 px kenar, hâşiye başlığın üstüne iner.

## 5. Bileşen dili

- **Folio** (`.folio`): `01 — BAŞLIK` biçiminde bölüm etiketi; altın numara, ince cetvel.
- **Levha** (`.card`): kutu değil, üstte cetvel çizgisi olan kâğıt yüzey; köşe 3 px (mimari).
- **Çift cetvel** (`.rule-double`): alıntı ve önemli metinlerin çerçevesi — yazma eser cetveli.
- **Şemse** (`.semse`): sekiz kollu yıldız işareti; logo, madde başı, boş durum.
- **Düğme**: dikdörtgen, 3 px köşe; birincil = orman, ikincil = cetvelli, metin bağlantısı = altı çizgili.
- **Çip**: yalnızca filtre ve sekme için hap biçimi.
- Boş durum: şemse + tek cümle + tek eylem. Hata: tuğla renkli sol cetvel + ne yapılacağı.

## 6. Gezinme

- Masaüstü: koyu kömür **fihrist** (sol sütun) — numaralı bölümler, seçili bölümde altın cetvel.
- Mobil: alt çubukta 4 ana bölüm + **Fihrist** (tam ekran menü). Dokunma alanı ≥ 48 px.
- Sayfa başlığı her bölümde aynı düzen: folio → başlık → tek paragraf açıklama.

## 7. Etkileşim

- Geçişler 160–220 ms, `ease-out`; zıplama, parlama, kayan bloklar yok.
- Sayfa girişinde 200 ms solma (hareket azaltma tercihinde kapalı).
- Odak halkası her zaman görünür (altın, 3 px).
- Yükleniyor: ince cetvel üzerinde akan çizgi; iskelet kutu yığını yok.

## 8. Ses

- **Sen** diye konuşur, az konuşur. Bir yol arkadaşı gibi; rehber kitapçığı gibi değil.
- Başlık ve düğme işi anlatır; altına açıklama cümlesi eklenmez. Boş durumlar tek satırdır ("İlk selamı sen ver.").
- Slogan üretilmez. Söz gerekiyorsa gelenekten, kaynağıyla gelir (ayet, hadis, ehl-i tasavvufun sözü); uydurma vecize yazılmaz.
- Dersler bölümü **Okuma Meclisi**, onun bölümleri **kapı**dır.

## 9. Omurga: sekiz ilke

Sitenin bilgi mimarisi sekiz ilke üzerine kuruludur (`src/lib/principles.ts`): Vefa, İlim, İrfan, Edep, Muhabbet, Tezkiye, İstikamet, Hizmet.

- Her ilkenin bir sayfası vardır (`/vefa`, `/ilim` …): Roma rakamı, ad, tek cümlelik anlam, kaynaklı söz, o ilkenin odaları ve kişinin bu haftaki izleri (puan değil, iz).
- Her oda (sayfa) tek bir ilkeye aittir ve `MakamHeader` ile açılır: ilke · oda adı · kaynaklı söz. Sayfa kendini başka bir cümleyle anlatmaz.
- Menü sekiz ilkeye göre gruplanır; her gün kullanılan **Bugün** en üstte sabittir.
- Yeni bir sayfa eklenirken önce hangi ilkeye hizmet ettiği belirlenir ve `principles.ts`'e eklenir.

**Sözler.** Yalnızca: sure ve ayet numarasıyla ayetler; sahih kaynaktan (Buhârî, Müslim) bab adıyla hadisler; kime ait olduğu kesin tasavvuf sözleri (Yunus Emre, Mevlânâ'nın Mesnevî'si). Numarası bilinmeyen hadis numarası yazılmaz; atfı tartışmalı söz kullanılmaz; uydurma vecize yazılmaz.

**Dergâh akışı** (`/dergah`): tanıdık bir akış düzeni (kart, fotoğraf, kısa video, beğeni, yorum, kaydet), ama zaman sırasıyla.
Öne çıkarma algoritması, takipçi sayısı ve izlenme sayacı yoktur. Kısa videolar sessiz başlar. Fotoğraf ve videolar yalnızca aynı tarafa (hanım/bey) açılır.

**Ariflerin satrancı** (`/satranc`): temadan bağımsız tek sahne. Yetişkinlere kandilli oda, çocuklara mahalle ve bahçe; ortada tezhipli açık kitap.
Sahne bütün pencereyi kaplar: başlık, menü ve zil sahnenin içindedir ve onunla kayar; sitenin alt bilgisi ile telefondaki alt çubuk bu sayfada görünmez, yan menü ahşap rengine geçer.
Renkler ve ölçüler yalnızca `src/features/satranc/satranc.css` içindedir; bu görünüm sitenin başka yerine taşınmaz. Sahne çizimlerinde insan sureti yoktur.

## 10. Değişmez kurallar

Puan, rozet, sıralama yok. Özel defterler yalnızca sahibine açık. Mevcut işlevler, adresler ve
yetkiler korunur; tasarım değişikliği iş mantığına dokunmaz.
