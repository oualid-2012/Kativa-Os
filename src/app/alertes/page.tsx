import { Suspense } from "react";
import { connection } from "next/server";
import { getStockAlerts, getWarehouses } from "@/lib/data/repository";
import { AlertsClient } from "@/components/alerts/alerts-client";
import { PageSkeleton } from "@/components/ui/page-skeleton";

async function AlertsContent() {
  await connection();
  const [alerts, warehouses] = await Promise.all([getStockAlerts(), getWarehouses()]);
  return <AlertsClient alerts={alerts} warehouses={warehouses} />;
}

export default function AlertesPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AlertsContent />
    </Suspense>
  );
}
