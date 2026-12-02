import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { Package } from "lucide-react";
import {
  getAllProductsRaw,
  getProductDetail,
  getSessionUser,
  getWarehouses,
} from "@/lib/data/repository";
import { ProductDetailClient } from "@/components/products/product-detail-client";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { PageSkeleton } from "@/components/ui/page-skeleton";

async function ProductDetailContent({
  paramsPromise,
}: {
  paramsPromise: Promise<{ id: string }>;
}) {
  await connection();
  const { id } = await paramsPromise;
  const [detail, allProducts, warehouses, user] = await Promise.all([
    getProductDetail(id),
    getAllProductsRaw(),
    getWarehouses(),
    getSessionUser(),
  ]);

  if (!detail.product) {
    return (
      <EmptyState
        icon={Package}
        title="Produit introuvable"
        description="La fiche produit demandée n'existe pas ou n'est plus accessible."
        action={
          <Button asChild variant="emerald">
            <Link href="/produits">Retour au catalogue</Link>
          </Button>
        }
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

export default function ProductDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ProductDetailContent paramsPromise={params} />
    </Suspense>
  );
}
