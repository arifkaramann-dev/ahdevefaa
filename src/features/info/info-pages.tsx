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
      <section><h2>Selamla gireriz.</h2><p>Bir sohbete de, bir yazışmaya da selamla başlarız; selam, muhabbetin kapısıdır.</p></section>
      <section><h2>Hüsn-ü zan besleriz.</h2><p>Kardeşimizin sözünü en güzel manasına yorarız. Kimsenin hâlini, ibadetini bir başkasınınkiyle tartmayız.</p></section>
      <section><h2>Sırrı emanet biliriz.</h2><p>Bir kardeşimizin bize açtığı gönül bize emanettir; izni olmadan kimseye açmayız.</p></section>
      <section><h2>Sözü yumuşak söyleriz.</h2><p>Söz bir hediyedir. Söylenecekse tatlı dille söyleriz; incitecekse susmayı yeğleriz.</p></section>
      <section><h2>Kaynağı anarız.</h2><p>Bir söz naklettiğimizde sahibini ve kaynağını da anarız; emin olmadığımızı kesinmiş gibi aktarmayız.</p></section>
      <section><h2>Gönül kırılırsa haber veririz.</h2><p>Bir söz seni incittiyse paylaşımın yanındaki menüden bildirebilirsin; meseleye şefkatle bakılır.</p></section>
    </div>
  </section>;
}
