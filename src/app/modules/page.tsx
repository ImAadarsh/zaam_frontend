'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { useSession } from '@/hooks/use-session';
import { allowedPagesFromSession, firstAllowedPath, hasModuleAccess } from '@/lib/page-access';
import { ModuleCard } from '@/components/module-card';
import { Header } from '@/components/header';
import { displayName } from '@/components/shell-parts';
import { modules } from '@/data/modules';
import { Search } from 'lucide-react';
import { motion } from 'framer-motion';

export default function ModulesPage() {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');
  const { session } = useSession();
  const allowedPages = allowedPagesFromSession(session);

  useEffect(() => {
    const s = getSession();
    if (!s?.accessToken) router.replace('/login');
  }, [router]);

  const filteredModules = modules.filter(m => {
    const landing = firstAllowedPath(allowedPages, m.slug);
    // Only show a card when the user can open at least one page in the module.
    if (!landing || !hasModuleAccess(m.slug, allowedPages)) return false;
    const q = searchQuery.toLowerCase();
    return m.name.toLowerCase().includes(q) || m.description.toLowerCase().includes(q);
  });

  return (
    <div className="min-h-screen app-surface">
      <div className="app-main">
        <Header title="All modules" />
        <main className="mx-auto max-w-7xl px-4 py-8 md:px-8">
          <div className="mb-8 flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="text-sm text-muted-foreground">Hi {session ? displayName(session.user) : 'there'},</p>
              <h1 className="mt-1 text-3xl font-semibold tracking-tight">Where would you like to work?</h1>
              <p className="mt-2 text-[15px] text-muted-foreground">
                Every module is also one click away in the sidebar, or press <kbd className="kbd">⌘K</kbd> to jump anywhere.
              </p>
            </div>
            <div className="relative w-full md:w-80">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                placeholder="Filter modules…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="input h-10 pl-9"
              />
            </div>
          </div>

          {filteredModules.length > 0 ? (
            <motion.div
              className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
              initial="hidden"
              animate="show"
              variants={{ hidden: {}, show: { transition: { staggerChildren: 0.03 } } }}
            >
              {filteredModules.map((m) => (
                <motion.div
                  key={m.slug}
                  variants={{ hidden: { opacity: 0, y: 8 }, show: { opacity: 1, y: 0 } }}
                >
                  <ModuleCard
                    href={firstAllowedPath(allowedPages, m.slug)!}
                    title={m.name}
                    description={m.description}
                    Icon={m.icon}
                  />
                </motion.div>
              ))}
            </motion.div>
          ) : (
            <div className="rounded-2xl border border-dashed border-border py-16 text-center">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-muted">
                <Search size={20} className="text-muted-foreground" />
              </div>
              <h3 className="text-base font-semibold">No modules found</h3>
              <p className="mt-1 text-sm text-muted-foreground">Try a different search term</p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
