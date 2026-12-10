'use client';

import { Suspense, useEffect, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { AppSidebar } from '@/components/sidebar';
import { CommandMenu } from '@/components/command-menu';
import { BackToTop, GlobalShortcuts, NetworkStatus, PinsHydrator, RouteProgress, ShortcutsDialog } from '@/components/shell-utilities';
import { getSession } from '@/lib/auth';

/** Routes rendered without the application chrome (public / auth screens). */
const BARE_ROUTES = ['/login', '/auth', '/careers', '/super-admin'];

function isBare(pathname: string | null) {
  if (!pathname || pathname === '/') return true;
  return BARE_ROUTES.some((r) => pathname === r || pathname.startsWith(`${r}/`));
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const bare = isBare(pathname);

  useEffect(() => {
    const s = getSession();
    const isSuperAdmin = Boolean(s?.user?.roles?.includes('SUPER_ADMIN'));
    if (isSuperAdmin && pathname && !pathname.startsWith('/super-admin')) {
      router.replace('/super-admin');
    } else if (s?.accessToken && !isSuperAdmin && pathname && pathname.startsWith('/super-admin') && !pathname.startsWith('/super-admin/login')) {
      router.replace('/dashboard');
    }
  }, [pathname, router]);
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
