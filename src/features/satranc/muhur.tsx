import type { CSSProperties, ReactNode } from 'react';

export type Player = { name: string; at: number; muhur?: number };

/** Altı mühür. Desenler 24×24 birimde, altın çizgiyle. */
export const MUHURLER: { ad: string; renk: string; desen: ReactNode }[] = [
  { ad: 'Lale', renk: '#175640', desen: <path d="M12 21v-7M12 14c-4 0-5.6-3.6-4.6-9 1.9.7 3 1.9 3.5 3.4L12 4l1.1 4.4c.5-1.5 1.6-2.7 3.5-3.4 1 5.4-.6 9-4.6 9zM12 20c-2.6-.2-4.2-1.4-5-3.6M12 20c2.6-.2 4.2-1.4 5-3.6" /> },
  { ad: 'Gül', renk: '#922f23', desen: <><path d="M12 7.6a3.1 3.1 0 1 1 3.8 3.9 3.1 3.1 0 1 1-1.5 5 3.1 3.1 0 1 1-4.6 0 3.1 3.1 0 1 1-1.5-5A3.1 3.1 0 1 1 12 7.6z" /><circle cx="12" cy="12.6" r="1.9" /></> },
  { ad: 'Hilal', renk: '#234f80', desen: <><path d="M14.6 4.6a8 8 0 1 0 4.8 11.5A6.6 6.6 0 0 1 14.6 4.6z" /><path d="M18 7.2l.7 1.6 1.7.2-1.3 1.1.4 1.7-1.5-.9-1.5.9.4-1.7L15.600 9l1.700-.2z" /></> },
  { ad: 'Kandil', renk: '#6b397b', desen: <path d="M12 2.500v2.500M9.500 5h5l1.200 2.500H8.300zM8.300 7.500c-1.900 2-2.300 4.900-.6 7.500h8.600c1.700-2.600 1.300-5.500-.6-7.500M9 15l1.200 3h3.600L15 15M12 18v3M12 9.500c1.200 1.300 1.200 2.500 0 3.500-1.200-1-1.200-2.200 0-3.500z" /> },
  { ad: 'Servi', renk: '#794422', desen: <path d="M12 2.500c3.600 4.800 5.200 8.400 5.200 11.200 0 2.600-2.100 4.300-5.200 4.300s-5.200-1.700-5.200-4.300c0-2.800 1.600-6.400 5.200-11.200zM12 8v13.500M12 12.500l2.400-1.700M12 15.500l2.900-1.900M12 13.500l-2.600-1.800" /> },
  { ad: 'Yıldız', renk: '#287a79', desen: <><path d="M12 2.800l2.300 3.700 4.200-1-1 4.200 3.700 2.300-3.700 2.300 1 4.200-4.200-1L12 21.200l-2.300-3.700-4.200 1 1-4.200L2.800 12l3.700-2.300-1-4.200 4.200 1z" /><circle cx="12" cy="12" r="2.600" /></> },
];

/** Oyuncu sayısı sınırsız: altı mühür bitince her sıraya ayrı, koyu bir renk ve adının baş harfi. */
export const renkOf = (i: number, muhur = i) => MUHURLER[muhur]?.renk ?? `hsl(${Math.round(155 + i * 137.5) % 360} 45% 27%)`;

/** Yolun sonu: varanların mühürleri tek çerçevede buluşur. Kalabalıkta çerçeveye sığmaz, gösterilmez. */
export function Bulusma({ players }: { players: Player[] }) {
  const n = players.length;
  if (n > 16) return null;
  return <div className="satranc-bulusma" style={{ '--en': n === 1 ? '44%' : n <= 4 ? '27%' : n <= 9 ? '18%' : '13%' } as CSSProperties} aria-hidden="true"><div>{players.map((p, i) => <Muhur key={i} player={p} i={i} />)}</div></div>;
}

export function Muhur({ player, i, className = 'satranc-muhur' }: { player: Player; i: number; className?: string }) {
  const muhur = MUHURLER[player.muhur ?? i];
  return <i className={className} style={{ background: renkOf(i, player.muhur) }} aria-hidden="true">
    {muhur ? <svg viewBox="0 0 24 24">{muhur.desen}</svg> : player.name.charAt(0).toLocaleUpperCase('tr')}
  </i>;
}
