"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDownToLine, CheckCircle2, ShieldAlert } from "lucide-react";
import type { Product, StockLevel, UserRole, Warehouse } from "@/types/inventory";
import { stockEntryAction } from "@/app/actions/inventory";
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

const ENTRY_REASONS = [
  "Réception fournisseur",
  "Retour client (après contrôle)",
  "Ajustement d'inventaire",
  "Autre",
] as const;

export function StockEntryClient({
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
  const [quantity, setQuantity] = React.useState("10");
  const [reason, setReason] = React.useState<(typeof ENTRY_REASONS)[number]>("Réception fournisseur");
  const [isDamagedQuarantine, setIsDamagedQuarantine] = React.useState(false);
  const [referenceCode, setReferenceCode] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    status: "success" | "error";
    message: string;
  } | null>(null);
  const [isPending, startTransition] = React.useTransition();

  const canPerformEntry = userRole === "admin" || userRole === "warehouse";
  const selectedProduct = products.find((p) => p.id === productId);
  const selectedWarehouse = warehouses.find((w) => w.id === warehouseId);
  const currentLevel = levels.find(
    (l) => l.productId === productId && l.warehouseId === warehouseId
  );

  const qtyNum = Math.max(0, Number(quantity) || 0);

  function handleOpenSummary(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    if (!productId || !warehouseId || qtyNum <= 0) {
      setFeedback({ status: "error", message: "Veuillez renseigner un produit, un entrepôt et une quantité valide (> 0)." });
      return;
    }
    setConfirmOpen(true);
  }

  function handleCommit() {
    startTransition(async () => {
      const res = await stockEntryAction({
        productId,
        warehouseId,
        quantity: qtyNum,
        reason,
        isDamagedQuarantine,
        referenceCode,
        notes,
      });
      setConfirmOpen(false);
      setFeedback({ status: res.ok ? "success" : "error", message: res.message });
      if (res.ok) {
        setReferenceCode("");
        setNotes("");
        setIsDamagedQuarantine(false);
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#173B32]">Entrées de stock</h1>
        <p className="mt-1 text-sm text-[#52635D]">
          Enregistrez une réception fournisseur, un retour contrôlé ou un ajustement avec
          journalisation immuable.
        </p>
      </div>

      {!canPerformEntry ? (
        <FeedbackBanner
          status="error"
          message="Votre rôle Commercial ne permet pas d'effectuer d'entrées de stock manuelles sur les dépôts. Utilisez les transferts ou retours sur commande."
        />
      ) : null}

      {feedback ? <FeedbackBanner status={feedback.status} message={feedback.message} /> : null}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Nouvelle entrée de stock</CardTitle>
            <CardDescription>
              Toute confirmation crée une écriture immuable associée à votre compte.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleOpenSummary} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="entry-product">Produit *</Label>
                <SelectField
                  id="entry-product"
                  value={productId}
                  onChange={(e) => setProductId(e.target.value)}
                  disabled={!canPerformEntry}
                >
                  {products
                    .filter((p) => p.status !== "archived")
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} — {p.sku} ({p.formatVolume})
                      </option>
                    ))}
                </SelectField>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="entry-warehouse">Entrepôt de destination *</Label>
                  <SelectField
                    id="entry-warehouse"
                    value={warehouseId}
                    onChange={(e) => setWarehouseId(e.target.value)}
                    disabled={!canPerformEntry}
                  >
                    {warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} ({w.code})
                      </option>
                    ))}
                  </SelectField>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="entry-qty">Quantité *</Label>
                  <Input
                    id="entry-qty"
                    type="number"
                    min="1"
                    required
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    disabled={!canPerformEntry}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="entry-reason">Motif *</Label>
                  <SelectField
                    id="entry-reason"
                    value={reason}
                    onChange={(e) => {
                      const val = e.target.value as (typeof ENTRY_REASONS)[number];
                      setReason(val);
                      if (val !== "Retour client (après contrôle)") {
                        setIsDamagedQuarantine(false);
                      }
                    }}
                    disabled={!canPerformEntry}
                  >
                    {ENTRY_REASONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </SelectField>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="entry-ref">N° document / Bon de livraison</Label>
                  <Input
                    id="entry-ref"
                    value={referenceCode}
                    onChange={(e) => setReferenceCode(e.target.value)}
                    placeholder="BL-IMP-2026-092"
                    disabled={!canPerformEntry}
                  />
                </div>
              </div>

              <div className="rounded-xl border border-[#FDE68A] bg-[#FEF9E7] p-3.5">
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isDamagedQuarantine}
                    onChange={(e) => setIsDamagedQuarantine(e.target.checked)}
                    disabled={!canPerformEntry}
                    className="mt-0.5 h-4 w-4 rounded border-[#D97706] accent-[#D97706]"
                  />
                  <span className="text-xs text-[#92400E] leading-relaxed">
                    <strong>Produit endommagé ou ouvert (Quarantaine)</strong> — Ne pas ajouter au
                    stock vendable. L&apos;article sera isolé en statut quarantaine hors stock
                    disponible.
                  </span>
                </label>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="entry-notes">Notes d&apos;inspection</Label>
                <Textarea
                  id="entry-notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Observations sur l'état du colis, n° de lot..."
                  disabled={!canPerformEntry}
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button asChild type="button" variant="outline">
                  <Link href="/mouvements">Voir l&apos;historique</Link>
                </Button>
                <Button type="submit" variant="emerald" disabled={!canPerformEntry || isPending}>
                  <ArrowDownToLine className="h-4 w-4" />
                  Vérifier et confirmer
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Context Card */}
        <Card>
          <CardHeader>
            <CardTitle>État actuel ciblé</CardTitle>
            <CardDescription>{selectedWarehouse?.name ?? "—"}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="font-semibold text-[#173B32]">{selectedProduct?.name ?? "—"}</p>
            <p className="font-mono text-xs text-[#52635D]">{selectedProduct?.sku ?? "—"}</p>

            <div className="space-y-2 rounded-xl bg-[#F5F7F6] p-3 text-xs tabular-nums">
              <div className="flex justify-between">
                <span className="text-[#52635D]">Physique actuel</span>
                <span className="font-semibold">{currentLevel?.physicalQty ?? 0} u.</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#52635D]">Réservé actuel</span>
                <span className="font-semibold text-[#075985]">
                  {currentLevel?.reservedQty ?? 0} u.
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#52635D]">Disponible actuel</span>
                <span className="font-bold text-[#237A57]">
                  {currentLevel?.availableQty ?? 0} u.
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#52635D]">Quarantaine actuelle</span>
                <span className="font-semibold text-[#991B1B]">
                  {currentLevel?.damagedQuarantineQty ?? 0} u.
                </span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Confirmation Dialog */}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirmer l&apos;entrée de stock</DialogTitle>
            <DialogDescription>
              Vérifiez le récapitulatif avant de créer le mouvement immuable.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 rounded-xl border border-[#DCE4E0] bg-[#F5F7F6] p-4 text-sm">
            <div className="flex justify-between">
              <span className="text-[#52635D]">Produit</span>
              <span className="font-semibold text-[#173B32]">
                {selectedProduct?.name} ({selectedProduct?.sku})
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#52635D]">Destination</span>
              <span className="font-semibold">{selectedWarehouse?.name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#52635D]">Quantité ajoutée</span>
              <span className="font-bold text-[#237A57] tabular-nums">+{qtyNum} unités</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#52635D]">Affectation</span>
              <span className="font-semibold">
                {isDamagedQuarantine ? (
                  <span className="inline-flex items-center gap-1 text-[#991B1B]">
                    <ShieldAlert className="h-3.5 w-3.5" /> Quarantaine (non vendable)
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[#237A57]">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Stock vendable
                  </span>
                )}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#52635D]">Motif</span>
              <span>{reason}</span>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirmOpen(false)}>
              Modifier
            </Button>
            <Button type="button" variant="emerald" onClick={handleCommit} disabled={isPending}>
              {isPending ? "Validation..." : "Valider définitivement"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
