'use client';

import { Monitor, MoonStar, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useEffect, useState } from 'react';
import { Toaster } from 'sonner';
import type { Session } from '@/lib/auth';

export function displayName(user?: Session['user'] | null): string {
  if (!user) return 'Guest';
  const full = [user.firstName, user.lastName].filter(Boolean).join(' ').trim();
  return full || user.email?.split('@')[0] || 'User';
}

function initials(user?: Session['user'] | null): string {
  const name = displayName(user);
  const parts = name.split(/[\s._-]+/).filter(Boolean);
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase() || 'Z';
}

export function Avatar({ user, size = 30 }: { user?: Session['user'] | null; size?: number }) {
  return (
    <span
      aria-hidden
      className="inline-flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-zaam-400 to-zaam-700 font-semibold text-white ring-2 ring-card dark:from-zaam-500 dark:to-zaam-300"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }}
    >
      {initials(user)}
    </span>
  );
}

/** The Zaam monogram tile used in the sidebar header and rail. */
export function BrandTile({ size = 30 }: { size?: number }) {
  return (
    <span
      aria-hidden
      className="relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[9px] bg-foreground text-background shadow-xs"
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 24 24" width={size * 0.56} height={size * 0.56} fill="none">
        <path d="M5 5h14l-9.5 11.2H19V19H5l9.5-11.2H5V5z" fill="currentColor" />
      </svg>
      <span className="absolute inset-x-0 bottom-0 h-[3px] bg-primary" />
    </span>
  );
}

const THEMES = [
  { value: 'light', label: 'Light', Icon: Sun },
  { value: 'dark', label: 'Dark', Icon: MoonStar },
  { value: 'system', label: 'System', Icon: Monitor }
] as const;

/** Segmented Light / Dark / System control. */
export function ThemeSwitch() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return (
    <div role="radiogroup" aria-label="Theme" className="grid grid-cols-3 gap-0.5 rounded-lg bg-muted p-0.5">
      {THEMES.map(({ value, label, Icon }) => {
        const active = mounted && theme === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => setTheme(value)}
            className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition ${
              active ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Icon size={13} />
            {label}
          </button>
        );
      })}
    </div>
  );
}

export function ThemedToaster() {
  const { resolvedTheme } = useTheme();
  return (
    <Toaster
      richColors
      position="top-right"
      offset={{ top: 68, right: 24 }}
      mobileOffset={{ top: 64 }}
      theme={resolvedTheme === 'dark' ? 'dark' : 'light'}
    />
  );
}

export function useIsMac() {
  const [mac, setMac] = useState(true);
  useEffect(() => {
    setMac(/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent));
  }, []);
  return mac;
}
