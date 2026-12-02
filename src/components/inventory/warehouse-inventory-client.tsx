"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDownToLine,
  ArrowUpDown,
  ArrowUpFromLine,
  Search,
  Warehouse as WarehouseIcon,
} from "lucide-react";
import type {
  ProductCategory,
  StockLevel,
  StockStatus,
  Warehouse,
} from "@/types/inventory";
import { cn, formatNumber } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SelectField } from "@/components/ui/native-select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { StockStatusBadge } from "@/components/ui/status-badges";
import { EmptyState } from "@/components/ui/empty-state";

export function WarehouseInventoryClient({
  levels,
  warehouses,
  categories,
  initialFilters,
}: {
  levels: StockLevel[];
  warehouses: Warehouse[];
  categories: ProductCategory[];
  initialFilters: {
    warehouseId: string;
    categoryId: string;
    status: string;
    search: string;
    sortBy: string;
    sortDir: string;
  };
}) {
  const router = useRouter();
  const [search, setSearch] = React.useState(initialFilters.search);

  function pushFilters(overrides: Partial<typeof initialFilters>) {
    const f = { ...initialFilters, search, ...overrides };
    const params = new URLSearchParams();
    if (f.warehouseId && f.warehouseId !== "all") params.set("warehouse", f.warehouseId);
    if (f.categoryId && f.categoryId !== "all") params.set("category", f.categoryId);
    if (f.status && f.status !== "all") params.set("status", f.status);
    if (f.search.trim()) params.set("q", f.search.trim());
    if (f.sortBy && f.sortBy !== "product") params.set("sortBy", f.sortBy);
    if (f.sortDir && f.sortDir !== "asc") params.set("sortDir", f.sortDir);
    const qs = params.toString();
    router.push(qs ? `/entrepots?${qs}` : "/entrepots");
  }

  function toggleSort(column: "product" | "available" | "physical" | "status") {
    const nextDir =
      initialFilters.sortBy === column && initialFilters.sortDir === "asc" ? "desc" : "asc";
    pushFilters({ sortBy: column, sortDir: nextDir });
  }

  const summary = React.useMemo(() => {
    return levels.reduce(
      (acc, l) => {
        acc.physical += l.physicalQty;
        acc.reserved += l.reservedQty;
        acc.available += l.availableQty;
        acc.inTransit += l.inTransitQty;
        acc.quarantine += l.damagedQuarantineQty;
        return acc;
      },
      { physical: 0, reserved: 0, available: 0, inTransit: 0, quarantine: 0 }
    );
  }, [levels]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#173B32]">
            Stock par entrepôt
          </h1>
          <p className="mt-1 text-sm text-[#52635D]">
            Formule : <strong>Disponible = Physique − Réservé</strong>. Les quantités en transit
            sont suivies séparément et ne sont pas vendables.
          </p>
        </div>

        <div className="flex gap-2">
          <Button asChild size="sm" variant="emerald">
            <Link href="/entrees">
              <ArrowDownToLine className="h-4 w-4" /> Entrée
            </Link>
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link href="/sorties">
              <ArrowUpFromLine className="h-4 w-4" /> Sortie
            </Link>
          </Button>
        </div>
      </div>

      {/* Dynamic Warehouse Filter Pills */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filtrer par entrepôt">
        <button
          type="button"
          onClick={() => pushFilters({ warehouseId: "all" })}
          className={cn(
            "rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
            initialFilters.warehouseId === "all"
              ? "border-[#173B32] bg-[#173B32] text-white"
              : "border-[#DCE4E0] bg-white text-[#394A44] hover:bg-[#EEF2F0]"
          )}
        >
          Tous les entrepôts
        </button>
        {warehouses.map((wh) => (
          <button
            key={wh.id}
            type="button"
            onClick={() => pushFilters({ warehouseId: wh.id })}
            className={cn(
              "rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
              initialFilters.warehouseId === wh.id
                ? "border-[#237A57] bg-[#237A57] text-white"
                : "border-[#DCE4E0] bg-white text-[#394A44] hover:bg-[#EEF2F0]"
            )}
          >
            {wh.name}
          </button>
        ))}
      </div>

      {/* Totals strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <Card>
          <CardContent className="p-3.5">
            <p className="text-[11px] text-[#52635D]">Physique affiché</p>
            <p className="text-lg font-bold text-[#173B32] tabular-nums">
              {formatNumber(summary.physical)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5">
            <p className="text-[11px] text-[#52635D]">Réservé affiché</p>
            <p className="text-lg font-bold text-[#075985] tabular-nums">
              {formatNumber(summary.reserved)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5">
            <p className="text-[11px] text-[#52635D]">Disponible vendable</p>
            <p className="text-lg font-bold text-[#237A57] tabular-nums">
              {formatNumber(summary.available)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5">
            <p className="text-[11px] text-[#52635D]">En transit (non vendable)</p>
            <p className="text-lg font-bold text-[#92400E] tabular-nums">
              {formatNumber(summary.inTransit)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5">
            <p className="text-[11px] text-[#52635D]">Quarantaine / Endommagé</p>
            <p className="text-lg font-bold text-[#991B1B] tabular-nums">
              {formatNumber(summary.quarantine)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              pushFilters({ search });
            }}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
          >
            <div className="relative lg:col-span-2">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7A8B85]" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Rechercher produit, SKU ou entrepôt..."
                className="pl-9"
              />
            </div>

            <SelectField
              aria-label="Catégorie"
              value={initialFilters.categoryId}
              onChange={(e) => pushFilters({ categoryId: e.target.value })}
            >
              <option value="all">Toutes catégories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </SelectField>

            <div className="flex gap-2">
              <SelectField
                aria-label="Statut de stock"
                value={initialFilters.status}
                onChange={(e) => pushFilters({ status: e.target.value as StockStatus | "all" })}
              >
                <option value="all">Tous statuts</option>
                <option value="optimal">Optimal</option>
                <option value="warning">Stock bas</option>
                <option value="critical">Critique</option>
              </SelectField>
              <Button type="submit" variant="default">
                OK
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {levels.length === 0 ? (
        <EmptyState
          icon={WarehouseIcon}
          title="Aucune ligne de stock correspondante"
          description="Modifiez vos filtres ou enregistrez une entrée de stock."
        />
      ) : (
        <>
          {/* Mobile Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 lg:hidden">
            {levels.map((l) => (
              <Card key={l.id}>
                <CardContent className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        href={`/produits/${l.productId}`}
                        className="font-semibold text-sm text-[#173B32] hover:underline block truncate"
                      >
                        {l.productName}
                      </Link>
                      <p className="text-xs text-[#52635D] font-mono">
                        {l.productSku} • {l.warehouseName}
                      </p>
                    </div>
                    <StockStatusBadge status={l.stockStatus} />
                  </div>
                  <div className="grid grid-cols-4 gap-1.5 rounded-lg bg-[#F5F7F6] p-2 text-center tabular-nums">
                    <div>
                      <p className="text-[10px] text-[#52635D]">Phys.</p>
                      <p className="text-xs font-semibold">{l.physicalQty}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-[#52635D]">Rés.</p>
                      <p className="text-xs font-semibold text-[#075985]">{l.reservedQty}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-[#52635D]">Dispo</p>
                      <p className="text-xs font-bold text-[#237A57]">{l.availableQty}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-[#52635D]">Transit</p>
                      <p className="text-xs font-semibold text-[#92400E]">{l.inTransitQty}</p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#52635D]">
                    <span>Seuil bas : {l.lowStockThreshold} u.</span>
                    {l.damagedQuarantineQty > 0 ? (
                      <span className="font-semibold text-[#991B1B]">
                        Quarantaine : {l.damagedQuarantineQty} u.
                      </span>
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Desktop Table */}
          <Card className="hidden lg:block overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>
                    <button
                      type="button"
                      onClick={() => toggleSort("product")}
                      className="inline-flex items-center gap-1 hover:text-[#173B32] cursor-pointer"
                    >
                      Produit <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </TableHead>
                  <TableHead>SKU</TableHead>
                  <TableHead>Entrepôt</TableHead>
                  <TableHead className="text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort("physical")}
                      className="inline-flex items-center gap-1 hover:text-[#173B32] cursor-pointer"
                    >
                      Physique <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </TableHead>
                  <TableHead className="text-right">Réservé</TableHead>
                  <TableHead className="text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort("available")}
                      className="inline-flex items-center gap-1 hover:text-[#173B32] cursor-pointer"
                    >
                      Disponible <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </TableHead>
                  <TableHead className="text-right">En transit</TableHead>
                  <TableHead className="text-right">Seuil bas</TableHead>
                  <TableHead>
                    <button
                      type="button"
                      onClick={() => toggleSort("status")}
                      className="inline-flex items-center gap-1 hover:text-[#173B32] cursor-pointer"
                    >
                      Statut <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {levels.map((l) => (
                  <TableRow key={l.id}>
                    <TableCell>
                      <Link
                        href={`/produits/${l.productId}`}
                        className="font-semibold text-[#173B32] hover:text-[#237A57] hover:underline"
                      >
                        {l.productName}
                      </Link>
                      {l.damagedQuarantineQty > 0 ? (
                        <span className="ml-2 inline-flex rounded-md bg-[#FEE2E2] px-1.5 py-0.5 text-[10px] font-semibold text-[#991B1B]">
                          Quarantaine : {l.damagedQuarantineQty}
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-[#52635D]">
                      {l.productSku}
                    </TableCell>
                    <TableCell className="text-xs font-medium text-[#394A44]">
                      {l.warehouseName}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{l.physicalQty}</TableCell>
                    <TableCell className="text-right tabular-nums text-[#075985]">
                      {l.reservedQty}
                    </TableCell>
                    <TableCell className="text-right tabular-nums font-bold text-[#173B32]">
                      {l.availableQty}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-[#92400E]">
                      {l.inTransitQty}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-xs text-[#52635D]">
                      {l.lowStockThreshold}
                    </TableCell>
                    <TableCell>
                      <StockStatusBadge status={l.stockStatus} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </>
      )}
    </div>
  );
}
