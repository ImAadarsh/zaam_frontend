import { Home, LayoutGrid, type LucideIcon } from 'lucide-react';
import { NAV_MODULES, type NavPage } from '@/lib/nav-pages.generated';
import { MODULE_LABEL_BY_SLUG } from '@/lib/nav-module-slugs';
import { modules } from '@/data/modules';

export const ICON_BY_MODULE: Record<string, LucideIcon> = Object.fromEntries(
  modules.map((m) => [MODULE_LABEL_BY_SLUG[m.slug] ?? m.name, m.icon as LucideIcon])
);

export type PageMeta = { path: string; label: string; module: string; icon: LucideIcon };

/** Human label for a nav page; module overviews are named after their module. */
export function pageLabel(page: NavPage, module: string): string {
  if (module === 'General') return page.label;
  return page.label === 'Overview' || page.label === 'Dashboard' ? `${module} overview` : page.label;
}

const META_BY_PATH = new Map<string, PageMeta>();
for (const m of NAV_MODULES) {
  for (const p of m.pages) {
    if (META_BY_PATH.has(p.path)) continue;
    META_BY_PATH.set(p.path, {
      path: p.path,
      label: pageLabel(p, m.module),
      module: m.module,
      icon: m.module === 'General' ? Home : ICON_BY_MODULE[m.module] ?? LayoutGrid
    });
  }
}

/** Metadata for an exact navigation page path, or null for detail / unknown routes. */
export function pageMeta(path: string | null | undefined): PageMeta | null {
  if (!path) return null;
  return META_BY_PATH.get(path.split('?')[0]) ?? null;
}
