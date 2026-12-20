/** Ahde Vefa's recurring mark: an eight-pointed star (şemse) drawn as a single line. */
export function Semse({ size = 18, className = '' }: { size?: number; className?: string }) {
  return <svg className={`semse ${className}`} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinejoin="round">
    <path d="M12 2.5l2.6 6.9 6.9 2.6-6.9 2.6L12 21.5l-2.6-6.9L2.5 12l6.9-2.6z" />
    <path d="M5.3 5.3h13.4v13.4H5.3z" transform="rotate(45 12 12)" opacity=".55" />
  </svg>;
}

/** Architectural plate for the entrance: an arched window, a şemse and ruled courses. */
export function EntrancePlate() {
  return <svg className="entrance-plate" viewBox="0 0 360 460" role="img" aria-label="Kemerli bir pencere ve ortasında sekiz köşeli yıldız: Ahde Vefa'nın işareti.">
    <defs>
      <clipPath id="plate-arch"><path d="M40 440V190C40 95 105 32 180 20c75 12 140 75 140 170v250z" /></clipPath>
    </defs>
    <rect x="0" y="0" width="360" height="460" fill="var(--surface-2)" />
    <g clipPath="url(#plate-arch)">
      <rect x="40" y="20" width="280" height="420" fill="var(--plate-bg)" />
      {Array.from({ length: 14 }, (_, i) => <line key={i} x1="40" x2="320" y1={210 + i * 17} y2={210 + i * 17} stroke="#f8f4ea" strokeOpacity=".07" />)}
      <circle cx="180" cy="190" r="118" fill="none" stroke="#c9a96e" strokeOpacity=".35" />
      <g transform="translate(180 190)" fill="none" stroke="#c9a96e" strokeWidth="1.2">
        <path d="M0-92l24 58 58 24-58 24L0 92l-24-58-58-24 58-24z" />
        <rect x="-60" y="-60" width="120" height="120" transform="rotate(45)" strokeOpacity=".7" />
        <rect x="-60" y="-60" width="120" height="120" strokeOpacity=".45" />
        <circle r="22" strokeOpacity=".8" />
      </g>
    </g>
    <path d="M40 440V190C40 95 105 32 180 20c75 12 140 75 140 170v250" fill="none" stroke="var(--accent)" strokeWidth="1.2" />
    <path d="M24 440V186C24 84 96 14 180 2c84 12 156 82 156 184v254" fill="none" stroke="var(--accent-line)" />
    <line x1="0" x2="360" y1="440.5" y2="440.5" stroke="var(--ink)" strokeOpacity=".5" />
    <line x1="0" x2="360" y1="446.5" y2="446.5" stroke="var(--ink)" strokeOpacity=".2" />
  </svg>;
}

/** Program logo: two pointed arches side by side inside a şemse — companions entering the same dergâh. */
export function Logo({ size = 34, className = '' }: { size?: number; className?: string }) {
  return <svg className={`logo ${className}`} width={size} height={size} viewBox="24 24 80 80" aria-hidden="true" fill="none" strokeLinejoin="round">
    <g stroke="var(--logo-star, #c9a96e)" strokeWidth="3"><rect x="31" y="31" width="66" height="66" /><rect x="31" y="31" width="66" height="66" transform="rotate(45 64 64)" /></g>
    <g stroke="var(--logo-arch, currentColor)" strokeWidth="3.2" strokeLinecap="round"><path d="M43 85V67c0-8 6-14 9-19 3 5 9 11 9 19v18M67 85V67c0-8 6-14 9-19 3 5 9 11 9 19v18" /><path d="M38 85h52" /></g>
  </svg>;
}
