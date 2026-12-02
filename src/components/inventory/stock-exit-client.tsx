"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeftRight, ArrowUpFromLine, Lock, ShieldAlert } from "lucide-react";
import type { Product, StockLevel, UserRole, Warehouse } from "@/types/inventory";
import { stockExitAction } from "@/app/actions/inventory";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectField } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FeedbackBanner } from "@/components/ui/feedback-banner";

const EXIT_REASONS = [
  "Commande client",
  "Expédition transfert",
  "Marchandise endommagée",
  "Ajustement d'inventaire",
  "Autre",
] as const;

export function StockExitClient({
  products,
  warehouses,
  levels,
  userRole,
  defaultProductId,
}: {
  products: Product[];
  warehouses: Warehouse[];
  levels: StockLevel[];
  userRole: UserRole;
  defaultProductId?: string;
}) {
  const router = useRouter();
  const [productId, setProductId] = React.useState(defaultProductId || products[0]?.id || "");
  const [warehouseId, setWarehouseId] = React.useState(warehouses[0]?.id || "");
  const [quantity, setQuantity] = React.useState("1");
  const [reason, setReason] = React.useState<(typeof EXIT_REASONS)[number]>("Marchandise endommagée");
  const [referenceCode, setReferenceCode] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    status: "success" | "error";
    message: string;
  } | null>(null);
  const [isPending, startTransition] = React.useTransition();

  const canPerformExit = userRole === "admin" || userRole === "warehouse";
  const selectedProduct = products.find((p) => p.id === productId);
  const selectedWarehouse = warehouses.find((w) => w.id === warehouseId);
  const currentLevel = levels.find(
    (l) => l.productId === productId && l.warehouseId === warehouseId
  );

  const physical = currentLevel?.physicalQty ?? 0;
  const reserved = currentLevel?.reservedQty ?? 0;
  const available = currentLevel?.availableQty ?? 0;
  const qtyNum = Math.max(0, Number(quantity) || 0);
  const isTransferReason = reason === "Expédition transfert";
  const exceedsAvailable = qtyNum > available;

  function handleOpenSummary(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    if (isTransferReason) {
      setFeedback({
        status: "error",
        message:
          "Les expéditions de transfert doivent obligatoirement passer par le module Transferts afin de tracer le stock en transit.",
      });
      return;
    }
    if (!productId || !warehouseId || qtyNum <= 0) {
      setFeedback({ status: "error", message: "Quantité invalide." });
      return;
    }
    if (exceedsAvailable) {
      setFeedback({
        status: "error",
        message: `Stock disponible insuffisant (${available} u. disponibles). Le stock réservé (${reserved} u.) ne peut pas être consommé.`,
      });
      return;
    }
    setConfirmOpen(true);
  }

  function handleCommit() {
    startTransition(async () => {
      const res = await stockExitAction({
        productId,
        warehouseId,
        quantity: qtyNum,
        reason,
        referenceCode,
        notes,
      });
      setConfirmOpen(false);
      setFeedback({ status: res.ok ? "success" : "error", message: res.message });
      if (res.ok) {
        setReferenceCode("");
        setNotes("");
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#173B32]">Sorties de stock</h1>
        <p className="mt-1 text-sm text-[#52635D]">
          Validation atomique côté serveur : le stock disponible ne peut jamais devenir négatif et
          le stock réservé est strictement protégé.
        </p>
      </div>

      {!canPerformExit ? (
        <FeedbackBanner
          status="error"
          message="Votre profil Commercial gère ses ventes via le flux Commande (réservation -> livraison) et ne peut pas effectuer de sortie manuelle sur dépôt."
        />
      ) : null}

      {feedback ? <FeedbackBanner status={feedback.status} message={feedback.message} /> : null}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Enregistrer une sortie</CardTitle>
            <CardDescription>
              Disponible = Physique − Réservé. Aucun dépassement autorisé.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleOpenSummary} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="exit-product">Produit *</Label>
                <SelectField
                  id="exit-product"
                  value={productId}
                  onChange={(e) => setProductId(e.target.value)}
                  disabled={!canPerformExit}
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — {p.sku} ({p.formatVolume})
                    </option>
                  ))}
                </SelectField>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="exit-warehouse">Entrepôt source *</Label>
                  <SelectField
                    id="exit-warehouse"
                    value={warehouseId}
                    onChange={(e) => setWarehouseId(e.target.value)}
                    disabled={!canPerformExit}
                  >
                    {warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} ({w.code})
                      </option>
                    ))}
                  </SelectField>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="exit-qty">Quantité à sortir *</Label>
                  <Input
                    id="exit-qty"
                    type="number"
                    min="1"
                    required
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    disabled={!canPerformExit}
                  />
                  {exceedsAvailable ? (
                    <p className="text-xs font-medium text-[#B91C1C]">
                      Dépasse le disponible ({available} u.).
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="exit-reason">Motif *</Label>
                  <SelectField
                    id="exit-reason"
                    value={reason}
                    onChange={(e) => setReason(e.target.value as (typeof EXIT_REASONS)[number])}
                    disabled={!canPerformExit}
                  >
                    {EXIT_REASONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </SelectField>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="exit-ref">Référence / Document</Label>
                  <Input
                    id="exit-ref"
                    value={referenceCode}
                    onChange={(e) => setReferenceCode(e.target.value)}
                    placeholder="PV-CAS-042 / CMD-..."
                    disabled={!canPerformExit}
                  />
                </div>
              </div>

              {isTransferReason ? (
                <div className="rounded-xl border border-[#BAE6FD] bg-[#E0F2FE] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5 text-xs text-[#075985]">
                    <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>
                      Un transfert vers un entrepôt commercial ne doit jamais être traité comme une
                      sortie manuelle ordinaire. Utilisez le workflow dédié pour suivre le stock{" "}
                      <strong>En transit</strong> et la réception.
                    </span>
                  </div>
                  <Button asChild size="sm" variant="default" className="shrink-0">
                    <Link href={`/transferts?productId=${productId}`}>
                      <ArrowLeftRight className="h-3.5 w-3.5" /> Aller aux Transferts
                    </Link>
                  </Button>
                </div>
              ) : null}

              <div className="space-y-1.5">
                <Label htmlFor="exit-notes">Notes</Label>
                <Textarea
                  id="exit-notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Justification détaillée de la sortie..."
                  disabled={!canPerformExit}
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button asChild type="button" variant="outline">
                  <Link href="/mouvements">Journal des mouvements</Link>
                </Button>
                <Button
                  type="submit"
                  variant="destructive"
                  disabled={!canPerformExit || isPending || isTransferReason || exceedsAvailable}
                >
                  <ArrowUpFromLine className="h-4 w-4" />
                  Vérifier et sortir
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Safeguard Card */}
        <Card>
          <CardHeader>
            <CardTitle>Contrôle de disponibilité</CardTitle>
            <CardDescription>{selectedWarehouse?.name ?? "—"}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="font-semibold text-[#173B32]">{selectedProduct?.name ?? "—"}</p>
            <div className="space-y-2 rounded-xl bg-[#F5F7F6] p-3 text-xs tabular-nums">
              <div className="flex justify-between">
                <span className="text-[#52635D]">Stock physique</span>
                <span className="font-semibold">{physical} u.</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="inline-flex items-center gap-1 text-[#075985]">
                  <Lock className="h-3 w-3" /> Réservé (protégé)
                </span>
                <span className="font-semibold text-[#075985]">{reserved} u.</span>
              </div>
              <div className="border-t border-[#DCE4E0] pt-2 flex justify-between">
                <span className="font-semibold text-[#173B32]">Disponible max</span>
                <span className="font-bold text-[#237A57]">{available} u.</span>
              </div>
            </div>
            <p className="text-[11px] text-[#52635D] leading-relaxed">
              Une transaction atomique côté base de données re-vérifie ce solde au moment du commit
              afin d&apos;empêcher toute concurrence négative.
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Confirmation Summary */}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirmer la sortie de stock</DialogTitle>
            <DialogDescription>
              Cette opération déduira le stock physique de manière irréversible (contre-passation
              requise en cas d&apos;erreur).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2.5 rounded-xl border border-[#DCE4E0] bg-[#F5F7F6] p-4 text-sm tabular-nums">
            <div className="flex justify-between">
              <span className="text-[#52635D]">Produit</span>
              <span className="font-semibold">{selectedProduct?.name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#52635D]">Entrepôt source</span>
              <span className="font-semibold">{selectedWarehouse?.name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#52635D]">Quantité sortie</span>
              <span className="font-bold text-[#B91C1C]">−{qtyNum} u.</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#52635D]">Disponible après sortie</span>
              <span className="font-bold text-[#173B32]">{available - qtyNum} u.</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#52635D]">Motif</span>
              <span>{reason}</span>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirmOpen(false)}>
              Annuler
            </Button>
            <Button type="button" variant="destructive" onClick={handleCommit} disabled={isPending}>
              {isPending ? "Exécution..." : "Confirmer la sortie"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
