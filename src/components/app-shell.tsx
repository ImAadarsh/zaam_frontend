'use client';

import { Suspense, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { AppSidebar } from '@/components/sidebar';
import { CommandMenu } from '@/components/command-menu';
import { BackToTop, GlobalShortcuts, NetworkStatus, PinsHydrator, RouteProgress, ShortcutsDialog } from '@/components/shell-utilities';

/** Routes rendered without the application chrome (public / auth screens). */
const BARE_ROUTES = ['/login', '/auth', '/careers'];

function isBare(pathname: string | null) {
  if (!pathname || pathname === '/') return true;
  return BARE_ROUTES.some((r) => pathname === r || pathname.startsWith(`${r}/`));
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const bare = isBare(pathname);
  return (
    <>
      <Suspense fallback={null}>
        <RouteProgress />
      </Suspense>
      <PinsHydrator />
      {bare ? (
        children
      ) : (
        <>
          <AppSidebar />
          {children}
          <CommandMenu />
          <ShortcutsDialog />
          <GlobalShortcuts />
          <NetworkStatus />
          <BackToTop />
        </>
      )}
    </>
  );
}
