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
  description: 'Yanlışlıktan değil, yalnızlıktan. Manevî yolculuğunuzu mahremiyetle sürdürdüğünüz, gönülden gönüle bir dijital dergâh.',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/mark.svg', apple: '/apple-touch-icon.png' },
  appleWebApp: { capable: true, title: 'Ahde Vefa', statusBarStyle: 'default' },
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#1c1a17' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="tr" data-theme="dergah" className={`${serif.variable} ${sans.variable}`} suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} /></head><body><Providers><PwaRegistration /><AppShell>{children}</AppShell></Providers></body></html>;
}
