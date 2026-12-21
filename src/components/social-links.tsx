import { Instagram, Youtube } from 'lucide-react';

export const SOCIAL_LINKS = [
  { href: 'https://www.youtube.com/channel/UCoLbgw3XNdOT3Y-DtWx7khg', label: 'YouTube kanalımız', icon: Youtube },
  { href: 'https://www.instagram.com/dergahahdevefa/', label: 'Instagram sayfamız', icon: Instagram },
] as const;

export function SocialLinks({ size = 18 }: { size?: number }) {
  return <span className="social-links">
    {SOCIAL_LINKS.map(({ href, label, icon: Icon }) => <a key={href} href={href} target="_blank" rel="noopener noreferrer" aria-label={label} title={label}><Icon size={size} strokeWidth={1.7} /></a>)}
  </span>;
}
