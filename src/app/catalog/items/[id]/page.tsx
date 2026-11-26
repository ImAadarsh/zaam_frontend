'use client';

import { Header } from '@/components/header';
import { ProductEditor } from '@/components/catalog/product-editor';
import { useRoleCheck } from '@/hooks/use-role-check';
import { useParams } from 'next/navigation';

const CATALOG_ITEM_ROLES = ['ADMIN', 'SUPER_ADMIN', 'WAREHOUSE_MANAGER', 'SALES_REP'];

export default function EditProductPage() {
  const params = useParams();
  const id = String(params?.id || '');
  // Same race as /new: do not redirect on the initial false hasAccess.
  const { hasAccess, hydrated } = useRoleCheck(CATALOG_ITEM_ROLES, '/catalog/items');

  if (!hydrated || !hasAccess || !id) {
    return (
      <div className="min-h-screen bg-background">
        <div className="app-main">
          <Header title="Catalog · Edit product" />
          <main className="p-4 sm:p-6 text-sm text-muted-foreground">Loading…</main>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="app-main">
        <Header title="Catalog · Edit product" />
        <main className="p-4 sm:p-6 max-w-6xl mx-auto">
          <ProductEditor catalogItemId={id} />
        </main>
      </div>
    </div>
  );
}
