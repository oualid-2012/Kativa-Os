import { Suspense } from "react";
import { getSessionUser, getStockAlerts } from "@/lib/data/repository";
import { DEMO_USERS } from "@/lib/data/demo-data";
import { AppShell } from "./app-shell";

async function ShellWithSession({ children }: { children: React.ReactNode }) {
  const [user, alerts] = await Promise.all([getSessionUser(), getStockAlerts()]);
  const openAlertsCount = alerts.filter(
    (a) => a.status === "active" || a.status === "acknowledged"
  ).length;

  return (
    <AppShell user={user} activeAlertsCount={openAlertsCount}>
      {children}
    </AppShell>
  );
}

export function ShellWrapper({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <AppShell user={DEMO_USERS.admin} activeAlertsCount={0}>
          {children}
        </AppShell>
      }
    >
      <ShellWithSession>{children}</ShellWithSession>
    </Suspense>
  );
}
