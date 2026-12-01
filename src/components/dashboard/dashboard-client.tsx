"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpFromLine,
  Boxes,
  Lock,
  Package,
  Plus,
  ShieldAlert,
  Truck,
  Warehouse,
} from "lucide-react";
import type { DashboardOverview, DateRangeDays } from "@/types/inventory";
import { cn, formatDateTimeFr, formatNumber } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertLevelBadge, MovementTypeBadge } from "@/components/ui/status-badges";
import { EmptyState } from "@/components/ui/empty-state";

export function DashboardClient({
  overview,
  isAdmin,
}: {
  overview: DashboardOverview;
  isAdmin: boolean;
}) {
  const router = useRouter();
  const periods: DateRangeDays[] = [7, 30, 90];

  const maxWhPhysical = Math.max(
    1,
    ...overview.warehouseDistribution.map((w) => w.physicalQty + w.inTransitQty)
  );

  const kpis = [
    {
      label: "Stock physique total",
      value: formatNumber(overview.totalPhysical),
      hint: "Unités en entrepôts (hors transit)",
      icon: Boxes,
      tone: "text-[#173B32] bg-[#E8F3EE]",
    },
    {
      label: "Stock réservé",
      value: formatNumber(overview.totalReserved),
      hint: "Engagé sur commandes confirmées",
      icon: Lock,
      tone: "text-[#075985] bg-[#E0F2FE]",
    },
    {
      label: "Stock disponible",
      value: formatNumber(overview.totalAvailable),
      hint: "Physique − Réservé (vendable)",
      icon: Warehouse,
      tone: "text-[#237A57] bg-[#E8F3EE]",
    },
    {
      label: "Stock en transit",
      value: formatNumber(overview.totalInTransit),
      hint: "Non vendable avant réception",
      icon: Truck,
      tone: "text-[#92400E] bg-[#FEF3C7]",
    },
    {
      label: "Produits actifs",
      value: formatNumber(overview.activeProductsCount),
      hint: `${overview.movementsInPeriodCount} mvts (${overview.dateRangeDays}j)`,
      icon: Package,
      tone: "text-[#173B32] bg-[#EEF2F0]",
    },
    {
      label: "Alertes stock bas",
      value: formatNumber(overview.activeAlertsCount),
      hint:
        overview.criticalAlertsCount > 0
          ? `${overview.criticalAlertsCount} critique(s) • Quarantaine : ${overview.totalQuarantine}`
          : `Quarantaine : ${overview.totalQuarantine} u.`,
      icon: AlertTriangle,
      tone:
        overview.activeAlertsCount > 0
          ? "text-[#991B1B] bg-[#FEE2E2]"
          : "text-[#237A57] bg-[#E8F3EE]",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Page Header & Date Filters */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#173B32]">
            Tableau de bord Inventaire
          </h1>
          <p className="mt-1 text-sm text-[#52635D]">
            Vue consolidée en temps réel des entrepôts, réservations, transferts et seuils d&apos;alerte.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex rounded-xl border border-[#DCE4E0] bg-white p-1"
            role="group"
            aria-label="Filtrer par période"
          >
            {periods.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => router.push(`/?days=${d}`)}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                  overview.dateRangeDays === d
                    ? "bg-[#173B32] text-white"
                    : "text-[#52635D] hover:bg-[#F5F7F6] hover:text-[#173B32]"
                )}
              >
                {d} jours
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {isAdmin ? (
          <Button asChild variant="default" className="justify-start h-11">
            <Link href="/produits?new=1">
              <Plus className="h-4 w-4" />
              Nouveau produit
            </Link>
          </Button>
        ) : (
          <Button asChild variant="default" className="justify-start h-11">
            <Link href="/produits">
              <Package className="h-4 w-4" />
              Catalogue produits
            </Link>
          </Button>
        )}
        <Button asChild variant="emerald" className="justify-start h-11">
          <Link href="/entrees">
            <ArrowDownToLine className="h-4 w-4" />
            Entrée de stock
          </Link>
        </Button>
        <Button asChild variant="outline" className="justify-start h-11">
          <Link href="/sorties">
            <ArrowUpFromLine className="h-4 w-4" />
            Sortie de stock
          </Link>
        </Button>
        <Button asChild variant="outline" className="justify-start h-11">
          <Link href="/alertes">
            <AlertTriangle className="h-4 w-4 text-[#D97706]" />
            Voir les alertes ({overview.activeAlertsCount})
          </Link>
        </Button>
      </div>

      {/* 6 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-6 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label} className="hover:border-[#C7D4CE] transition-colors">
              <CardContent className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-medium text-[#52635D]">{kpi.label}</p>
                  <span
                    className={cn(
                      "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                      kpi.tone
                    )}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-2 text-2xl font-bold tracking-tight text-[#173B32] tabular-nums">
                  {kpi.value}
                </p>
                <p className="mt-1 text-[11px] text-[#52635D] truncate">{kpi.hint}</p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Warehouse Distribution + Replenishment */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <Card className="lg:col-span-3">
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Répartition du stock par entrepôt</CardTitle>
              <CardDescription>
                Disponible = Physique − Réservé. En transit & quarantaine affichés séparément.
              </CardDescription>
            </div>
            <Link
              href="/entrepots"
              className="text-xs font-semibold text-[#237A57] hover:underline inline-flex items-center gap-1"
            >
              Détails <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="space-y-4">
            {overview.warehouseDistribution.length === 0 ? (
              <EmptyState
                icon={Warehouse}
                title="Aucun entrepôt accessible"
                description="Aucun entrepôt n'est rattaché à votre profil utilisateur."
              />
            ) : (
              overview.warehouseDistribution.map((wh) => {
                const availPct = Math.round((wh.availableQty / maxWhPhysical) * 100);
                const resPct = Math.round((wh.reservedQty / maxWhPhysical) * 100);
                const trPct = Math.round((wh.inTransitQty / maxWhPhysical) * 100);
                return (
                  <div
                    key={wh.warehouseId}
                    className="rounded-xl border border-[#EEF2F0] bg-[#F9FBFA] p-4 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-[#173B32]">
                          {wh.warehouseName}
                        </span>
                        <span className="rounded-md bg-white border border-[#DCE4E0] px-2 py-0.5 text-[11px] font-mono text-[#52635D]">
                          {wh.warehouseCode}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums">
                        <span className="text-[#173B32] font-semibold">
                          Dispo : {formatNumber(wh.availableQty)}
                        </span>
                        <span className="text-[#075985]">
                          Rés. : {formatNumber(wh.reservedQty)}
                        </span>
                        <span className="text-[#92400E]">
                          Transit : {formatNumber(wh.inTransitQty)}
                        </span>
                        {wh.quarantineQty > 0 ? (
                          <span className="text-[#991B1B]">
                            Quarantaine : {formatNumber(wh.quarantineQty)}
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <div className="h-2.5 w-full rounded-full bg-[#E4ECE8] overflow-hidden flex">
                      <div
                        className="bg-[#237A57] h-full"
                        style={{ width: `${availPct}%` }}
                        title={`Disponible : ${wh.availableQty}`}
                      />
                      <div
                        className="bg-[#0284C7] h-full"
                        style={{ width: `${resPct}%` }}
                        title={`Réservé : ${wh.reservedQty}`}
                      />
                      <div
                        className="bg-[#D97706] h-full"
                        style={{ width: `${trPct}%` }}
                        title={`En transit : ${wh.inTransitQty}`}
                      />
                    </div>
                  </div>
                );
              })
            )}

            <div className="flex flex-wrap items-center gap-4 pt-1 text-[11px] text-[#52635D]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#237A57]" /> Disponible
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#0284C7]" /> Réservé
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#D97706]" /> En transit (non vendable)
              </span>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Produits à réapprovisionner</CardTitle>
              <CardDescription>Stock disponible &le; seuil configuré</CardDescription>
            </div>
            <Link
              href="/alertes"
              className="text-xs font-semibold text-[#237A57] hover:underline inline-flex items-center gap-1"
            >
              Alertes <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {overview.replenishmentItems.length === 0 ? (
              <EmptyState
                icon={ShieldAlert}
                title="Aucune rupture prévue"
                description="Tous les niveaux de stock disponibles sont au-dessus de leurs seuils."
              />
            ) : (
              overview.replenishmentItems.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#EEF2F0] p-3 hover:bg-[#F9FBFA]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/produits/${item.productId}`}
                        className="truncate text-sm font-semibold text-[#173B32] hover:underline"
                      >
                        {item.productName}
                      </Link>
                      <AlertLevelBadge level={item.alertLevel} />
                    </div>
                    <p className="mt-0.5 text-xs text-[#52635D] truncate">
                      {item.warehouseName} • SKU {item.productSku}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-bold tabular-nums text-[#173B32]">
                      {item.availableQty}{" "}
                      <span className="text-xs font-normal text-[#52635D]">
                        / {item.threshold}
                      </span>
                    </p>
                    <Link
                      href={`/transferts?productId=${item.productId}&dest=${item.warehouseId}`}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#237A57] hover:underline"
                    >
                      <ArrowLeftRight className="h-3 w-3" /> Transférer
                    </Link>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent Stock Movements */}
      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <div>
            <CardTitle>Mouvements de stock récents ({overview.dateRangeDays} derniers jours)</CardTitle>
            <CardDescription>
              Journal d&apos;audit immuable des entrées, sorties, transferts et réservations.
            </CardDescription>
          </div>
          <Link
            href="/mouvements"
            className="text-xs font-semibold text-[#237A57] hover:underline inline-flex items-center gap-1"
          >
            Journal complet <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </CardHeader>
        <CardContent className="p-0">
          {overview.recentMovements.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={Boxes}
                title="Aucun mouvement sur la période"
                description={`Aucune opération enregistrée au cours des ${overview.dateRangeDays} derniers jours.`}
              />
            </div>
          ) : (
            <div className="divide-y divide-[#EEF2F0]">
              {overview.recentMovements.map((m) => (
                <div
                  key={m.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-5 py-3.5 hover:bg-[#F9FBFA]"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-[#173B32]">
                        {m.movementNumber}
                      </span>
                      <MovementTypeBadge type={m.movementType} />
                      <Link
                        href={`/produits/${m.productId}`}
                        className="text-sm font-medium text-[#18201E] hover:text-[#237A57] hover:underline truncate"
                      >
                        {m.productName}
                      </Link>
                    </div>
                    <p className="text-xs text-[#52635D]">
                      {m.sourceWarehouseName ? `De ${m.sourceWarehouseName}` : ""}
                      {m.sourceWarehouseName && m.destinationWarehouseName ? " → " : ""}
                      {m.destinationWarehouseName ? `Vers ${m.destinationWarehouseName}` : ""}
                      {" • "}
                      {m.reason}
                      {m.referenceCode ? ` (${m.referenceCode})` : ""}
                    </p>
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1 shrink-0">
                    <span className="text-sm font-bold tabular-nums text-[#173B32]">
                      {m.quantity} u.
                    </span>
                    <span className="text-[11px] text-[#52635D]">
                      {m.performedByName} • {formatDateTimeFr(m.createdAt)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
