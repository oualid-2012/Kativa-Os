import { Suspense } from "react";
import { connection } from "next/server";
import { Package } from "lucide-react";
import {
  getAllProductsRaw,
  getProductDetail,
  getSessionUser,
  getWarehouses,
} from "@/lib/data/repository";
import { ProductDetailClient } from "@/components/products/product-detail-client";
import { EmptyState } from "@/components/ui/empty-state";
import { PageSkeleton } from "@/components/ui/page-skeleton";

async function FichesExplorerContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{ id?: string }>;
}) {
  await connection();
  const sp = await searchParamsPromise;
  const [allProducts, warehouses, user] = await Promise.all([
    getAllProductsRaw(),
    getWarehouses(),
    getSessionUser(),
  ]);

  const targetId = sp.id ?? allProducts[0]?.id;
  if (!targetId) {
    return (
      <EmptyState
        icon={Package}
        title="Aucune fiche produit"
        description="Créez votre premier produit dans le catalogue pour consulter sa fiche."
      />
    );
  }

  const detail = await getProductDetail(targetId);
  if (!detail.product) {
    return (
      <EmptyState
        icon={Package}
        title="Produit introuvable"
        description="Sélectionnez un autre produit dans le catalogue."
      />
    );
  }

  return (
    <ProductDetailClient
      product={detail.product}
      levels={detail.levels}
      movements={detail.movements}
      componentLevels={detail.componentLevels}
      warehouses={warehouses}
      userRole={user.role}
      allProductsForSwitcher={allProducts.map((p) => ({
        id: p.id,
        name: p.name,
        sku: p.sku,
      }))}
    />
  );
}

export default function FichesProduitsPage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string }>;
}) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <FichesExplorerContent searchParamsPromise={searchParams} />
    </Suspense>
  );
}
