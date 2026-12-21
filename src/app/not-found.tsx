import Link from 'next/link';

export default function NotFound() {
  return <div className="readable-page system-page">
    <small className="eyebrow">Bulunamadı</small>
    <h1>Bu kapı başka yere açılıyor.</h1>
    <p className="muted">Aradığın sayfa taşınmış ya da hiç olmamış olabilir.</p>
    <div className="row" style={{ gap: 10 }}><Link href="/" className="button">Ana sayfa</Link><Link href="/journey" className="button secondary">Bugün</Link></div>
  </div>;
}
