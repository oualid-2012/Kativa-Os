import { Suspense } from "react";
import { connection } from "next/server";
import {
  getAllProductsRaw,
  getSessionUser,
  getWarehouseInventory,
  getWarehouses,
} from "@/lib/data/repository";
import { StockExitClient } from "@/components/inventory/stock-exit-client";
import { PageSkeleton } from "@/components/ui/page-skeleton";

async function StockExitContent({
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
    <StockExitClient
      products={products}
      warehouses={warehouses}
      levels={levels}
      userRole={user.role}
      defaultProductId={sp.productId}
    />
  );
}

export default function SortiesPage({
  searchParams,
}: {
  searchParams: Promise<{ productId?: string }>;
}) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <StockExitContent searchParamsPromise={searchParams} />
    </Suspense>
  );
}
