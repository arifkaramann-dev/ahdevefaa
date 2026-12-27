'use client';

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, Volume2, VolumeX } from 'lucide-react';
import { isArrow, type Link } from '@/lib/satranc';
import { gorunsun } from './board';

/** Oyunun arkasındaki yer: yetişkinlere kandilli oda, çocuklara mahalle ve bahçe. Taş ilerledikçe kayar. */
export function Sahne({ cocuk, yol }: { cocuk: boolean; yol: number }) {
  return <div className={`satranc-sahne${cocuk ? ' is-child' : ''}`} style={{ '--yol': yol } as CSSProperties} aria-hidden="true"><div><i /></div></div>;
}

/** Açık kitap: solda tahta, sağda çark ve sözler. sakin: telefonda yalnız sağ sayfa görünür. */
export function Kitap({ sol, sakin, children }: { sol: ReactNode; sakin?: boolean; children: ReactNode }) {
  return <div className={`satranc-kitap${sakin ? ' is-sakin' : ''}`}>
    <div className="satranc-sayfa is-sol">{sol}</div>
    <div className="satranc-sayfa is-sag">{children}</div>
  </div>;
}

/** Kart değişince düğmesi de ekranda olsun. */
export function useGorunur(hal: string) {
  const ref = useRef<HTMLDivElement>(null);
  const once = useRef(hal);
  useEffect(() => {
    if (once.current === hal) return;
    once.current = hal;
    gorunsun(ref.current);
  }, [hal]);
  return ref;
}

export function Neden({ link, children }: { link: Link; children?: ReactNode }) {
  return <p className={`satranc-why ${isArrow(link) ? 'is-up' : 'is-down'}`}>{isArrow(link) ? <ArrowUp size={16} /> : <ArrowDown size={16} />}<span>{link.neden}{children}</span></p>;
}

/** Kartı sesli okur. Cihazda Türkçe ses yoksa hiç görünmez. */
export function Dinle({ metin }: { metin: string }) {
  const [ses, setSes] = useState<SpeechSynthesisVoice | null>(null);
  const [okuyor, setOkuyor] = useState(false);
  useEffect(() => {
    const synth = window.speechSynthesis;
    if (!synth) return;
    const bul = () => { const tr = synth.getVoices().filter((v) => /^tr\b|^tr[-_]/i.test(v.lang)); setSes(tr.find((v) => v.localService) ?? tr[0] ?? null); };
    const timer = window.setTimeout(bul, 0);
    synth.addEventListener?.('voiceschanged', bul);
    return () => { window.clearTimeout(timer); synth.removeEventListener?.('voiceschanged', bul); synth.cancel(); };
  }, []);
  if (!ses) return null;
  function oku() {
    const synth = window.speechSynthesis;
    synth.cancel();
    if (okuyor) { setOkuyor(false); return; }
    const soz = new SpeechSynthesisUtterance(metin);
    soz.voice = ses; soz.lang = 'tr-TR'; soz.rate = 0.92;
    soz.onend = () => setOkuyor(false); soz.onerror = () => setOkuyor(false);
    setOkuyor(true); synth.speak(soz);
  }
  return <button type="button" className="satranc-dinle" onClick={oku} aria-pressed={okuyor}>{okuyor ? <VolumeX size={16} /> : <Volume2 size={16} />}{okuyor ? 'Sustur' : 'Dinle'}</button>;
}
