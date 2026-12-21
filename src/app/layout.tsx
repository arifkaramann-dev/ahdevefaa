import type { Metadata, Viewport } from 'next';
import { Fraunces, Instrument_Sans } from 'next/font/google';
import { Providers } from '@/components/providers';
import { AppShell } from '@/components/layout/app-shell';
import { PwaRegistration } from '@/components/pwa-registration';
import { THEME_BOOT_SCRIPT } from '@/components/theme-picker';
import './globals.css';

// Self-hosted by next/font: no request to Google from the visitor's browser.
const serif = Fraunces({ subsets: ['latin', 'latin-ext'], style: ['normal', 'italic'], axes: ['opsz', 'SOFT'], variable: '--font-serif', display: 'swap' });
const sans = Instrument_Sans({ subsets: ['latin', 'latin-ext'], variable: '--font-sans', display: 'swap' });

export const metadata: Metadata = {
  title: { default: 'Ahde Vefa — Dijital Dergâh', template: '%s | Ahde Vefa' },
  description: 'Yanlışlıktan değil, yalnızlıktan. Birlikte öğrenmek için buluşulan bir dijital dergâh.',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/mark.svg', apple: '/apple-touch-icon.png' },
  appleWebApp: { capable: true, title: 'Ahde Vefa', statusBarStyle: 'default' },
  robots: { index: false, follow: false },
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://ahdevefaa.onrender.com'),
  openGraph: {
    type: 'website', locale: 'tr_TR', siteName: 'Ahde Vefa',
    title: 'Ahde Vefa — Dijital Dergâh',
    description: 'Başımıza ne geldiyse yanlışlıkla değil, yalnızlıkla geldi.',
    images: [{ url: '/images/og.jpg', width: 1200, height: 630, alt: 'Ahde Vefa dergâh kapısı' }],
  },
  twitter: { card: 'summary_large_image', images: ['/images/og.jpg'] },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#1c1a17' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="tr" data-theme="dergah" className={`${serif.variable} ${sans.variable}`} suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} /></head><body><Providers><PwaRegistration /><AppShell>{children}</AppShell></Providers></body></html>;
}
