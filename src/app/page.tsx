import { Suspense } from "react";
import { connection } from "next/server";
import { getDashboardOverview, getSessionUser } from "@/lib/data/repository";
import type { DateRangeDays } from "@/types/inventory";
import { DashboardClient } from "@/components/dashboard/dashboard-client";
import { PageSkeleton } from "@/components/ui/page-skeleton";

async function DashboardContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{ days?: string }>;
}) {
  await connection();
  const sp = await searchParamsPromise;
  const rawDays = Number(sp.days);
  const days: DateRangeDays = rawDays === 7 || rawDays === 90 ? rawDays : 30;

  const [overview, user] = await Promise.all([
    getDashboardOverview(days),
    getSessionUser(),
  ]);

  return <DashboardClient overview={overview} isAdmin={user.role === "admin"} />;
}

export default function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string }>;
}) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <DashboardContent searchParamsPromise={searchParams} />
    </Suspense>
  );
}
