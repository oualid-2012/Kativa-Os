import { Suspense } from "react";
import { connection } from "next/server";
import {
  getAllProductsRaw,
  getOrders,
  getSessionUser,
  getTransfers,
  getWarehouses,
} from "@/lib/data/repository";
import { DEMO_WAREHOUSES } from "@/lib/data/demo-data";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { TransfersClient } from "@/components/transfers/transfers-client";
import { PageSkeleton } from "@/components/ui/page-skeleton";

async function TransfersContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{ productId?: string; dest?: string }>;
}) {
  await connection();
  const sp = await searchParamsPromise;
  const [transfers, orders, products, warehouses, user] = await Promise.all([
    getTransfers(),
    getOrders(),
    getAllProductsRaw(),
    getWarehouses(),
    getSessionUser(),
  ]);

  const allWarehousesForTransfer = isSupabaseConfigured()
    ? warehouses
    : DEMO_WAREHOUSES;

  return (
    <TransfersClient
      transfers={transfers}
      orders={orders}
      products={products}
      warehouses={warehouses}
      allWarehousesForTransfer={allWarehousesForTransfer}
      user={user}
      defaultProductId={sp.productId}
      defaultDestWarehouseId={sp.dest}
    />
  );
}

export default function TransfertsPage({
  searchParams,
}: {
  searchParams: Promise<{ productId?: string; dest?: string }>;
}) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <TransfersContent searchParamsPromise={searchParams} />
    </Suspense>
  );
}
