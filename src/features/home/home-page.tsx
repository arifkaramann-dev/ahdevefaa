'use client';

import Link from 'next/link';
import { ArrowDown, ArrowRight, Check, LockKeyhole } from 'lucide-react';
import { useWorkspace } from '@/components/providers';
import { EntrancePlate, Semse } from '@/components/brand/semse';
import { PRAYERS } from '@/lib/types';

const PRINCIPLES = [
  ['Vefa', 'Söze ve gönül bağına sadakat.'],
  ['İlim', 'Acele etmeden, doğru kaynaktan.'],
  ['İrfan', 'Bilginin hâle dönüşmesi.'],
  ['Edep', 'Söze, kişiye, yola özen.'],
  ['Muhabbet', 'Karşılıksız yakınlık.'],
  ['Tezkiye', 'Nefsi tanımak, arındırmak.'],
  ['İstikamet', 'Az ama daim.'],
  ['Hizmet', 'Bir yükü sessizce hafifletmek.'],
] as const;

const NOTEBOOKS = [
  { href: '/wirds', title: 'Vird defteri', text: 'Az ama daim.' },
  { href: '/dreams', title: 'Rüya defteri', text: 'Geceden kalanlar.' },
  { href: '/reflections', title: 'Muhasebe', text: 'Günün hesabı, nazikçe.' },
  { href: '/books', title: 'Kitaplık', text: 'Altını çizdiklerin.' },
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
    : session.user ? { href: '/profile', label: 'Profilimi tamamla' } : { href: '/register', label: 'Halkaya katıl' };

  return <div className="home">
    <section className="entrance" aria-labelledby="entrance-title">
      <aside className="entrance-margin" aria-label="Bugün">
        <span className="folio-number">01</span>
        <span className="margin-label">Hoş geldin</span>
        <p className="margin-date">{gregorian}{hijri && <><br /><span>{hijri}</span></>}</p>
      </aside>
      <div className="entrance-text">
        <p className="entrance-kicker">{firstName ? `Hoş geldin, ${firstName}.` : 'Ahde Vefa'}</p>
        <h1 id="entrance-title"><span className="line-quiet">Başımıza ne geldiyse</span><span className="line-strong">yanlışlıkla değil,</span><em>yalnızlıkla geldi.</em></h1>
        <div className="entrance-body">
          <p>Burası bir halka. Kimse kürsüde oturmaz; <strong>aynı satırı birlikte okur, aynı yükü birlikte taşırız.</strong></p>
          <div className="entrance-actions">
            <Link href={primary.href} className="button">{primary.label}<ArrowRight size={17} /></Link>
            {session.user ? <a href="#bugun" className="text-link">Bugüne bak <ArrowDown size={15} /></a> : <Link href="/login" className="text-link">Hesabım var, giriş yap</Link>}
          </div>
        </div>
      </div>
      <figure className="entrance-figure"><EntrancePlate /></figure>
    </section>

    {!session.user && <section className="first-steps" aria-labelledby="first-steps-title">
      <header className="folio"><h2 id="first-steps-title">İlk kez mi geldin?</h2><span className="folio-rule" /></header>
      <ol className="first-steps-list">
        <li><span className="step-number">1</span><div><h3>Katıl</h3><p>Bir isim, bir e-posta.</p></div></li>
        <li><span className="step-number">2</span><div><h3>Defterini tut</h3><p>Hâlin, virdin, rüyan. Yalnız sen görürsün.</p></div></li>
        <li><span className="step-number">3</span><div><h3>Halkaya otur</h3><p>Yol arkadaşların burada.</p></div></li>
      </ol>
      <div className="first-steps-actions"><Link href="/register" className="button">Hesap aç <ArrowRight size={17} /></Link><Link href="/dergah" className="text-link">Önce bir göz at</Link></div>
    </section>}
    <section className="principles" aria-labelledby="principles-title">
      <header className="folio"><span className="folio-number">02</span><h2 id="principles-title">Sekiz ilke</h2><span className="folio-rule" /></header>
      <ol className="principles-list">{PRINCIPLES.map(([name, text], i) => <li key={name}><span className="principle-number">{roman[i]}</span><strong>{name}</strong><p>{text}</p></li>)}</ol>
    </section>

    <section className="today" id="bugun" aria-labelledby="today-title">
      <header className="folio"><span className="folio-number">03</span><h2 id="today-title">Bugün</h2><span className="folio-rule" /></header>
      <div className="today-grid">
        <figure className="reflection">
          <span className="reflection-label">Günün tefekkürü</span>
          <blockquote>Birinin yanında olmak, bazen hiçbir şey söylemeden <em>orada kalabilmektir.</em></blockquote>
        </figure>
        <div className="today-ledger">
          <div className="ledger-row">
            <h3>Gönlün nasıl?</h3>
            {latestMood && <p>Bugün: {latestMood.mood}</p>}
            <Link href={personalReady ? '/journey' : '/login'} className="text-link strong">{personalReady ? 'Hâlini yaz' : 'Giriş yap'}<ArrowRight size={15} /></Link>
            <small className="privacy-inline"><LockKeyhole size={12} />Yalnız sen</small>
          </div>
          <div className="ledger-row">
            <div className="ledger-heading"><h3>Beş vakit</h3>{personalReady && <span className="ledger-count">{completed} / 5</span>}</div>
            <ol className="prayer-line">{PRAYERS.map(p => <li key={p}><Link href="/journey" aria-label={`${p} namazı${prayed(p) ? ', kılındı' : ''}`} className={prayed(p) ? 'done' : ''}><span>{prayed(p) ? <Check size={13} /> : null}</span>{p}</Link></li>)}</ol>
          </div>
        </div>
      </div>
    </section>

    <section className="notebooks" aria-labelledby="notebooks-title">
      <header className="folio"><span className="folio-number">04</span><h2 id="notebooks-title">Defterlerin</h2><span className="folio-rule" /><Link href="/journey" className="text-link">Çalışma odası <ArrowRight size={15} /></Link></header>
      <ul className="notebook-index">{NOTEBOOKS.map((item, i) => <li key={item.href}><Link href={item.href}><span className="notebook-number">{String(i + 1).padStart(2, '0')}</span><span className="notebook-title">{item.title}</span><span className="notebook-text">{item.text}</span><ArrowRight size={17} className="notebook-arrow" /></Link></li>)}</ul>
    </section>

    <section className="gathering" aria-labelledby="gathering-title">
      <header className="folio"><span className="folio-number">05</span><h2 id="gathering-title">Yan yana</h2><span className="folio-rule" /></header>
      <div className="gathering-grid">
        <p className="gathering-lead">Dergâh bir akış değil, <em>bir meclistir.</em></p>
        <nav className="gathering-links" aria-label="Topluluk alanları">
          <Link href="/dergah"><strong>Dergâh</strong><span>Paylaşımlar</span></Link>
          <Link href="/conversations"><strong>Sohbetler</strong><span>Hocaların sözü</span></Link>
          <Link href="/meclis"><strong>Okuma Meclisi</strong><span>Birlikte okuduklarımız</span></Link>
          <Link href="/events"><strong>Buluşmalar</strong><span>Yüz yüze, çevrim içi</span></Link>
          <Link href="/letters"><strong>Mektuplar</strong><span>Bir dosta, yarına</span></Link>
          <Link href="/community"><strong>Kardeşlik</strong><span>Arkadaşlar, halkalar</span></Link>
        </nav>
      </div>
    </section>

    <footer className="colophon"><Semse size={22} /><p>Yanlışlıktan değil, yalnızlıktan.</p><Link href="/community" className="text-link">Bir yol arkadaşı bul <ArrowRight size={15} /></Link></footer>
  </div>;
}
