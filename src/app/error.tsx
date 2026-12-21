'use client';

import Link from 'next/link';
import { useEffect } from 'react';

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return <div className="readable-page system-page">
    <small className="eyebrow">Bir aksilik</small>
    <h1>Bir şey yolunda gitmedi.</h1>
    <p className="muted">Yeniden dene; sürerse köşedeki “Bize yaz”dan haber ver.</p>
    <div className="row" style={{ gap: 10 }}><button type="button" className="button" onClick={reset}>Yeniden dene</button><Link href="/" className="button secondary">Ana sayfa</Link></div>
  </div>;
}
