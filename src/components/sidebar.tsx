'use client';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import {
  createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState,
  type ReactNode
} from 'react';
import { Shield, Users, KeySquare, FileClock, LayoutDashboard, LogOut, X, User, Building2, Package2, Tag, DollarSign, Receipt, Package, Share2, FileText, Image as ImageIcon, Warehouse, Boxes, ShoppingCart, Truck, PackageSearch, ClipboardList, ArrowRightLeft, TrendingUp, RotateCcw, Landmark, BookOpen, Coins, Calendar, FileText as FileTextIcon, Wallet, CreditCard, FileCheck, BarChart, Clock, Briefcase, CheckSquare, MessageSquare, Megaphone, Percent, BarChart3, CalendarClock, Download, MapPin, Settings, Upload, Globe, FileSpreadsheet, Store, PenLine, Inbox, LineChart, AtSign, Target, Columns3, PhoneCall, Plug, Mail, FolderKanban, Flag, ShieldCheck, PiggyBank, UserCheck, History, Paperclip, Calculator, Banknote, Building, Bell, LayoutGrid, FolderTree, Headset, ChevronRight, ChevronsUpDown, PanelLeftClose, PanelLeftOpen, Search, Home, Star, Keyboard, type LucideIcon } from 'lucide-react';
import { usePins } from '@/lib/pins';
import { pageMeta, type PageMeta } from '@/lib/nav-lookup';
import { clearSession } from '@/lib/auth';
import { useSession } from '@/hooks/use-session';
import { readSidebarCollapsed, useUI } from '@/lib/ui';
import { allowedPagesFromSession, canAccessPath, hasModuleAccess, type AllowedPages } from '@/lib/page-access';
import { isChannelsPath, isInventoryOwnedCatalogPath } from '@/lib/nav-module-slugs';
import { Avatar, BrandTile, ThemeSwitch, displayName, useIsMac } from '@/components/shell-parts';

type IconType = LucideIcon;

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

type SidebarState = {
  allowed: AllowedPages;
  hydrated: boolean;
  /** Desktop rail mode (never true in the mobile drawer). */
  rail: boolean;
  activeSlug: string | null;
  openSlug: string | null;
  setOpenSlug: (slug: string | null) => void;
  expandTo: (slug: string) => void;
};

const SidebarCtx = createContext<SidebarState>({
  allowed: null,
  hydrated: false,
  rail: false,
  activeSlug: null,
  openSlug: null,
  setOpenSlug: () => {},
  expandTo: () => {}
});

/** True for items rendered inside a module dropdown (sub-item styling). */
const InGroupCtx = createContext(false);

type NavCtx = {
  hasRole: (roles: string[]) => boolean;
};

/** Hub module slug owning the current URL (pages may live under another path root). */
function activeModuleSlug(pathname: string | null): string | null {
  const root = (pathname || '/').split('/')[1] || '';
  if (isChannelsPath(pathname)) return 'channels';
  if (isInventoryOwnedCatalogPath(pathname)) return 'inventory';
  const known = ['iam', 'catalog', 'inventory', 'orders', 'b2b', 'finance', 'accounting', 'hr', 'crm', 'projects', 'marketing', 'social', 'analytics', 'fulfillment', 'system'];
  return known.includes(root) ? root : null;
}

function NavSubHeader({ label }: { label: string }) {
  return (
    <div className="select-none px-3 pb-1 pt-3 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted-foreground/60 first:pt-1.5">
      {label}
    </div>
  );
}

/** Labelled group of modules; hidden when the user can open none of them. */
function NavSection({ label, slugs, children }: { label: string; slugs: string[]; children: ReactNode }) {
  const { allowed, hydrated } = useContext(SidebarCtx);
  if (!hydrated || !slugs.some((s) => hasModuleAccess(s, allowed))) return null;
  return (
    <div className="pt-4 rail:pt-2">
      <div className="px-2.5 pb-1.5 text-[11px] font-medium text-muted-foreground/75 rail:hidden">{label}</div>
      <div className="mx-auto mb-2 hidden h-px w-6 bg-border rail:block" />
      <div className="space-y-px">{children}</div>
    </div>
  );
}

function ModuleGroup({ slug, label, icon: Icon, children }: { slug: string; label: string; icon: IconType; children: ReactNode }) {
  const { allowed, hydrated, rail, activeSlug, openSlug, setOpenSlug, expandTo } = useContext(SidebarCtx);
  const pathname = usePathname();
  const [flyoutTop, setFlyoutTop] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const flyoutRef = useRef<HTMLDivElement>(null);

  useEffect(() => setFlyoutTop(null), [pathname, rail]);
  useEffect(() => () => clearTimeout(timer.current), []);

  // Keep the flyout inside the viewport once its height is known.
  useIsomorphicLayoutEffect(() => {
    const el = flyoutRef.current;
    if (flyoutTop == null || !el) return;
    const max = window.innerHeight - el.offsetHeight - 8;
    if (flyoutTop > max) setFlyoutTop(Math.max(8, max));
  }, [flyoutTop]);

  if (!hydrated || !hasModuleAccess(slug, allowed)) return null;

  const active = activeSlug === slug;
  const open = !rail && openSlug === slug;

  const showFlyout = () => {
    if (!rail) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const r = triggerRef.current?.getBoundingClientRect();
      if (r) setFlyoutTop(r.top - 6);
    }, 90);
  };
  const hideFlyout = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setFlyoutTop(null), 160);
  };

  return (
    <div onMouseEnter={showFlyout} onMouseLeave={hideFlyout}>
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={rail ? undefined : open}
        aria-label={rail ? label : undefined}
        onClick={() => (rail ? expandTo(slug) : setOpenSlug(open ? null : slug))}
        className={`group/mod relative flex h-9 w-full items-center gap-2.5 rounded-[9px] px-2.5 text-[13.5px] transition-colors rail:justify-center rail:px-0 ${
          active
            ? 'font-semibold text-foreground'
            : 'font-medium text-foreground/70 hover:bg-foreground/[0.045] hover:text-foreground'
        } ${active && rail ? 'bg-card shadow-xs ring-1 ring-border/80' : ''}`}
      >
        <Icon
          size={17}
          strokeWidth={1.8}
          className={`shrink-0 transition-colors ${active ? 'text-primary' : 'text-muted-foreground group-hover/mod:text-foreground'}`}
        />
        <span className="flex-1 truncate text-left rail:hidden">{label}</span>
        {active && !open && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary rail:hidden" />}
        <ChevronRight
          size={15}
          className={`shrink-0 text-muted-foreground/70 transition-transform duration-200 rail:hidden ${open ? 'rotate-90' : ''}`}
        />
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            key="items"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 0.61, 0.36, 1] }}
            className="overflow-hidden rail:hidden"
          >
            <div className="mb-2 ml-[19px] mt-0.5 space-y-px border-l border-border pl-2.5">
              <InGroupCtx.Provider value>{children}</InGroupCtx.Provider>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {rail && flyoutTop != null && (
        <div
          ref={flyoutRef}
          className="fixed z-50 pl-3"
          style={{ top: flyoutTop, left: 'calc(var(--sidebar-w) - 10px)' }}
        >
          <div className="w-60 animate-scale-in rounded-xl border border-border bg-popover p-1.5 shadow-elev-3">
            <div className="flex items-center gap-2 px-2.5 pb-1.5 pt-1.5 text-[13px] font-semibold">
              <Icon size={15} strokeWidth={1.9} className="text-primary" />
              {label}
            </div>
            <div className="scrollbar-thin max-h-[min(70vh,520px)] space-y-px overflow-y-auto border-t border-border/70 pt-1">
              <InGroupCtx.Provider value>{children}</InGroupCtx.Provider>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Item({ href, icon, label, active }: { href: string; icon: ReactNode; label: string; active?: boolean }) {
  const { allowed } = useContext(SidebarCtx);
  const inGroup = useContext(InGroupCtx);
  if (!canAccessPath(href.split('?')[0], allowed)) return null;

  if (inGroup) {
    return (
      <Link
        href={href}
        aria-current={active ? 'page' : undefined}
        className={`relative flex h-8 items-center rounded-lg px-3 text-[13px] transition-colors ${
          active
            ? 'bg-card font-medium text-foreground shadow-xs ring-1 ring-border/80'
            : 'text-muted-foreground hover:bg-foreground/[0.045] hover:text-foreground'
        }`}
      >
        {active && <span className="absolute -left-[11px] top-1.5 bottom-1.5 w-[2px] rounded-full bg-primary" />}
        <span className="truncate">{label}</span>
      </Link>
    );
  }

  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      title={label}
      className={`group/top flex h-9 items-center gap-2.5 rounded-[9px] px-2.5 text-[13.5px] font-medium transition-colors rail:justify-center rail:px-0 ${
        active
          ? 'bg-card text-foreground shadow-xs ring-1 ring-border/80'
          : 'text-foreground/70 hover:bg-foreground/[0.045] hover:text-foreground'
      }`}
    >
      <span className={`shrink-0 [&>svg]:h-[17px] [&>svg]:w-[17px] ${active ? 'text-primary' : 'text-muted-foreground group-hover/top:text-foreground'}`}>
        {icon}
      </span>
      <span className="truncate rail:hidden">{label}</span>
    </Link>
  );
}

/** User-pinned pages (stored per browser); permissions are re-checked on every render. */
function PinnedSection() {
  const { allowed, hydrated } = useContext(SidebarCtx);
  const pathname = usePathname();
  const pins = usePins((s) => s.pins);
  const remove = usePins((s) => s.remove);
  if (!hydrated) return null;

  const pinned = pins
    .map((path) => pageMeta(path))
    .filter((m): m is PageMeta => !!m && canAccessPath(m.path, allowed));

  if (pinned.length === 0) {
    return (
      <div className="mt-3 flex items-center gap-2 rounded-[9px] border border-dashed border-border px-2.5 py-2 text-[11.5px] leading-snug text-muted-foreground rail:hidden">
        <Star size={13} className="shrink-0" />
        <span>Star any page to pin it here for quick access.</span>
      </div>
    );
  }

  return (
    <div className="pt-4 rail:pt-2">
      <div className="flex items-center gap-1.5 px-2.5 pb-1.5 text-[11px] font-medium text-muted-foreground/75 rail:hidden">
        <Star size={11} className="fill-current" />
        Pinned
      </div>
      <div className="mx-auto mb-2 hidden h-px w-6 bg-border rail:block" />
      <div className="space-y-px">
        {pinned.map((m) => {
          const Icon = m.icon;
          const active = pathname === m.path;
          return (
            <div key={m.path} className="group/pin relative">
              <Link
                href={m.path}
                aria-current={active ? 'page' : undefined}
                title={m.module === 'General' ? m.label : `${m.label} · ${m.module}`}
                className={`flex h-9 items-center gap-2.5 rounded-[9px] pl-2.5 pr-8 text-[13.5px] font-medium transition-colors rail:justify-center rail:px-0 ${
                  active
                    ? 'bg-card text-foreground shadow-xs ring-1 ring-border/80'
                    : 'text-foreground/70 hover:bg-foreground/[0.045] hover:text-foreground'
                }`}
              >
                <Icon size={17} strokeWidth={1.8} className={`shrink-0 ${active ? 'text-primary' : 'text-muted-foreground'}`} />
                <span className="truncate rail:hidden">{m.label}</span>
              </Link>
              <button
                type="button"
                onClick={() => remove(m.path)}
                aria-label={`Unpin ${m.label}`}
                title="Unpin"
                className="absolute right-1.5 top-1/2 hidden h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-foreground/[0.07] hover:text-foreground focus-visible:flex group-hover/pin:flex rail:!hidden"
              >
                <X size={13} />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ModuleNavSections({ hasRole }: NavCtx) {
  const pathname = usePathname();
  return (
    <>
      <Item href="/dashboard" icon={<Home size={18} />} label="Global Dashboard" active={pathname === '/dashboard'} />
      <PinnedSection />

      <NavSection label="Commerce" slugs={['catalog', 'channels', 'inventory', 'orders', 'b2b', 'fulfillment']}>
        <ModuleGroup slug="catalog" label="Product & Catalog" icon={Package2}>
          <Item href="/catalog/dashboard" icon={<LayoutDashboard size={18} />} label="Overview" active={pathname === '/catalog/dashboard'} />
          {hasRole(['ADMIN', 'SUPER_ADMIN', 'WAREHOUSE_MANAGER', 'SALES_REP']) && (
            <>
              <NavSubHeader label="Core Catalog" />
              <Item href="/catalog/items" icon={<Package2 size={18} />} label="Catalog item" active={pathname?.startsWith('/catalog/items')} />
              <Item href="/catalog/variants" icon={<Tag size={18} />} label="Variant(s)" active={pathname?.startsWith('/catalog/variants')} />
              <Item href="/catalog/classifications" icon={<FolderTree size={18} />} label="Classification(s)" active={pathname?.startsWith('/catalog/classifications')} />
              <Item href="/catalog/product-media" icon={<ImageIcon size={18} />} label="Product media" active={pathname?.startsWith('/catalog/product-media')} />
            </>
          )}
          {hasRole(['ADMIN', 'SUPER_ADMIN', 'SALES_REP', 'FINANCE']) && (
            <>
              <NavSubHeader label="Pricing & Tax" />
              <Item href="/catalog/price-lists" icon={<DollarSign size={18} />} label="Price list(s)" active={pathname?.startsWith('/catalog/price-lists')} />
            </>
          )}
          {hasRole(['ADMIN', 'SUPER_ADMIN', 'FINANCE']) && (
            <Item href="/catalog/tax-codes" icon={<Receipt size={18} />} label="Tax codes" active={pathname?.startsWith('/catalog/tax-codes')} />
          )}
          {hasRole(['ADMIN', 'SUPER_ADMIN', 'WAREHOUSE_MANAGER']) && (
            <>
              <NavSubHeader label="Compliance" />
              <Item href="/catalog/compliance-documents" icon={<FileText size={18} />} label="Compliance document(s)" active={pathname?.startsWith('/catalog/compliance-documents')} />
            </>
          )}
        </ModuleGroup>

        <ModuleGroup slug="channels" label="Channels & Integrations" icon={Plug}>
          <Item href="/channels/dashboard" icon={<LayoutDashboard size={18} />} label="Overview" active={pathname === '/channels/dashboard'} />
          {hasRole(['ADMIN', 'SUPER_ADMIN', 'WAREHOUSE_MANAGER', 'SALES_REP']) && (
            <>
              <NavSubHeader label="Connected Channels" />
              <Item href="/catalog/wordpress-channels" icon={<Globe size={18} />} label="WordPress Channels" active={pathname?.startsWith('/catalog/wordpress-channels')} />
              <Item href="/catalog/epos-channels" icon={<ShoppingCart size={18} />} label="EPOS / GoodTill" active={pathname?.startsWith('/catalog/epos-channels')} />

              <NavSubHeader label="Mappings & Ingestion" />
              <Item href="/catalog/channel-mappings" icon={<Share2 size={18} />} label="Channel Mappings" active={pathname?.startsWith('/catalog/channel-mappings')} />
              <Item href="/catalog/import-channels" icon={<Upload size={18} />} label="Import Channels" active={pathname?.startsWith('/catalog/import-channels')} />
            </>
          )}
          {hasRole(['ADMIN', 'SUPER_ADMIN']) && (
            <>
              <NavSubHeader label="Sync Operations" />
              <Item href="/orders/channel-sync" icon={<Download size={18} />} label="Order Channel Sync" active={pathname?.startsWith('/orders/channel-sync')} />
            </>
          )}
        </ModuleGroup>

        <ModuleGroup slug="inventory" label="Inventory" icon={Boxes}>
          <Item href="/inventory/dashboard" icon={<LayoutDashboard size={18} />} label="Overview" active={pathname === '/inventory/dashboard'} />
          {hasRole(['ADMIN', 'SUPER_ADMIN', 'WAREHOUSE_MANAGER']) && (
            <>
              <NavSubHeader label="Warehouse Setup" />
              <Item href="/inventory/warehouses" icon={<Warehouse size={18} />} label="Warehouses" active={pathname?.startsWith('/inventory/warehouses')} />
              <Item href="/inventory/bins" icon={<Boxes size={18} />} label="Bins" active={pathname?.startsWith('/inventory/bins')} />

              <NavSubHeader label="Stock Control" />
              <Item href="/inventory/stock-items" icon={<Package2 size={18} />} label="Stock Items" active={pathname?.startsWith('/inventory/stock-items')} />
              <Item href="/catalog/inventory-import" icon={<FileSpreadsheet size={18} />} label="Inventory Import" active={pathname?.startsWith('/catalog/inventory-import')} />
              <Item href="/inventory/stock-transfers" icon={<ArrowRightLeft size={18} />} label="Stock Transfers" active={pathname?.startsWith('/inventory/stock-transfers')} />
            </>
          )}
          {hasRole(['ADMIN', 'SUPER_ADMIN', 'WAREHOUSE_MANAGER', 'PURCHASING']) && (
            <>
              <NavSubHeader label="Inbound & Purchasing" />
              <Item href="/inventory/suppliers" icon={<ShoppingCart size={18} />} label="Suppliers" active={pathname?.startsWith('/inventory/suppliers')} />
              <Item href="/inventory/purchase-orders" icon={<Truck size={18} />} label="Purchase Orders" active={pathname?.startsWith('/inventory/purchase-orders')} />
              <Item href="/inventory/asn" icon={<PackageSearch size={18} />} label="ASN" active={pathname?.startsWith('/inventory/asn')} />
            </>
          )}
          {hasRole(['ADMIN', 'SUPER_ADMIN', 'WAREHOUSE_MANAGER']) && (
            <Item href="/inventory/grn" icon={<Receipt size={18} />} label="GRN" active={pathname?.startsWith('/inventory/grn')} />
          )}
        </ModuleGroup>

        <ModuleGroup slug="orders" label="Orders & Customers" icon={ShoppingCart}>
          <Item href="/orders/dashboard" icon={<LayoutDashboard size={18} />} label="Overview" active={pathname === '/orders/dashboard'} />
          {hasRole(['ADMIN', 'SUPER_ADMIN', 'SALES_REP', 'CUSTOMER_SERVICE', 'WAREHOUSE_MANAGER']) && (
            <>
              <NavSubHeader label="Sales & Processing" />
              <Item href="/orders/orders" icon={<ShoppingCart size={18} />} label="Orders" active={pathname?.startsWith('/orders/orders')} />
              <Item href="/orders/returns" icon={<RotateCcw size={18} />} label="Returns" active={pathname?.startsWith('/orders/returns')} />
            </>
          )}
          {hasRole(['ADMIN', 'SUPER_ADMIN', 'SALES_REP', 'CUSTOMER_SERVICE']) && (
            <>
              <NavSubHeader label="Customer Base" />
              <Item href="/orders/customers" icon={<Users size={18} />} label="Customers" active={pathname?.startsWith('/orders/customers')} />
            </>
          )}
        </ModuleGroup>

        <ModuleGroup slug="b2b" label="B2B Sale Channel" icon={Store}>
          {hasRole(['ADMIN', 'SUPER_ADMIN', 'SALES_REP', 'B2B_M']) && (
            <>
              <Item href="/b2b/dashboard" icon={<LayoutDashboard size={18} />} label="Overview" active={pathname === '/b2b/dashboard'} />

              <NavSubHeader label="Wholesale Catalog" />
              <Item href="/b2b/products" icon={<Package2 size={18} />} label="Products" active={pathname?.startsWith('/b2b/products')} />
              <Item href="/b2b/popular-categories" icon={<LayoutGrid size={18} />} label="Popular Categories" active={pathname?.startsWith('/b2b/popular-categories')} />
              <Item href="/b2b/pricing" icon={<DollarSign size={18} />} label="Pricing" active={pathname?.startsWith('/b2b/pricing')} />

              <NavSubHeader label="Retailers & Growth" />
              <Item href="/b2b/retailers" icon={<Store size={18} />} label="Retailers" active={pathname?.startsWith('/b2b/retailers')} />
              <Item href="/marketing/affiliates?channel=b2b" icon={<Share2 size={18} />} label="Affiliates & Referrals" active={false} />
              <Item href="/b2b/notifications" icon={<Bell size={18} />} label="Alerts & Promos" active={pathname?.startsWith('/b2b/notifications')} />

              <NavSubHeader label="Orders & Fulfillment" />
              <Item href="/b2b/orders" icon={<ShoppingCart size={18} />} label="Orders" active={pathname?.startsWith('/b2b/orders')} />
              <Item href="/b2b/shipments" icon={<Truck size={18} />} label="Shipments" active={pathname?.startsWith('/b2b/shipments')} />
              <Item href="/b2b/shipping-methods" icon={<Truck size={18} />} label="Shipping Methods" active={pathname?.startsWith('/b2b/shipping-methods')} />

              <NavSubHeader label="Finance & Config" />
              <Item href="/b2b/credit" icon={<DollarSign size={18} />} label="Credit" active={pathname === '/b2b/credit' || pathname?.startsWith('/b2b/credit/')} />
              <Item href="/b2b/settings" icon={<Settings size={18} />} label="Settings" active={pathname?.startsWith('/b2b/settings')} />
            </>
          )}
        </ModuleGroup>

        <ModuleGroup slug="fulfillment" label="Fulfillment & 3PL" icon={Truck}>
          <Item href="/fulfillment/dashboard" icon={<LayoutDashboard size={18} />} label="Overview" active={pathname === '/fulfillment/dashboard'} />
          {hasRole(['ADMIN', 'SUPER_ADMIN', 'WAREHOUSE_MANAGER']) && (
            <>
              <NavSubHeader label="Warehouse Operations" />
              <Item href="/fulfillment/pick-pack" icon={<Package size={18} />} label="Pick/Pack" active={pathname?.startsWith('/fulfillment/pick-pack')} />

              <NavSubHeader label="Dispatch & Tracking" />
              <Item href="/fulfillment/shipments" icon={<Truck size={18} />} label="Shipments" active={pathname?.startsWith('/fulfillment/shipments')} />
              <Item href="/fulfillment/tracking" icon={<MapPin size={18} />} label="Tracking" active={pathname?.startsWith('/fulfillment/tracking')} />
            </>
          )}
        </ModuleGroup>
      </NavSection>

      <NavSection label="Finance" slugs={['finance', 'accounting']}>
        <ModuleGroup slug="finance" label="Payments & Invoicing" icon={Wallet}>
          <Item href="/finance/dashboard" icon={<LayoutDashboard size={18} />} label="Overview" active={pathname === '/finance/dashboard'} />
          {hasRole(['ADMIN', 'SUPER_ADMIN', 'FINANCE']) && (
            <>
              <NavSubHeader label="Invoicing & Billing" />
              <Item href="/finance/invoices" icon={<Receipt size={18} />} label="Invoices" active={pathname?.startsWith('/finance/invoices')} />

              <NavSubHeader label="Payment Processing" />
              <Item href="/finance/payment-dashboard" icon={<CreditCard size={18} />} label="Payment Dashboard" active={pathname?.startsWith('/finance/payment-dashboard')} />
              <Item href="/finance/payments" icon={<CreditCard size={18} />} label="Payments" active={pathname === '/finance/payments' || pathname?.startsWith('/finance/payments/')} />
              <Item href="/finance/gateways" icon={<Wallet size={18} />} label="Payment Gateways" active={pathname?.startsWith('/finance/gateways')} />

              <NavSubHeader label="Banking & Cash Flow" />
              <Item href="/finance/bank-accounts" icon={<Wallet size={18} />} label="Bank Accounts" active={pathname?.startsWith('/finance/bank-accounts')} />
              <Item href="/finance/bank-transactions" icon={<CreditCard size={18} />} label="Bank Transactions" active={pathname?.startsWith('/finance/bank-transactions')} />

              <NavSubHeader label="General Ledger (ERP)" />
              <Item href="/finance/chart-of-accounts" icon={<BookOpen size={18} />} label="Chart of Accounts" active={pathname?.startsWith('/finance/chart-of-accounts')} />
              <Item href="/finance/ledger-accounts" icon={<FileTextIcon size={18} />} label="Ledger Accounts" active={pathname?.startsWith('/finance/ledger-accounts')} />
              <Item href="/finance/journal-entries" icon={<FileCheck size={18} />} label="Journal Entries" active={pathname?.startsWith('/finance/journal-entries')} />
              <Item href="/finance/fiscal-periods" icon={<Calendar size={18} />} label="Fiscal Periods" active={pathname?.startsWith('/finance/fiscal-periods')} />
              <Item href="/finance/cost-centers" icon={<Coins size={18} />} label="Cost Centers" active={pathname?.startsWith('/finance/cost-centers')} />
              <Item href="/finance/budget-lines" icon={<BarChart size={18} />} label="Budget Lines" active={pathname?.startsWith('/finance/budget-lines')} />

              <NavSubHeader label="Filing & Compliance" />
              <Item href="/finance/vat-returns" icon={<Receipt size={18} />} label="VAT Returns" active={pathname?.startsWith('/finance/vat-returns')} />
            </>
          )}
        </ModuleGroup>

        <ModuleGroup slug="accounting" label="Finance & Accounting" icon={Landmark}>
          <Item href="/accounting/dashboard" icon={<LayoutDashboard size={18} />} label="Dashboard" active={pathname === '/accounting/dashboard'} />
          {hasRole(['ADMIN', 'SUPER_ADMIN', 'FINANCE', 'ACCOUNTANT']) && (
            <>
              <NavSubHeader label="Core Bookkeeping" />
              <Item href="/accounting/ledger" icon={<BookOpen size={18} />} label="General Ledger & Journals" active={pathname?.startsWith('/accounting/ledger') || pathname?.startsWith('/accounting/chart-of-accounts') || pathname?.startsWith('/accounting/journal-entries') || pathname?.startsWith('/accounting/general-ledger') || pathname?.startsWith('/accounting/trial-balance')} />
              <Item href="/accounting/banking" icon={<Landmark size={18} />} label="Banking & Reconciliation" active={pathname?.startsWith('/accounting/banking') || pathname?.startsWith('/accounting/bank-accounts')} />

              <NavSubHeader label="Sales & Purchases (AP/AR)" />
              <Item href="/accounting/sales" icon={<Receipt size={18} />} label="Sales Invoices" active={pathname?.startsWith('/accounting/sales')} />
              <Item href="/accounting/purchases" icon={<ShoppingCart size={18} />} label="Purchases & Bills" active={pathname?.startsWith('/accounting/purchases')} />
              <Item href="/accounting/expenses" icon={<Wallet size={18} />} label="Expenses" active={pathname?.startsWith('/accounting/expenses')} />

              <NavSubHeader label="Tax & Assets" />
              <Item href="/accounting/vat" icon={<Percent size={18} />} label="VAT (MTD Return)" active={pathname?.startsWith('/accounting/vat')} />
              <Item href="/accounting/tax" icon={<Calculator size={18} />} label="Corporation Tax" active={pathname?.startsWith('/accounting/tax')} />
              <Item href="/accounting/fixed-assets" icon={<Building size={18} />} label="Fixed Assets" active={pathname?.startsWith('/accounting/fixed-assets')} />

              <NavSubHeader label="Workforce & Labor" />
              <Item href="/accounting/payroll" icon={<Banknote size={18} />} label="Payroll Ledger Posting" active={pathname?.startsWith('/accounting/payroll')} />

              <NavSubHeader label="Reports & Governance" />
              <Item href="/accounting/reporting" icon={<BarChart3 size={18} />} label="Financial Reporting (P&L)" active={pathname?.startsWith('/accounting/reporting')} />
              <Item href="/accounting/documents" icon={<Paperclip size={18} />} label="Receipts & Documents" active={pathname?.startsWith('/accounting/documents')} />
              <Item href="/accounting/audit-trail" icon={<History size={18} />} label="Audit Trail" active={pathname?.startsWith('/accounting/audit-trail')} />
              <Item href="/accounting/settings" icon={<Settings size={18} />} label="Accounting Settings" active={pathname?.startsWith('/accounting/settings')} />
            </>
          )}
        </ModuleGroup>
      </NavSection>

      <NavSection label="People & Customers" slugs={['hr', 'crm', 'projects']}>
        <ModuleGroup slug="hr" label="HR & Payroll" icon={Users}>
          <Item href="/hr/dashboard" icon={<LayoutDashboard size={18} />} label="Dashboard" active={pathname === '/hr/dashboard'} />
          {hasRole(['ADMIN', 'SUPER_ADMIN', 'HR_MANAGER', 'HR_ADMIN']) && (
            <>
              <NavSubHeader label="People & Talent" />
              <Item href="/hr/employees" icon={<Users size={18} />} label="Employees" active={pathname?.startsWith('/hr/employees')} />
              <Item href="/hr/recruitment" icon={<Briefcase size={18} />} label="Recruitment & Hiring" active={pathname?.startsWith('/hr/recruitment')} />
              <Item href="/hr/onboarding" icon={<ClipboardList size={18} />} label="Onboarding" active={pathname?.startsWith('/hr/onboarding')} />
              <Item href="/hr/documents" icon={<FileTextIcon size={18} />} label="Documents" active={pathname?.startsWith('/hr/documents')} />
              <Item href="/hr/messages" icon={<MessageSquare size={18} />} label="Messages" active={pathname?.startsWith('/hr/messages')} />

              <NavSubHeader label="Time & Attendance" />
              <Item href="/hr/attendance" icon={<Clock size={18} />} label="Attendance & Clocking" active={pathname?.startsWith('/hr/attendance') || pathname?.startsWith('/hr/time-entries')} />
              <Item href="/hr/leave" icon={<Calendar size={18} />} label="Leave & Absence" active={pathname?.startsWith('/hr/leave')} />

              <NavSubHeader label="Talent & relations" />
              <Item href="/hr/training" icon={<ClipboardList size={18} />} label="Training" active={pathname?.startsWith('/hr/training')} />
              <Item href="/hr/performance" icon={<BarChart3 size={18} />} label="Performance & KPI" active={pathname?.startsWith('/hr/performance') || pathname?.startsWith('/hr/kpi-')} />
              <Item href="/hr/cases" icon={<ShieldCheck size={18} />} label="ER Cases" active={pathname?.startsWith('/hr/cases')} />
            </>
          )}
          {hasRole(['ADMIN', 'SUPER_ADMIN', 'FINANCE', 'HR_MANAGER', 'HR_ADMIN']) && (
            <>
              <NavSubHeader label="Payroll & Pension" />
              <Item href="/hr/payroll" icon={<DollarSign size={18} />} label="Payroll Runs & Slips" active={pathname === '/hr/payroll' || pathname?.startsWith('/hr/payroll-runs')} />
              <Item href="/hr/payroll/settings" icon={<Settings size={18} />} label="Payroll Provider" active={pathname?.startsWith('/hr/payroll/settings')} />
            </>
          )}
          {hasRole(['ADMIN', 'SUPER_ADMIN', 'HR_MANAGER', 'HR_ADMIN']) && (
            <Item href="/hr/pension" icon={<PiggyBank size={18} />} label="Workplace Pension" active={pathname?.startsWith('/hr/pension')} />
          )}
          {hasRole(['ADMIN', 'SUPER_ADMIN', 'HR_MANAGER', 'HR_ADMIN', 'FINANCE']) && (
            <NavSubHeader label="Compliance & Reports" />
          )}
          {hasRole(['ADMIN', 'SUPER_ADMIN', 'HR_MANAGER', 'HR_ADMIN']) && (
            <Item href="/hr/immigration" icon={<ShieldCheck size={18} />} label="Immigration & RTW" active={pathname?.startsWith('/hr/immigration')} />
          )}
          {hasRole(['ADMIN', 'SUPER_ADMIN', 'HR_MANAGER', 'HR_ADMIN']) && (
            <Item href="/hr/sponsor" icon={<ShieldCheck size={18} />} label="Sponsor licence" active={pathname?.startsWith('/hr/sponsor')} />
          )}
          {hasRole(['ADMIN', 'SUPER_ADMIN', 'HR_MANAGER', 'HR_ADMIN', 'FINANCE']) && (
            <Item href="/hr/reports" icon={<BarChart3 size={18} />} label="Reports & Analytics" active={pathname?.startsWith('/hr/reports')} />
          )}
          {hasRole(['ADMIN', 'SUPER_ADMIN', 'HR_MANAGER', 'HR_ADMIN']) && (
            <Item href="/hr/settings" icon={<Settings size={18} />} label="HR Settings" active={pathname?.startsWith('/hr/settings')} />
          )}
          <NavSubHeader label="Employee Portal" />
          <Item href="/hr/self-service" icon={<UserCheck size={18} />} label="Self-Service Portal" active={pathname?.startsWith('/hr/self-service')} />
        </ModuleGroup>

        <ModuleGroup slug="crm" label="CRM & Customer Service" icon={Headset}>
          <Item href="/crm/dashboard" icon={<LayoutDashboard size={18} />} label="Overview" active={pathname === '/crm/dashboard'} />
          {hasRole(['ADMIN', 'SUPER_ADMIN', 'CS_AGENT', 'SALES_REP', 'CUSTOMER_SERVICE']) && (
            <>
              <NavSubHeader label="Sales & Pipeline" />
              <Item href="/crm/accounts" icon={<Building2 size={18} />} label="Accounts" active={pathname?.startsWith('/crm/accounts')} />
              <Item href="/crm/leads" icon={<Target size={18} />} label="Leads" active={pathname?.startsWith('/crm/leads')} />
              <Item href="/crm/pipeline" icon={<Columns3 size={18} />} label="Pipeline" active={pathname?.startsWith('/crm/pipeline') || pathname?.startsWith('/crm/deals')} />
              <Item href="/crm/forecast" icon={<TrendingUp size={18} />} label="Forecast" active={pathname?.startsWith('/crm/forecast')} />
              <Item href="/crm/activities" icon={<PhoneCall size={18} />} label="Activities" active={pathname?.startsWith('/crm/activities')} />
            </>
          )}
          {hasRole(['ADMIN', 'SUPER_ADMIN', 'CS_AGENT', 'CUSTOMER_SERVICE', 'SALES_REP']) && (
            <>
              <NavSubHeader label="Customer Service" />
              <Item href="/crm/tickets" icon={<MessageSquare size={18} />} label="Tickets" active={pathname?.startsWith('/crm/tickets')} />
              {hasRole(['ADMIN', 'SUPER_ADMIN', 'CS_AGENT', 'CUSTOMER_SERVICE']) && (
                <Item href="/crm/canned-responses" icon={<FileText size={18} />} label="Canned Responses" active={pathname?.startsWith('/crm/canned-responses')} />
              )}
            </>
          )}
          {hasRole(['ADMIN', 'SUPER_ADMIN']) && (
            <>
              <NavSubHeader label="Settings & Configuration" />
              {/* Soft-hidden: Customer Tiers page remains intact & reachable by direct URL */}
              <Item href="/crm/integrations" icon={<Plug size={18} />} label="Integrations" active={pathname?.startsWith('/crm/integrations')} />
              <Item href="/crm/settings/pipelines" icon={<Settings size={18} />} label="Settings" active={pathname?.startsWith('/crm/settings')} />
            </>
          )}
        </ModuleGroup>

        <ModuleGroup slug="projects" label="Project Management" icon={FolderKanban}>
          <Item href="/projects/dashboard" icon={<LayoutDashboard size={18} />} label="Dashboard" active={pathname === '/projects/dashboard'} />
          {hasRole(['ADMIN', 'SUPER_ADMIN', 'PROJECT_MANAGER']) && (
            <>
              <NavSubHeader label="Jobs & Execution" />
              <Item href="/projects/projects" icon={<FolderKanban size={18} />} label="Projects" active={pathname?.startsWith('/projects/projects')} />
              <Item href="/projects/work-orders" icon={<ClipboardList size={18} />} label="Work Orders" active={pathname?.startsWith('/projects/work-orders')} />
              <Item href="/projects/tasks" icon={<CheckSquare size={18} />} label="Tasks" active={pathname?.startsWith('/projects/tasks')} />

              <NavSubHeader label="Timeline & Planning" />
              <Item href="/projects/schedule" icon={<Calendar size={18} />} label="Schedule" active={pathname?.startsWith('/projects/schedule')} />
              <Item href="/projects/milestones" icon={<Flag size={18} />} label="Milestones" active={pathname?.startsWith('/projects/milestones')} />
            </>
          )}
        </ModuleGroup>
      </NavSection>

      <NavSection label="Growth & Insights" slugs={['marketing', 'social', 'analytics']}>
        <ModuleGroup slug="marketing" label="Marketing & Affiliates" icon={Megaphone}>
          <Item href="/marketing/dashboard" icon={<LayoutDashboard size={18} />} label="Overview" active={pathname === '/marketing/dashboard'} />
          {hasRole(['ADMIN', 'SUPER_ADMIN', 'MARKETING']) && (
            <>
              <NavSubHeader label="Audience & Connectors" />
              <Item href="/marketing/segments" icon={<Users size={18} />} label="Segments" active={pathname?.startsWith('/marketing/segments')} />
              <Item href="/marketing/email-connectors" icon={<Plug size={18} />} label="Email Connectors" active={pathname?.startsWith('/marketing/email-connectors')} />

              <NavSubHeader label="Campaigns & Outreach" />
              <Item href="/marketing/email-campaigns" icon={<Mail size={18} />} label="Email Campaigns" active={pathname?.startsWith('/marketing/email-campaigns')} />
              <Item href="/marketing/campaigns" icon={<Megaphone size={18} />} label="Campaigns" active={pathname?.startsWith('/marketing/campaigns')} />

              <NavSubHeader label="Promotions & Growth" />
              <Item href="/marketing/coupons" icon={<Tag size={18} />} label="Coupons" active={pathname?.startsWith('/marketing/coupons')} />
              <Item href="/marketing/affiliates" icon={<Share2 size={18} />} label="Affiliates" active={pathname?.startsWith('/marketing/affiliates')} />
            </>
          )}
        </ModuleGroup>

        <ModuleGroup slug="social" label="Social Media" icon={Share2}>
          <Item href="/social/dashboard" icon={<LayoutDashboard size={18} />} label="Overview" active={pathname === '/social/dashboard'} />

          <NavSubHeader label="Publishing & Inbox" />
          <Item href="/social/compose" icon={<PenLine size={18} />} label="Composer" active={pathname?.startsWith('/social/compose')} />
          <Item href="/social/posts" icon={<Share2 size={18} />} label="Posts" active={pathname?.startsWith('/social/posts')} />
          <Item href="/social/messages" icon={<Inbox size={18} />} label="Inbox" active={pathname?.startsWith('/social/messages')} />

          <NavSubHeader label="Advertising & Creators" />
          <Item href="/social/ads" icon={<Megaphone size={18} />} label="Ads" active={pathname?.startsWith('/social/ads')} />
          <Item href="/social/creators" icon={<Users size={18} />} label="Creators" active={pathname?.startsWith('/social/creators')} />

          <NavSubHeader label="Performance & Accounts" />
          <Item href="/social/insights" icon={<LineChart size={18} />} label="Insights" active={pathname?.startsWith('/social/insights')} />
          <Item href="/social/accounts" icon={<AtSign size={18} />} label="Accounts" active={pathname?.startsWith('/social/accounts')} />
        </ModuleGroup>

        <ModuleGroup slug="analytics" label="Analytics & Reporting" icon={BarChart3}>
          <Item href="/analytics/dashboard" icon={<BarChart3 size={18} />} label="Sales Dashboard" active={pathname === '/analytics/dashboard'} />
          {hasRole(['ADMIN', 'SUPER_ADMIN', 'FINANCE']) && (
            <>
              <NavSubHeader label="Reports & Automation" />
              <Item href="/analytics/reports" icon={<FileText size={18} />} label="Reports" active={pathname?.startsWith('/analytics/reports')} />
              <Item href="/analytics/scheduled-reports" icon={<CalendarClock size={18} />} label="Scheduled" active={pathname?.startsWith('/analytics/scheduled-reports')} />

              <NavSubHeader label="Data Exports" />
              <Item href="/analytics/exports" icon={<Download size={18} />} label="Data Exports" active={pathname?.startsWith('/analytics/exports')} />
            </>
          )}
        </ModuleGroup>
      </NavSection>

      <NavSection label="Administration" slugs={['iam', 'system']}>
        <ModuleGroup slug="iam" label="Identity & Access" icon={Shield}>
          <Item href="/iam/dashboard" icon={<LayoutDashboard size={18} />} label="Overview" active={pathname === '/iam/dashboard'} />
          {hasRole(['ADMIN', 'SUPER_ADMIN']) && (
            <>
              <NavSubHeader label="Directory & Access" />
              <Item href="/iam/organizations" icon={<Building2 size={18} />} label="Organizations" active={pathname?.startsWith('/iam/organizations')} />
              <Item href="/iam/users" icon={<Users size={18} />} label="Users" active={pathname?.startsWith('/iam/users')} />
              <Item href="/iam/roles" icon={<Shield size={18} />} label="Roles" active={pathname?.startsWith('/iam/roles')} />

              <NavSubHeader label="Security & Governance" />
              <Item href="/iam/audit-logs" icon={<FileClock size={18} />} label="Audit Logs" active={pathname?.startsWith('/iam/audit-logs')} />
            </>
          )}
          {hasRole(['SUPER_ADMIN']) && (
            <Item href="/iam/api-keys" icon={<KeySquare size={18} />} label="API Keys" active={pathname?.startsWith('/iam/api-keys')} />
          )}
        </ModuleGroup>

        <ModuleGroup slug="system" label="System & Config" icon={Settings}>
          <Item href="/system/dashboard" icon={<LayoutDashboard size={18} />} label="Overview" active={pathname === '/system/dashboard'} />
          {hasRole(['ADMIN', 'SUPER_ADMIN']) && (
            <>
              <NavSubHeader label="Administration" />
              <Item href="/system/settings" icon={<Settings size={18} />} label="Settings" active={pathname?.startsWith('/system/settings')} />
              <Item href="/system/templates" icon={<FileText size={18} />} label="Templates" active={pathname?.startsWith('/system/templates')} />
              <Item href="/system/webhooks" icon={<Share2 size={18} />} label="Webhooks" active={pathname?.startsWith('/system/webhooks')} />
            </>
          )}
        </ModuleGroup>
      </NavSection>
    </>
  );
}

function IconButton({ label, onClick, children, className = '' }: { label: string; onClick: () => void; children: ReactNode; className?: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground ${className}`}
    >
      {children}
    </button>
  );
}

function SearchTrigger({ onOpen }: { onOpen: () => void }) {
  const mac = useIsMac();
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label="Search pages"
      className="group flex h-9 w-full items-center gap-2 rounded-[10px] border border-border bg-card px-2.5 text-[13px] text-muted-foreground shadow-xs transition hover:border-input hover:text-foreground rail:w-9 rail:justify-center rail:px-0 rail:mx-auto"
    >
      <Search size={15} className="shrink-0" />
      <span className="flex-1 text-left rail:hidden">Search or jump to…</span>
      <span className="flex items-center gap-0.5 rail:hidden">
        <kbd className="kbd">{mac ? '⌘' : 'Ctrl'}</kbd>
        <kbd className="kbd">K</kbd>
      </span>
    </button>
  );
}

function AccountMenu({ onNavigate }: { onNavigate?: () => void }) {
  const router = useRouter();
  const { session } = useSession();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const user = session?.user;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const go = (href: string) => {
    setOpen(false);
    onNavigate?.();
    router.push(href);
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex w-full items-center gap-2.5 rounded-[10px] p-1.5 text-left transition-colors hover:bg-foreground/[0.045] rail:justify-center"
      >
        <Avatar user={user} />
        <span className="min-w-0 flex-1 rail:hidden">
          <span className="block truncate text-[13px] font-semibold leading-tight">{displayName(user)}</span>
          <span className="block truncate text-[11.5px] leading-tight text-muted-foreground">{user?.email || ' '}</span>
        </span>
        <ChevronsUpDown size={14} className="shrink-0 text-muted-foreground rail:hidden" />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute bottom-full left-0 z-50 mb-2 w-[244px] animate-scale-in rounded-xl border border-border bg-popover p-1.5 shadow-elev-3 rail:bottom-0 rail:left-full rail:mb-0 rail:ml-3"
        >
          <div className="flex items-center gap-2.5 px-2 py-2">
            <Avatar user={user} size={34} />
            <div className="min-w-0">
              <div className="truncate text-[13px] font-semibold">{displayName(user)}</div>
              <div className="truncate text-xs text-muted-foreground">{user?.email}</div>
            </div>
          </div>
          <div className="my-1 h-px bg-border" />
          <button role="menuitem" type="button" onClick={() => go('/profile')} className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-[13px] hover:bg-accent">
            <User size={15} className="text-muted-foreground" /> Profile
          </button>
          <button role="menuitem" type="button" onClick={() => go('/modules')} className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-[13px] hover:bg-accent">
            <LayoutGrid size={15} className="text-muted-foreground" /> All modules
          </button>
          <button
            role="menuitem"
            type="button"
            onClick={() => {
              setOpen(false);
              onNavigate?.();
              useUI.getState().setShortcutsOpen(true);
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-[13px] hover:bg-accent"
          >
            <Keyboard size={15} className="text-muted-foreground" />
            <span className="flex-1 text-left">Keyboard shortcuts</span>
            <kbd className="kbd">?</kbd>
          </button>
          <div className="px-2 pb-1 pt-2 text-[11px] font-medium text-muted-foreground">Appearance</div>
          <div className="px-1 pb-1">
            <ThemeSwitch />
          </div>
          <div className="my-1 h-px bg-border" />
          <button
            role="menuitem"
            type="button"
            onClick={() => {
              setOpen(false);
              clearSession();
              router.replace('/login');
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-[13px] text-red-600 hover:bg-red-500/10 dark:text-red-400"
          >
            <LogOut size={15} /> Log out
          </button>
        </div>
      )}
    </div>
  );
}

function SidebarBody({ mobile, hasRole }: { mobile?: boolean; hasRole: (roles: string[]) => boolean }) {
  const { sidebarCollapsed, setSidebarCollapsed, toggleSidebar, setCommandOpen } = useUI();
  const navRef = useRef<HTMLElement>(null);
  const pathname = usePathname();

  // Bring the current page into view when the sidebar first renders it.
  useEffect(() => {
    const t = setTimeout(() => {
      navRef.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' });
    }, 260);
    return () => clearTimeout(t);
  }, [pathname]);

  return (
    <>
      <div className="flex h-14 shrink-0 items-center gap-2 px-3.5 rail:justify-center rail:px-0">
        <Link href="/dashboard" className="flex min-w-0 flex-1 items-center gap-2.5 rail:flex-none" aria-label="Zaam home">
          <BrandTile />
          <span className="min-w-0 rail:hidden">
            <span className="relative block h-[15px] w-[58px]">
              <Image src="/brand/h-black.png" alt="Zaam" fill sizes="58px" className="object-contain object-left dark:hidden" priority />
              <Image src="/brand/h-white.png" alt="" fill sizes="58px" className="hidden object-contain object-left dark:block" priority />
            </span>
            <span className="mt-0.5 block text-[11px] font-medium leading-none text-muted-foreground">Business Suite</span>
          </span>
        </Link>
        {mobile ? (
          <IconButton label="Close menu" onClick={() => toggleSidebar(false)}>
            <X size={17} />
          </IconButton>
        ) : (
          <IconButton label="Collapse sidebar (⌘B)" onClick={() => setSidebarCollapsed(true)} className="rail:hidden">
            <PanelLeftClose size={17} />
          </IconButton>
        )}
      </div>

      <div className="shrink-0 px-3 pb-2 rail:px-0">
        <SearchTrigger
          onOpen={() => {
            if (mobile) toggleSidebar(false);
            setCommandOpen(true);
          }}
        />
      </div>

      <nav ref={navRef} aria-label="Main" className="scrollbar-thin min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3 pb-4 pt-1 rail:px-2">
        <ModuleNavSections hasRole={hasRole} />
      </nav>

      <div className="shrink-0 space-y-1 border-t border-border/70 p-2.5">
        {!mobile && sidebarCollapsed && (
          <div className="flex justify-center">
            <IconButton label="Expand sidebar (⌘B)" onClick={() => setSidebarCollapsed(false)}>
              <PanelLeftOpen size={17} />
            </IconButton>
          </div>
        )}
        <AccountMenu onNavigate={mobile ? () => toggleSidebar(false) : undefined} />
      </div>
    </>
  );
}

/**
 * Application sidebar. Rendered once by the app shell (root layout) so open groups, scroll
 * position and the rail state survive page navigation.
 */
export function AppSidebar() {
  const pathname = usePathname();
  const { sidebarOpen, toggleSidebar, sidebarCollapsed, setSidebarCollapsed } = useUI();
  const { session, hydrated } = useSession();
  const userRoles = session?.user?.roles || [];
  const allowedPages = useMemo(() => (hydrated ? allowedPagesFromSession(session) : null), [hydrated, session]);
  const activeSlug = activeModuleSlug(pathname);
  const [openSlug, setOpenSlug] = useState<string | null>(activeSlug);

  useEffect(() => {
    if (activeSlug) setOpenSlug(activeSlug);
  }, [activeSlug]);

  useEffect(() => {
    setSidebarCollapsed(readSidebarCollapsed());
  }, [setSidebarCollapsed]);

  const hasRole = (requiredRoles: string[]) => {
    if (!hydrated) return false;
    const roleCodes = userRoles.map((r: any) => typeof r === 'string' ? r : (r?.code || r?.name || '')).map((r: string) => r.toUpperCase());
    if (roleCodes.includes('SUPER_ADMIN') || requiredRoles.some(role => roleCodes.includes(role.toUpperCase()))) {
      return true;
    }
    // Custom / IAM page grants: open the role gate; each <Item> still filters via canAccessPath.
    const pages = session?.user?.pages;
    if (pages === null) return true;
    return Array.isArray(pages) && pages.length > 0;
  };

  const expandTo = useCallback(
    (slug: string) => {
      setSidebarCollapsed(false);
      setOpenSlug(slug);
    },
    [setSidebarCollapsed]
  );

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') toggleSidebar(false);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') {
        const t = e.target as HTMLElement | null;
        if (t?.isContentEditable) return;
        e.preventDefault();
        setSidebarCollapsed(!readSidebarCollapsed());
      }
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [toggleSidebar, setSidebarCollapsed]);

  useEffect(() => {
    if (!sidebarOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [sidebarOpen]);

  useEffect(() => {
    toggleSidebar(false);
  }, [pathname, toggleSidebar]);

  const base = { allowed: allowedPages, hydrated, activeSlug, openSlug, setOpenSlug, expandTo };

  return (
    <>
      <SidebarCtx.Provider value={{ ...base, rail: sidebarCollapsed }}>
        <aside
          className="sb-desktop fixed inset-y-0 left-0 z-40 hidden flex-col bg-canvas transition-[width] duration-200 ease-smooth lg:flex"
          style={{ width: 'var(--sidebar-w)' }}
        >
          <SidebarBody hasRole={hasRole} />
        </aside>
      </SidebarCtx.Provider>

      {sidebarOpen && (
        <SidebarCtx.Provider value={{ ...base, rail: false }}>
          <div className="fixed inset-0 z-50 lg:hidden">
            <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px]" onClick={() => toggleSidebar(false)} />
            <aside className="absolute inset-y-0 left-0 flex w-[86%] max-w-[300px] animate-slide-in-left flex-col border-r border-border bg-canvas shadow-elev-3">
              <SidebarBody mobile hasRole={hasRole} />
            </aside>
          </div>
        </SidebarCtx.Provider>
      )}
    </>
  );
}
