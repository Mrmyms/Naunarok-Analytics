import type { Metadata, Viewport } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import { ServiceWorkerRegister } from '@/components/shell/ServiceWorkerRegister';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-sans',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'THE BEYONDER • FTC Telemetry & Scouting Engine',
  description:
    'Centro de mando, rankings FTSee Pro, picklist colaborativo y simulador de alianzas 2v2 para FTC BIOBUZZ (Nautilus 4010 × Ragnarok).',
  manifest: '/manifest.json',
};

export const viewport: Viewport = {
  themeColor: '#090A0F',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es" className={`dark ${inter.variable} ${jetbrainsMono.variable}`}>
      <body className="min-h-screen bg-[#090A0F] font-sans text-slate-50 antialiased selection:bg-purple-500/30 selection:text-white">
        {children}
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
