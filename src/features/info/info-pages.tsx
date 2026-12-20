import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { MakamHeader } from '@/components/makam';

export function PrivacyPage() {
  return <section className="readable-page">
    <MakamHeader room="/privacy" />
    <div className="adab-list">
      <section><h2>Defterlerin yalnız senin.</h2><p>Hâl, ibadet, rüya ve muhasebe kayıtlarını başka hiçbir üye göremez.</p></section>
      <section><h2>Hocana neyi açacağına sen karar verirsin.</h2><p>Tek bir kaydı ya da bir defterin tamamını açabilir, istediğin an kapatabilirsin. Kapatmak, o ana kadar görüleni geri almaz.</p></section>
      <section><h2>Yöneticiler defterini ve mesajlarını göremez.</h2><p>Yine de altyapıyı işletenler teknik olarak verilere erişebilir; uçtan uca şifreleme yoktur. Bunu bilerek yaz.</p></section>
      <section><h2>Söz senin.</h2><p>Verilerini Profilim’den indirebilir, hesabını silebilirsin.</p></section>
    </div>
    <p className="muted" style={{ fontSize: 13 }}>Bu sayfa hukuki bir aydınlatma metni değildir.</p>
    <Link href="/profile" className="button secondary">Profilim <ArrowRight size={15} /></Link>
  </section>;
}

export function RulesPage() {
  return <section className="readable-page">
    <MakamHeader room="/rules" />
    <div className="adab-list">
      <section><h2>Kıyaslamayız.</h2><p>Kimsenin hâlini, ibadetini ve yolunu bir başkasınınkiyle tartmayız. Hüküm vermek bize düşmez.</p></section>
      <section><h2>Açılanı saklarız.</h2><p>Bir kardeşin sana açtığını başkasına açmayız; sesini, mesajını, kaydını izinsiz yaymayız.</p></section>
      <section><h2>Dilimizi koruruz.</h2><p>Hakaret, baskı, tehdit ve nefret söylemine burada yer yoktur.</p></section>
      <section><h2>Kaynağını söyleriz.</h2><p>Bir söz nakledersen sahibini ve kaynağını yaz. Ayet ve hadiste zayıfı sahih, uydurmayı sağlam gibi sunma.</p></section>
      <section><h2>İradeye saygı duyarız.</h2><p>Hocalık kimsenin iradesini elinden almaz; hekimin ve hukukçunun yerini tutmaz.</p></section>
      <section><h2>Rahatsız olursan söyle.</h2><p>Bir paylaşımı şikâyet edebilir, bir kişiyi engelleyebilirsin; yöneticiler bakar.</p></section>
    </div>
  </section>;
}
