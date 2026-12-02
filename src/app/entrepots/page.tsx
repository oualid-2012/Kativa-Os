import { Suspense } from "react";
import { connection } from "next/server";
import { getCategories, getWarehouseInventory, getWarehouses } from "@/lib/data/repository";
import type { StockStatus } from "@/types/inventory";
import { WarehouseInventoryClient } from "@/components/inventory/warehouse-inventory-client";
import { PageSkeleton } from "@/components/ui/page-skeleton";

async function WarehouseInventoryContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{
    warehouse?: string;
    category?: string;
    status?: string;
    q?: string;
    sortBy?: string;
    sortDir?: string;
  }>;
}) {
  await connection();
  const sp = await searchParamsPromise;
  const warehouseId = sp.warehouse ?? "all";
  const categoryId = sp.category ?? "all";
  const status = (sp.status as StockStatus | "all") ?? "all";
  const search = sp.q ?? "";
  const sortBy = (sp.sortBy as "product" | "available" | "physical" | "status") ?? "product";
  const sortDir = (sp.sortDir as "asc" | "desc") ?? "asc";

  const [levels, warehouses, categories] = await Promise.all([
    getWarehouseInventory({ warehouseId, categoryId, status, search, sortBy, sortDir }),
    getWarehouses(),
    getCategories(),
  ]);

  return (
    <WarehouseInventoryClient
      levels={levels}
      warehouses={warehouses}
      categories={categories}
      initialFilters={{ warehouseId, categoryId, status, search, sortBy, sortDir }}
    />
  );
}

export default function EntrepotsPage({
  searchParams,
}: {
  searchParams: Promise<{
    warehouse?: string;
    category?: string;
    status?: string;
    q?: string;
    sortBy?: string;
    sortDir?: string;
  }>;
}) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <WarehouseInventoryContent searchParamsPromise={searchParams} />
    </Suspense>
  );
}
