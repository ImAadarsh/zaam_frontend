'use client';

import { Header } from '@/components/header';
import { ProductEditor } from '@/components/catalog/product-editor';
import { useRoleCheck } from '@/hooks/use-role-check';

/** Same catalog roles as the items list / edit pages — create is not ADMIN-only. */
const CATALOG_ITEM_ROLES = ['ADMIN', 'SUPER_ADMIN', 'WAREHOUSE_MANAGER', 'SALES_REP'];

export default function NewProductPage() {
  // Do not add a local `!hasAccess` redirect: hasAccess starts false until the
  // role-check effect runs, which would bounce everyone (including ADMIN) back
  // to the list. useRoleCheck handles deny redirects once evaluation finishes.
  const { hasAccess, hydrated } = useRoleCheck(CATALOG_ITEM_ROLES, '/catalog/items');

  if (!hydrated || !hasAccess) {
    return (
      <div className="min-h-screen bg-background">
        <div className="app-main">
          <Header title="Catalog · Add product" />
          <main className="p-4 sm:p-6 text-sm text-muted-foreground">Loading…</main>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="app-main">
        <Header title="Catalog · Add product" />
        <main className="p-4 sm:p-6 max-w-6xl mx-auto">
          <ProductEditor />
        </main>
      </div>
    </div>
  );
}
