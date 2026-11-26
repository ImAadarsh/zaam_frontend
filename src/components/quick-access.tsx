'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { History, Keyboard, Search, Star } from 'lucide-react';
import { useSession } from '@/hooks/use-session';
import { useUI } from '@/lib/ui';
import { usePins } from '@/lib/pins';
import { readRecent } from '@/lib/recent-pages';
import { pageMeta, type PageMeta } from '@/lib/nav-lookup';
import { allowedPagesFromSession, canAccessPath } from '@/lib/page-access';
import { displayName, useIsMac } from '@/components/shell-parts';

function greetingFor(hour: number) {
  if (hour < 5) return 'Working late';
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

/** Time-aware greeting line; rendered after mount so server and client agree. */
export function Greeting() {
  const { session } = useSession();
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => setNow(new Date()), []);
  if (!now) return <div className="h-5" />;
  const first = displayName(session?.user).split(' ')[0];
  return (
    <div className="flex flex-wrap items-center gap-x-2 text-[13px] text-muted-foreground">
      <span className="font-medium text-foreground/80">
        {greetingFor(now.getHours())}
        {first ? `, ${first}` : ''}
      </span>
      <span aria-hidden className="h-1 w-1 rounded-full bg-muted-foreground/40" />
      <span>{now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</span>
    </div>
  );
}

/** Pinned pages (or recently visited ones) as one-click shortcuts. */
export function QuickAccess() {
  const { session, hydrated } = useSession();
  const pins = usePins((s) => s.pins);
  const setCommandOpen = useUI((s) => s.setCommandOpen);
  const setShortcutsOpen = useUI((s) => s.setShortcutsOpen);
  const mac = useIsMac();
  const [recent, setRecent] = useState<string[] | null>(null);
  useEffect(() => setRecent(readRecent()), []);

  const { mode, items } = useMemo(() => {
    const allowed = hydrated ? allowedPagesFromSession(session) : null;
    const toMeta = (paths: string[]) =>
      paths
        .map((p) => pageMeta(p))
        .filter((m): m is PageMeta => !!m && m.path !== '/dashboard' && canAccessPath(m.path, allowed));
    const pinned = toMeta(pins);
    if (pinned.length) return { mode: 'pinned' as const, items: pinned.slice(0, 8) };
    return { mode: 'recent' as const, items: toMeta(recent ?? []).slice(0, 6) };
  }, [pins, recent, session, hydrated]);

  if (!hydrated || recent === null) return null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="mr-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        {mode === 'pinned' ? <Star size={13} className="fill-current text-primary" /> : <History size={13} />}
        {mode === 'pinned' ? 'Pinned' : items.length ? 'Jump back in' : 'Get started'}
      </span>
      {items.map((m) => {
        const Icon = m.icon;
        return (
          <Link
            key={m.path}
            href={m.path}
            title={m.module === 'General' ? m.label : `${m.label} · ${m.module}`}
            className="group inline-flex h-8 max-w-[220px] items-center gap-2 rounded-lg border border-border bg-card px-2.5 text-[13px] font-medium text-foreground/85 shadow-xs transition-all hover:-translate-y-px hover:border-primary/35 hover:text-foreground hover:shadow-card"
          >
            <Icon size={14} className="shrink-0 text-muted-foreground transition-colors group-hover:text-primary" />
            <span className="truncate">{m.label}</span>
          </Link>
        );
      })}
      <button
        type="button"
        onClick={() => setCommandOpen(true)}
        className="inline-flex h-8 items-center gap-2 rounded-lg border border-dashed border-border px-2.5 text-[13px] text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
      >
        <Search size={14} />
        Find anything
        <kbd className="kbd">{mac ? '⌘K' : 'Ctrl K'}</kbd>
      </button>
      {items.length === 0 && (
        <button
          type="button"
          onClick={() => setShortcutsOpen(true)}
          className="inline-flex h-8 items-center gap-2 rounded-lg border border-dashed border-border px-2.5 text-[13px] text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
        >
          <Keyboard size={14} />
          Shortcuts
          <kbd className="kbd">?</kbd>
        </button>
      )}
    </div>
  );
}
