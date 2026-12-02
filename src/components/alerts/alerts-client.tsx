"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  CheckCircle2,
  ShieldAlert,
} from "lucide-react";
import type { StockAlert, Warehouse } from "@/types/inventory";
import { cn, formatDateTimeFr } from "@/lib/utils";
import { acknowledgeAlertAction, createTransferAction } from "@/app/actions/inventory";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectField } from "@/components/ui/native-select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { AlertLevelBadge, AlertStatusBadge } from "@/components/ui/status-badges";
import { EmptyState } from "@/components/ui/empty-state";
import { FeedbackBanner } from "@/components/ui/feedback-banner";

export function AlertsClient({
  alerts,
  warehouses,
}: {
  alerts: StockAlert[];
  warehouses: Warehouse[];
}) {
  const router = useRouter();
  const [filter, setFilter] = React.useState<"open" | "critical" | "warning" | "resolved" | "all">(
    "open"
  );
  const [transferAlert, setTransferAlert] = React.useState<StockAlert | null>(null);
  const [sourceWhId, setSourceWhId] = React.useState(
    () => warehouses.find((w) => w.type === "main")?.id ?? warehouses[0]?.id ?? ""
  );
  const [reqQty, setReqQty] = React.useState("20");
  const [reqNotes, setReqNotes] = React.useState("");
  const [feedback, setFeedback] = React.useState<{
    status: "success" | "error";
    message: string;
  } | null>(null);
  const [isPending, startTransition] = React.useTransition();

  const openAlerts = alerts.filter((a) => a.status === "active" || a.status === "acknowledged");
  const criticalCount = openAlerts.filter((a) => a.alertLevel === "critical").length;
  const warningCount = openAlerts.filter((a) => a.alertLevel === "warning").length;
  const resolvedCount = alerts.filter((a) => a.status === "resolved").length;

  const visibleAlerts = alerts.filter((a) => {
    if (filter === "open") return a.status === "active" || a.status === "acknowledged";
    if (filter === "critical")
      return (a.status === "active" || a.status === "acknowledged") && a.alertLevel === "critical";
    if (filter === "warning")
      return (a.status === "active" || a.status === "acknowledged") && a.alertLevel === "warning";
    if (filter === "resolved") return a.status === "resolved";
    return true;
  });

  function handleAcknowledge(alertId: string) {
    setFeedback(null);
    startTransition(async () => {
      const res = await acknowledgeAlertAction(alertId);
      setFeedback({ status: res.ok ? "success" : "error", message: res.message });
      router.refresh();
    });
  }

  function openReplenishModal(alert: StockAlert) {
    setTransferAlert(alert);
    const main = warehouses.find((w) => w.type === "main" && w.id !== alert.warehouseId);
    setSourceWhId(main?.id ?? warehouses.find((w) => w.id !== alert.warehouseId)?.id ?? "");
    const suggested = Math.max(10, alert.threshold * 2 - alert.availableQty);
    setReqQty(String(suggested));
    setReqNotes(`Réapprovisionnement suite à alerte seuil bas (${alert.availableQty}/${alert.threshold})`);
    setFeedback(null);
  }

  function handleCreateTransferFromAlert(e: React.FormEvent) {
    e.preventDefault();
    if (!transferAlert) return;
    startTransition(async () => {
      const res = await createTransferAction({
        sourceWarehouseId: sourceWhId,
        destinationWarehouseId: transferAlert.warehouseId,
        items: [{ productId: transferAlert.productId, quantity: Number(reqQty) }],
        notes: reqNotes,
      });
      setFeedback({ status: res.ok ? "success" : "error", message: res.message });
      if (res.ok) {
        setTransferAlert(null);
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#173B32]">Alertes de stock bas</h1>
        <p className="mt-1 text-sm text-[#52635D]">
          Déclenchées automatiquement lorsque <strong>Disponible &le; Seuil configuré</strong> —
          unicité garantie sans doublon actif par produit et entrepôt.
        </p>
      </div>

      {feedback ? <FeedbackBanner status={feedback.status} message={feedback.message} /> : null}

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Card className="border-[#FECACA]">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-[#991B1B] font-medium">Critiques</p>
              <p className="text-2xl font-bold text-[#991B1B] tabular-nums">{criticalCount}</p>
            </div>
            <ShieldAlert className="h-6 w-6 text-[#DC2626]" />
          </CardContent>
        </Card>
        <Card className="border-[#FDE68A]">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-[#92400E] font-medium">Attention</p>
              <p className="text-2xl font-bold text-[#92400E] tabular-nums">{warningCount}</p>
            </div>
            <AlertTriangle className="h-6 w-6 text-[#D97706]" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-[#52635D]">Total ouvertes</p>
              <p className="text-2xl font-bold text-[#173B32] tabular-nums">{openAlerts.length}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="border-[#BFE0D0]">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-[#237A57] font-medium">Résolues</p>
              <p className="text-2xl font-bold text-[#237A57] tabular-nums">{resolvedCount}</p>
            </div>
            <CheckCircle2 className="h-6 w-6 text-[#237A57]" />
          </CardContent>
        </Card>
      </div>

      {/* Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {[
          { key: "open", label: `Ouvertes (${openAlerts.length})` },
          { key: "critical", label: `Critiques (${criticalCount})` },
          { key: "warning", label: `Attention (${warningCount})` },
          { key: "resolved", label: `Résolues (${resolvedCount})` },
          { key: "all", label: `Toutes (${alerts.length})` },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilter(tab.key as typeof filter)}
            className={cn(
              "rounded-full border px-3.5 py-1.5 text-xs font-semibold cursor-pointer transition-colors",
              filter === tab.key
                ? "border-[#173B32] bg-[#173B32] text-white"
                : "border-[#DCE4E0] bg-white text-[#394A44] hover:bg-[#EEF2F0]"
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {visibleAlerts.length === 0 ? (
        <EmptyState
          icon={CheckCircle2}
          title="Aucune alerte dans cette vue"
          description="Les niveaux de stock disponibles respectent actuellement les seuils configurés."
        />
      ) : (
        <>
          {/* Mobile Cards */}
          <div className="space-y-3 lg:hidden">
            {visibleAlerts.map((a) => (
              <Card key={a.id}>
                <CardContent className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Link
                        href={`/produits/${a.productId}`}
                        className="font-semibold text-sm text-[#173B32] hover:underline"
                      >
                        {a.productName}
                      </Link>
                      <p className="text-xs text-[#52635D]">
                        {a.warehouseName} • <span className="font-mono">{a.productSku}</span>
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <AlertLevelBadge level={a.alertLevel} />
                      <AlertStatusBadge status={a.status} />
                    </div>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5 rounded-lg bg-[#F5F7F6] p-2 text-center text-xs tabular-nums">
                    <div>
                      <p className="text-[10px] text-[#52635D]">Phys.</p>
                      <p className="font-semibold">{a.physicalQty}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-[#52635D]">Rés.</p>
                      <p className="font-semibold text-[#075985]">{a.reservedQty}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-[#52635D]">Dispo</p>
                      <p className="font-bold text-[#991B1B]">{a.availableQty}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-[#52635D]">Seuil</p>
                      <p className="font-semibold">{a.threshold}</p>
                    </div>
                  </div>
                  {a.status !== "resolved" ? (
                    <div className="flex gap-2 pt-1">
                      <Button
                        size="sm"
                        variant="emerald"
                        className="flex-1"
                        onClick={() => openReplenishModal(a)}
                      >
                        <ArrowLeftRight className="h-3.5 w-3.5" /> Réapprovisionner
                      </Button>
                      {a.status === "active" ? (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isPending}
                          onClick={() => handleAcknowledge(a.id)}
                        >
                          <Check className="h-3.5 w-3.5" /> Acquitter
                        </Button>
                      ) : null}
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Desktop Table */}
          <Card className="hidden lg:block overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Produit & SKU</TableHead>
                  <TableHead>Entrepôt</TableHead>
                  <TableHead className="text-right">Physique</TableHead>
                  <TableHead className="text-right">Réservé</TableHead>
                  <TableHead className="text-right">Disponible</TableHead>
                  <TableHead className="text-right">Seuil</TableHead>
                  <TableHead>Niveau</TableHead>
                  <TableHead>Statut</TableHead>
                  <TableHead className="text-right">Actions rapides</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleAlerts.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell>
                      <Link
                        href={`/produits/${a.productId}`}
                        className="font-semibold text-[#173B32] hover:underline block"
                      >
                        {a.productName}
                      </Link>
                      <span className="font-mono text-xs text-[#52635D]">{a.productSku}</span>
                    </TableCell>
                    <TableCell className="text-xs font-medium text-[#394A44]">
                      {a.warehouseName}
                      {a.inTransitQty > 0 ? (
                        <span className="block text-[11px] text-[#92400E]">
                          +{a.inTransitQty} en transit
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{a.physicalQty}</TableCell>
                    <TableCell className="text-right tabular-nums text-[#075985]">
                      {a.reservedQty}
                    </TableCell>
                    <TableCell className="text-right tabular-nums font-bold text-[#991B1B]">
                      {a.availableQty}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-xs text-[#52635D]">
                      {a.threshold}
                    </TableCell>
                    <TableCell>
                      <AlertLevelBadge level={a.alertLevel} />
                    </TableCell>
                    <TableCell>
                      <div className="space-y-0.5">
                        <AlertStatusBadge status={a.status} />
                        <p className="text-[10px] text-[#52635D]">
                          {formatDateTimeFr(a.triggeredAt)}
                        </p>
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      {a.status !== "resolved" ? (
                        <div className="inline-flex items-center gap-1.5">
                          {a.warehouseType === "commercial" ? (
                            <Button
                              size="sm"
                              variant="emerald"
                              onClick={() => openReplenishModal(a)}
                            >
                              <ArrowLeftRight className="h-3.5 w-3.5" /> Transfert
                            </Button>
                          ) : (
                            <Button asChild size="sm" variant="emerald">
                              <Link href={`/entrees?productId=${a.productId}`}>
                                Réceptionner
                              </Link>
                            </Button>
                          )}
                          {a.status === "active" ? (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={isPending}
                              onClick={() => handleAcknowledge(a.id)}
                            >
                              Acquitter
                            </Button>
                          ) : null}
                        </div>
                      ) : (
                        <span className="text-xs text-[#237A57] font-medium">Résolue</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </>
      )}

      {/* Modal Demande de Transfert Rapide depuis Alerte */}
      <Dialog open={Boolean(transferAlert)} onOpenChange={(o) => !o && setTransferAlert(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Demander un transfert de réapprovisionnement</DialogTitle>
            <DialogDescription>
              {transferAlert?.productName} ({transferAlert?.productSku}) vers{" "}
              {transferAlert?.warehouseName}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateTransferFromAlert} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="alt-src">Entrepôt source</Label>
              <SelectField
                id="alt-src"
                value={sourceWhId}
                onChange={(e) => setSourceWhId(e.target.value)}
              >
                {warehouses
                  .filter((w) => w.id !== transferAlert?.warehouseId)
                  .map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({w.code})
                    </option>
                  ))}
              </SelectField>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="alt-qty">Quantité demandée</Label>
              <Input
                id="alt-qty"
                type="number"
                min="1"
                required
                value={reqQty}
                onChange={(e) => setReqQty(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="alt-notes">Note</Label>
              <Input
                id="alt-notes"
                value={reqNotes}
                onChange={(e) => setReqNotes(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setTransferAlert(null)}>
                Annuler
              </Button>
              <Button type="submit" variant="emerald" disabled={isPending}>
                {isPending ? "Création..." : "Créer la demande de transfert"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
