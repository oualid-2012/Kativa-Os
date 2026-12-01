import { Suspense } from "react";
import { connection } from "next/server";
import {
  getAllProductsRaw,
  getSessionUser,
  getWarehouseInventory,
  getWarehouses,
} from "@/lib/data/repository";
import { StockEntryClient } from "@/components/inventory/stock-entry-client";
import { PageSkeleton } from "@/components/ui/page-skeleton";

async function StockEntryContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{ productId?: string }>;
}) {
  await connection();
  const sp = await searchParamsPromise;
  const [products, warehouses, levels, user] = await Promise.all([
    getAllProductsRaw(),
    getWarehouses(),
    getWarehouseInventory(),
    getSessionUser(),
  ]);

  return (
    <StockEntryClient
      products={products}
      warehouses={warehouses}
      levels={levels}
      userRole={user.role}
      defaultProductId={sp.productId}
    />
  );
}

export default function EntreesPage({
  searchParams,
}: {
  searchParams: Promise<{ productId?: string }>;
}) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <StockEntryContent searchParamsPromise={searchParams} />
    </Suspense>
  );
}
