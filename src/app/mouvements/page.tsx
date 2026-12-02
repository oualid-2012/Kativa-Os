import { Suspense } from "react";
import { connection } from "next/server";
import {
  getAllProductsRaw,
  getMovements,
  getSessionUser,
  getWarehouses,
} from "@/lib/data/repository";
import type { StockMovementType } from "@/types/inventory";
import { MovementsClient } from "@/components/movements/movements-client";
import { PageSkeleton } from "@/components/ui/page-skeleton";

async function MovementsContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{
    q?: string;
    product?: string;
    warehouse?: string;
    type?: string;
    user?: string;
    from?: string;
    to?: string;
  }>;
}) {
  await connection();
  const sp = await searchParamsPromise;
  const search = sp.q ?? "";
  const productId = sp.product ?? "all";
  const warehouseId = sp.warehouse ?? "all";
  const movementType = (sp.type as StockMovementType | "all") ?? "all";
  const userQuery = sp.user ?? "";
  const dateFrom = sp.from ?? "";
  const dateTo = sp.to ?? "";

  const [movements, products, warehouses, sessionUser] = await Promise.all([
    getMovements({
      search,
      productId,
      warehouseId,
      movementType,
      userQuery,
      dateFrom,
      dateTo,
    }),
    getAllProductsRaw(),
    getWarehouses(),
    getSessionUser(),
  ]);

  return (
    <MovementsClient
      movements={movements}
      products={products}
      warehouses={warehouses}
      userRole={sessionUser.role}
      initialFilters={{
        search,
        productId,
        warehouseId,
        movementType,
        userQuery,
        dateFrom,
        dateTo,
      }}
    />
  );
}

export default function MouvementsPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    product?: string;
    warehouse?: string;
    type?: string;
    user?: string;
    from?: string;
    to?: string;
  }>;
}) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <MovementsContent searchParamsPromise={searchParams} />
    </Suspense>
  );
}
