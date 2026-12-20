'use client';

import Link from 'next/link';
import { ArrowDown, ArrowRight, Check, LockKeyhole } from 'lucide-react';
import { useWorkspace } from '@/components/providers';
import { EntrancePlate, Semse } from '@/components/brand/semse';
import { PRAYERS } from '@/lib/types';

const PRINCIPLES = [
  ['Vefa', 'Verilen söze ve kurulan gönül bağına sadakat.'],
  ['İlim', 'Doğru kaynaktan, birlikte ve acele etmeden öğrenmek.'],
  ['İrfan', 'Bilgiyi hâle, hâli davranışa dönüştürmek.'],
  ['Edep', 'Söze, kişiye ve yola gösterilen özen.'],
  ['Muhabbet', 'Karşılık beklemeyen, samimi yakınlık.'],
  ['Tezkiye', 'Nefsi tanımak ve arındırmak için emek.'],
  ['İstikamet', 'Az da olsa devamlı, dosdoğru yürümek.'],
  ['Hizmet', 'Birinin yükünü sessizce hafifletmek.'],
] as const;

const NOTEBOOKS = [
  { href: '/wirds', title: 'Vird defteri', text: 'Az da olsa devamlı. Kendi ritminde ilerle.' },
  { href: '/dreams', title: 'Rüya defteri', text: 'Geceden kalan izleri yalnızca kendine sakla.' },
  { href: '/reflections', title: 'Muhasebe', text: 'Günün ardından kendine nazikçe bak.' },
  { href: '/books', title: 'Kitaplık', text: 'Okuduklarını ve altını çizdiklerini topla.' },
] as const;

const roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];

export function HomePage() {
  const { session, data } = useWorkspace();
  const date = new Date();
  const day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const personalReady = !!session.user && session.schemaReady && session.role !== 'member';
  const latestMood = data.moods.find(m => new Date(m.recorded_at).toLocaleDateString('sv-SE') === day);
  const prayed = (p: string) => data.prayers.some(e => e.date === day && e.prayer === p && e.completed);
  const completed = PRAYERS.filter(prayed).length;
  const gregorian = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' }).format(date);
  let hijri = '';
  try { hijri = new Intl.DateTimeFormat('tr-TR-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', year: 'numeric' }).format(date); } catch { /* older engines */ }
  const firstName = session.profile?.full_name?.split(' ')[0];
  const primary = personalReady
    ? { href: '/journey', label: 'Çalışma odama geç' }
    : session.user ? { href: '/profile', label: 'Profilimi tamamla' } : { href: '/register', label: 'Bu yola birlikte çıkalım' };

  return <div className="home">
    <section className="entrance" aria-labelledby="entrance-title">
      <aside className="entrance-margin" aria-label="Bugün">
        <span className="folio-number">01</span>
        <span className="margin-label">Hoş geldin</span>
        <p className="margin-date">{gregorian}{hijri && <><br /><span>{hijri}</span></>}</p>
      </aside>
      <div className="entrance-text">
        <p className="entrance-kicker">{firstName ? `Hoş geldin, ${firstName}.` : 'Ahde Vefa · Gönülden gönüle bir dergâh'}</p>
        <h1 id="entrance-title"><span className="line-quiet">Başımıza ne geldiyse</span><span className="line-strong">yanlışlıkla değil,</span><em>yalnızlıkla geldi.</em></h1>
        <div className="entrance-body">
          <p>Ahde Vefa; ilim, edep ve muhabbetle yürümek isteyenlerin buluştuğu bir dergâhtır. Burada kimse kimseye yukarıdan ders vermez; <strong>birlikte öğreniriz.</strong> Kimse puanlanmaz, kimse yarışmaz. Herkes kendi hâliyle, bir yol arkadaşının yanında ilerler.</p>
          <div className="entrance-actions">
            <Link href={primary.href} className="button">{primary.label}<ArrowRight size={17} /></Link>
            {session.user ? <a href="#bugun" className="text-link">Önce biraz soluklan <ArrowDown size={15} /></a> : <Link href="/login" className="text-link">Hesabım var, giriş yap</Link>}
          </div>
        </div>
      </div>
      <figure className="entrance-figure"><EntrancePlate /><figcaption>Levha I — Kemer, pencere ve şemse.</figcaption></figure>
    </section>

    {!session.user && <section className="first-steps" aria-labelledby="first-steps-title">
      <header className="folio"><h2 id="first-steps-title">İlk kez mi geldin?</h2><span className="folio-rule" /></header>
      <ol className="first-steps-list">
        <li><span className="step-number">1</span><div><h3>Aramıza katıl</h3><p>Bir e-posta ve şifreyle hesabını aç. Adını istediğin gibi yazabilirsin.</p></div></li>
        <li><span className="step-number">2</span><div><h3>Kendi defterini tut</h3><p>Hâlini, virdini, rüyalarını ve muhasebeni yaz. Bu kayıtları senden başka kimse göremez.</p></div></li>
        <li><span className="step-number">3</span><div><h3>Yol arkadaşlarınla buluş</h3><p>Kardeşlik'te arkadaş edin, sohbetlere kulak ver, dilersen bir hocaya bağlan.</p></div></li>
      </ol>
      <div className="first-steps-actions"><Link href="/register" className="button">Hesap aç <ArrowRight size={17} /></Link><Link href="/dergah" className="text-link">Önce hesapsız göz at</Link></div>
    </section>}
    <section className="principles" aria-labelledby="principles-title">
      <header className="folio"><span className="folio-number">02</span><h2 id="principles-title">Sekiz ilke</h2><span className="folio-rule" /></header>
      <ol className="principles-list">{PRINCIPLES.map(([name, text], i) => <li key={name}><span className="principle-number">{roman[i]}</span><strong>{name}</strong><p>{text}</p></li>)}</ol>
    </section>

    <section className="today" id="bugun" aria-labelledby="today-title">
      <header className="folio"><span className="folio-number">03</span><h2 id="today-title">Bugün, bir nefes</h2><span className="folio-rule" /></header>
      <div className="today-grid">
        <figure className="reflection">
          <span className="reflection-label">Günün tefekkürü</span>
          <blockquote>Birinin yanında olmak, bazen hiçbir şey söylemeden <em>orada kalabilmektir.</em></blockquote>
          <figcaption>Ahde Vefa'nın yaklaşımından</figcaption>
        </figure>
        <div className="today-ledger">
          <div className="ledger-row">
            <h3>Gönlün nasıl?</h3>
            <p>{personalReady ? latestMood ? `Bugünkü hâlin: ${latestMood.mood}. Dilersen bir not daha bırak.` : 'Hâlini dinle; aklından geçenleri kendine not et.' : 'Hâlini dinlemek, yolun ilk adımı olabilir.'}</p>
            <Link href={personalReady ? '/journey' : '/login'} className="text-link strong">{personalReady ? 'Hâlimi kaydet' : 'Giriş yap ve kaydet'}<ArrowRight size={15} /></Link>
            <small className="privacy-inline"><LockKeyhole size={12} />Yalnızca sana açık.</small>
          </div>
          <div className="ledger-row">
            <div className="ledger-heading"><h3>Beş vakit</h3>{personalReady && <span className="ledger-count">{completed} / 5</span>}</div>
            <ol className="prayer-line">{PRAYERS.map(p => <li key={p}><Link href="/journey" aria-label={`${p} namazı${prayed(p) ? ', kılındı' : ''}`} className={prayed(p) ? 'done' : ''}><span>{prayed(p) ? <Check size={13} /> : null}</span>{p}</Link></li>)}</ol>
            {!personalReady && <small className="muted">Kişisel takip, giriş yapınca ve derviş kaydıyla açılır.</small>}
          </div>
        </div>
      </div>
    </section>

    <section className="notebooks" aria-labelledby="notebooks-title">
      <header className="folio"><span className="folio-number">04</span><h2 id="notebooks-title">Kendine ait defterler</h2><span className="folio-rule" /><Link href="/journey" className="text-link">Çalışma odası <ArrowRight size={15} /></Link></header>
      <p className="section-lede">Bu defterler yalnızca sana açıktır. Hocanla neyi paylaşacağına sen karar verirsin; yöneticiler bile göremez.</p>
      <ul className="notebook-index">{NOTEBOOKS.map((item, i) => <li key={item.href}><Link href={item.href}><span className="notebook-number">{String(i + 1).padStart(2, '0')}</span><span className="notebook-title">{item.title}</span><span className="notebook-text">{item.text}</span><ArrowRight size={17} className="notebook-arrow" /></Link></li>)}</ul>
    </section>

    <section className="gathering" aria-labelledby="gathering-title">
      <header className="folio"><span className="folio-number">05</span><h2 id="gathering-title">Yan yana</h2><span className="folio-rule" /></header>
      <div className="gathering-grid">
        <p className="gathering-lead">Dergâh bir akış değil, bir meclistir. Söz azdır ama kıymetlidir; bir duaya, bir soruya, bir mektuba yer vardır.</p>
        <nav className="gathering-links" aria-label="Topluluk alanları">
          <Link href="/dergah"><strong>Dergâh</strong><span>Herkese açık paylaşımlar</span></Link>
          <Link href="/conversations"><strong>Sohbetler</strong><span>Hocaların yayınladığı dersler</span></Link>
          <Link href="/mektep"><strong>Mektep</strong><span>Birlikte okuduğumuz temel dersler</span></Link>
          <Link href="/events"><strong>Buluşmalar</strong><span>Yüz yüze ve çevrim içi meclisler</span></Link>
          <Link href="/letters"><strong>Mektuplar</strong><span>Geleceğe ya da bir dosta</span></Link>
          <Link href="/community"><strong>Kardeşlik</strong><span>Arkadaşlar, halkalar ve mesajlar</span></Link>
        </nav>
      </div>
    </section>

    <footer className="colophon"><Semse size={22} /><p>Yanlışlıktan değil, yalnızlıktan.</p><Link href="/community" className="text-link">Bir yol arkadaşı bul <ArrowRight size={15} /></Link></footer>
  </div>;
}
