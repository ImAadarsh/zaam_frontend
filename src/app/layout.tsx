import '@/app/globals.css';
import type { ReactNode } from 'react';
import { Instrument_Sans, Bricolage_Grotesque } from 'next/font/google';
import { ThemeProvider } from 'next-themes';
import { ServiceWorkerRegistration } from '@/components/service-worker-registration';
import { PageAccessGuard } from '@/components/page-access-guard';
import { AppShell } from '@/components/app-shell';
import { ThemedToaster } from '@/components/shell-parts';
import { SIDEBAR_BOOT_SCRIPT } from '@/lib/ui';

const sans = Instrument_Sans({
  subsets: ['latin'],
  variable: '--font-sans',
  display: 'swap'
});

const display = Bricolage_Grotesque({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-display',
  display: 'swap'
});

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: SIDEBAR_BOOT_SCRIPT }} />
        <link rel="manifest" href="/manifest.json" />
        <meta name="theme-color" content="#3D5CF5" />
        <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=5" />
        <meta name="description" content="Zaam - Complete business management platform" />
        <link rel="apple-touch-icon" href="/brand/black.png" />
      </head>
      <body className={`${sans.variable} ${display.variable} font-sans antialiased`} suppressHydrationWarning>
        <ServiceWorkerRegistration />
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem>
          <AppShell>
            <PageAccessGuard>{children}</PageAccessGuard>
          </AppShell>
          <ThemedToaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
