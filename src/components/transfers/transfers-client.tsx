"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeftRight,
  Check,
  CheckCircle2,
  PackageCheck,
  Plus,
  RotateCcw,
  ShoppingBag,
  Trash2,
  Truck,
  XCircle,
} from "lucide-react";
import type {
  Order,
  Product,
  SessionUser,
  StockTransfer,
  TransferStatus,
  Warehouse,
} from "@/types/inventory";
import { cn, formatDateTimeFr, formatMad } from "@/lib/utils";
import {
  createAndConfirmOrderAction,
  createTransferAction,
  orderLifecycleAction,
  processOrderReturnAction,
  transitionTransferAction,
} from "@/app/actions/inventory";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectField } from "@/components/ui/native-select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { OrderStatusBadge, TransferStatusBadge } from "@/components/ui/status-badges";
import { EmptyState } from "@/components/ui/empty-state";
import { FeedbackBanner } from "@/components/ui/feedback-banner";
import { Badge } from "@/components/ui/badge";

const LIFECYCLE_STEPS: Array<{ key: TransferStatus; label: string }> = [
  { key: "requested", label: "Demandé" },
  { key: "approved", label: "Approuvé" },
  { key: "preparing", label: "Préparation" },
  { key: "dispatched", label: "Expédié / Transit" },
  { key: "received", label: "Reçu" },
];

export function TransfersClient({
  transfers,
  orders,
  products,
  warehouses,
  allWarehousesForTransfer,
  user,
  defaultProductId,
  defaultDestWarehouseId,
}: {
  transfers: StockTransfer[];
  orders: Order[];
  products: Product[];
  warehouses: Warehouse[];
  allWarehousesForTransfer: Warehouse[];
  user: SessionUser;
  defaultProductId?: string;
  defaultDestWarehouseId?: string;
}) {
  const router = useRouter();
  const [feedback, setFeedback] = React.useState<{
    status: "success" | "error";
    message: string;
  } | null>(null);
  const [isPending, startTransition] = React.useTransition();

  // Create Transfer Modal
  const [newTransferOpen, setNewTransferOpen] = React.useState(
    Boolean(defaultProductId || defaultDestWarehouseId)
  );
  const mainWh = allWarehousesForTransfer.find((w) => w.type === "main") ?? allWarehousesForTransfer[0];
  const [srcWhId, setSrcWhId] = React.useState(mainWh?.id ?? "");
  const [dstWhId, setDstWhId] = React.useState(
    defaultDestWarehouseId ||
      allWarehousesForTransfer.find((w) => w.id !== mainWh?.id)?.id ||
      ""
  );
  const [trfItems, setTrfItems] = React.useState<Array<{ productId: string; quantity: number }>>([
    { productId: defaultProductId || products[0]?.id || "", quantity: 10 },
  ]);
  const [trfNotes, setTrfNotes] = React.useState("");

  // Receive Transfer Modal (discrepancy check)
  const [receiveTarget, setReceiveTarget] = React.useState<StockTransfer | null>(null);
  const [receiveQtyMap, setReceiveQtyMap] = React.useState<Record<string, number>>({});
  const [receiveReasonMap, setReceiveReasonMap] = React.useState<Record<string, string>>({});
  const [receiveNotes, setReceiveNotes] = React.useState("");

  // Create Order Modal
  const [newOrderOpen, setNewOrderOpen] = React.useState(false);
  const [orderWhId, setOrderWhId] = React.useState(warehouses[0]?.id ?? "");
  const [customerName, setCustomerName] = React.useState("");
  const [customerPhone, setCustomerPhone] = React.useState("");
  const [orderProductId, setOrderProductId] = React.useState(products[0]?.id ?? "");
  const [orderQty, setOrderQty] = React.useState("2");

  // Order Return Modal
  const [returnOrder, setReturnOrder] = React.useState<Order | null>(null);
  const [returnProductId, setReturnProductId] = React.useState("");
  const [returnQty, setReturnQty] = React.useState("1");
  const [returnCondition, setReturnCondition] = React.useState<"intact" | "damaged" | "opened">(
    "damaged"
  );
  const [returnNotes, setReturnNotes] = React.useState("");

  function handleCreateTransfer(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await createTransferAction({
        sourceWarehouseId: srcWhId,
        destinationWarehouseId: dstWhId,
        items: trfItems,
        notes: trfNotes,
      });
      setFeedback({ status: res.ok ? "success" : "error", message: res.message });
      if (res.ok) {
        setNewTransferOpen(false);
        setTrfNotes("");
        router.refresh();
      }
    });
  }

  function handleQuickTransition(
    transferId: string,
    nextStatus: "approved" | "preparing" | "dispatched" | "cancelled"
  ) {
    setFeedback(null);
    startTransition(async () => {
      const res = await transitionTransferAction({ transferId, nextStatus });
      setFeedback({ status: res.ok ? "success" : "error", message: res.message });
      if (res.ok) router.refresh();
    });
  }

  function openReceiveModal(t: StockTransfer) {
    setReceiveTarget(t);
    const qtyMap: Record<string, number> = {};
    const reasonMap: Record<string, string> = {};
    for (const it of t.items) {
      qtyMap[it.productId] = it.dispatchedQty;
      reasonMap[it.productId] = "";
    }
    setReceiveQtyMap(qtyMap);
    setReceiveReasonMap(reasonMap);
    setReceiveNotes("");
    setFeedback(null);
  }

  function handleConfirmReceipt(e: React.FormEvent) {
    e.preventDefault();
    if (!receiveTarget) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await transitionTransferAction({
        transferId: receiveTarget.id,
        nextStatus: "received",
        items: receiveTarget.items.map((it) => ({
          productId: it.productId,
          quantity: receiveQtyMap[it.productId] ?? it.dispatchedQty,
          discrepancyReason: receiveReasonMap[it.productId] ?? "",
        })),
        discrepancyNotes: receiveNotes,
      });
      setFeedback({ status: res.ok ? "success" : "error", message: res.message });
      if (res.ok) {
        setReceiveTarget(null);
        router.refresh();
      }
    });
  }

  function handleCreateOrder(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await createAndConfirmOrderAction({
        warehouseId: orderWhId,
        customerName,
        customerPhone,
        items: [{ productId: orderProductId, quantity: Number(orderQty) }],
      });
      setFeedback({ status: res.ok ? "success" : "error", message: res.message });
      if (res.ok) {
        setNewOrderOpen(false);
        setCustomerName("");
        setCustomerPhone("");
        router.refresh();
      }
    });
  }

  function handleOrderAction(orderId: string, action: "deliver" | "cancel") {
    setFeedback(null);
    startTransition(async () => {
      const res = await orderLifecycleAction(orderId, action);
      setFeedback({ status: res.ok ? "success" : "error", message: res.message });
      router.refresh();
    });
  }

  function openReturnModal(order: Order) {
    setReturnOrder(order);
    setReturnProductId(order.items[0]?.productId ?? "");
    setReturnQty("1");
    setReturnCondition("damaged");
    setReturnNotes("");
  }

  function handleSubmitReturn(e: React.FormEvent) {
    e.preventDefault();
    if (!returnOrder) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await processOrderReturnAction({
        orderId: returnOrder.id,
        productId: returnProductId,
        quantity: Number(returnQty),
        condition: returnCondition,
        notes: returnNotes,
      });
      setFeedback({ status: res.ok ? "success" : "error", message: res.message });
      if (res.ok) {
        setReturnOrder(null);
        router.refresh();
      }
    });
  }

  const activeProducts = products.filter((p) => p.status === "active");

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#173B32]">
            Transferts & Commandes
          </h1>
          <p className="mt-1 text-sm text-[#52635D]">
            Cycle complet des transferts inter-entrepôts (En transit → Réception) et commandes
            commerciales isolées par entrepôt.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="emerald" onClick={() => setNewTransferOpen(true)}>
            <ArrowLeftRight className="h-4 w-4" /> Nouveau transfert
          </Button>
          <Button variant="outline" onClick={() => setNewOrderOpen(true)}>
            <ShoppingBag className="h-4 w-4" /> Nouvelle commande
          </Button>
        </div>
      </div>

      {feedback ? <FeedbackBanner status={feedback.status} message={feedback.message} /> : null}

      <Tabs defaultValue="transfers">
        <TabsList>
          <TabsTrigger value="transfers">Transferts ({transfers.length})</TabsTrigger>
          <TabsTrigger value="orders">Commandes & Retours ({orders.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="transfers" className="space-y-4">
          {transfers.length === 0 ? (
            <EmptyState
              icon={ArrowLeftRight}
              title="Aucun transfert enregistré"
              description="Créez une demande de transfert depuis le Dépôt principal vers un entrepôt commercial."
            />
          ) : (
            transfers.map((t) => {
              const stepIdx = LIFECYCLE_STEPS.findIndex((s) => s.key === t.status);
              const canApprove = user.role === "admin" && t.status === "requested";
              const canPrepare =
                t.status === "approved" &&
                (user.role === "admin" || user.assignedWarehouseIds.includes(t.sourceWarehouseId));
              const canDispatch =
                (t.status === "approved" || t.status === "preparing") &&
                (user.role === "admin" || user.assignedWarehouseIds.includes(t.sourceWarehouseId));
              const canReceive =
                t.status === "dispatched" &&
                (user.role === "admin" ||
                  user.assignedWarehouseIds.includes(t.destinationWarehouseId));
              const canCancel =
                (t.status === "requested" || t.status === "approved" || t.status === "preparing") &&
                user.role === "admin";

              return (
                <Card key={t.id}>
                  <CardHeader className="flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <CardTitle className="font-mono">{t.transferNumber}</CardTitle>
                        <TransferStatusBadge status={t.status} />
                        {t.hasDiscrepancy ? (
                          <Badge variant="warning">Écart signalé à la réception</Badge>
                        ) : null}
                      </div>
                      <CardDescription className="mt-1">
                        <strong>{t.sourceWarehouseName}</strong> →{" "}
                        <strong>{t.destinationWarehouseName}</strong> • Demandé par{" "}
                        {t.requestedByName} le {formatDateTimeFr(t.requestedAt)}
                      </CardDescription>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {canApprove ? (
                        <Button
                          size="sm"
                          variant="default"
                          disabled={isPending}
                          onClick={() => handleQuickTransition(t.id, "approved")}
                        >
                          <Check className="h-3.5 w-3.5" /> Approuver
                        </Button>
                      ) : null}
                      {canPrepare ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={isPending}
                          onClick={() => handleQuickTransition(t.id, "preparing")}
                        >
                          Préparer
                        </Button>
                      ) : null}
                      {canDispatch ? (
                        <Button
                          size="sm"
                          variant="emerald"
                          disabled={isPending}
                          onClick={() => handleQuickTransition(t.id, "dispatched")}
                        >
                          <Truck className="h-3.5 w-3.5" /> Expédier (En transit)
                        </Button>
                      ) : null}
                      {canReceive ? (
                        <Button
                          size="sm"
                          variant="emerald"
                          disabled={isPending}
                          onClick={() => openReceiveModal(t)}
                        >
                          <PackageCheck className="h-3.5 w-3.5" /> Confirmer réception
                        </Button>
                      ) : null}
                      {canCancel ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={isPending}
                          onClick={() => handleQuickTransition(t.id, "cancelled")}
                        >
                          <XCircle className="h-3.5 w-3.5 text-[#B91C1C]" />
                        </Button>
                      ) : null}
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-4">
                    {/* Visual 5-step pipeline */}
                    {t.status !== "cancelled" ? (
                      <div className="grid grid-cols-5 gap-1.5">
                        {LIFECYCLE_STEPS.map((st, idx) => {
                          const completed = stepIdx >= idx;
                          return (
                            <div key={st.key} className="space-y-1">
                              <div
                                className={cn(
                                  "h-1.5 rounded-full transition-colors",
                                  completed ? "bg-[#237A57]" : "bg-[#E4ECE8]"
                                )}
                              />
                              <p
                                className={cn(
                                  "text-[10px] sm:text-[11px] font-medium truncate",
                                  completed ? "text-[#173B32]" : "text-[#7A8B85]"
                                )}
                              >
                                {st.label}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    ) : null}

                    {/* Items */}
                    <div className="rounded-xl border border-[#EEF2F0] divide-y divide-[#EEF2F0]">
                      {t.items.map((it) => (
                        <div
                          key={it.id}
                          className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs"
                        >
                          <div>
                            <span className="font-semibold text-[#173B32]">{it.productName}</span>
                            <span className="ml-2 font-mono text-[#52635D]">{it.productSku}</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-4 tabular-nums">
                            <span>Demandé : {it.requestedQty}</span>
                            {it.dispatchedQty > 0 ? (
                              <span className="text-[#075985] font-semibold">
                                Expédié : {it.dispatchedQty}
                              </span>
                            ) : null}
                            {t.status === "received" ? (
                              <span className="text-[#237A57] font-bold">
                                Reçu : {it.receivedQty}
                              </span>
                            ) : null}
                            {it.discrepancyQty !== 0 ? (
                              <span className="font-bold text-[#B91C1C]">
                                Écart : −{it.discrepancyQty} ({it.discrepancyReason ?? "Signalé"})
                              </span>
                            ) : null}
                          </div>
                        </div>
                      ))}
                    </div>

                    {t.notes ? (
                      <p className="text-xs text-[#52635D]">Note : {t.notes}</p>
                    ) : null}
                  </CardContent>
                </Card>
              );
            })
          )}
        </TabsContent>

        <TabsContent value="orders" className="space-y-4">
          <div className="rounded-xl border border-[#BFE0D0] bg-[#E8F3EE] px-4 py-3 text-xs text-[#173B32]">
            <strong>Règles ventes commerciales :</strong> Un commercial ne peut vendre et réserver du
            stock que depuis son propre entrepôt (jamais depuis le Dépôt principal). Les prix
            unitaires sont figés à la création ; les retours endommagés ou ouverts partent en
            quarantaine.
          </div>

          {orders.length === 0 ? (
            <EmptyState
              icon={ShoppingBag}
              title="Aucune commande sur vos entrepôts"
              description="Créez une commande pour tester la réservation, livraison, annulation ou retour."
            />
          ) : (
            orders.map((ord) => (
              <Card key={ord.id}>
                <CardHeader className="flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <CardTitle className="font-mono">{ord.orderNumber}</CardTitle>
                      <OrderStatusBadge status={ord.status} />
                      <Badge variant="neutral">{ord.warehouseName}</Badge>
                    </div>
                    <CardDescription className="mt-1">
                      Client : <strong>{ord.customerName}</strong> • Total figé :{" "}
                      <strong>{formatMad(ord.totalAmountMad)}</strong> •{" "}
                      {formatDateTimeFr(ord.createdAt)}
                    </CardDescription>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {ord.status === "confirmed" ? (
                      <>
                        <Button
                          size="sm"
                          variant="emerald"
                          disabled={isPending}
                          onClick={() => handleOrderAction(ord.id, "deliver")}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Livrer (Déduire physique)
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isPending}
                          onClick={() => handleOrderAction(ord.id, "cancel")}
                        >
                          Annuler (Libérer réserve)
                        </Button>
                      </>
                    ) : null}
                    {ord.status === "delivered" || ord.status === "returned" ? (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isPending}
                        onClick={() => openReturnModal(ord)}
                      >
                        <RotateCcw className="h-3.5 w-3.5" /> Enregistrer un retour
                      </Button>
                    ) : null}
                  </div>
                </CardHeader>
                <CardContent className="pt-3">
                  <div className="rounded-xl border border-[#EEF2F0] divide-y divide-[#EEF2F0]">
                    {ord.items.map((it) => (
                      <div
                        key={it.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs"
                      >
                        <div>
                          <span className="font-semibold text-[#173B32]">{it.productName}</span>
                          <span className="ml-2 font-mono text-[#52635D]">{it.productSku}</span>
                        </div>
                        <div className="tabular-nums text-[#394A44]">
                          {it.quantity} × {formatMad(it.unitPriceMad)} ={" "}
                          <strong className="text-[#173B32]">{formatMad(it.lineTotalMad)}</strong>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>
      </Tabs>

      {/* Modal Nouveau Transfert */}
      <Dialog open={newTransferOpen} onOpenChange={setNewTransferOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Nouvelle demande de transfert</DialogTitle>
            <DialogDescription>
              Le stock ne quittera la source qu&apos;au moment de l&apos;expédition (statut En
              transit).
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateTransfer} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="trf-src">Entrepôt source</Label>
                <SelectField
                  id="trf-src"
                  value={srcWhId}
                  onChange={(e) => setSrcWhId(e.target.value)}
                >
                  {allWarehousesForTransfer.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </SelectField>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="trf-dst">Entrepôt destination</Label>
                <SelectField
                  id="trf-dst"
                  value={dstWhId}
                  onChange={(e) => setDstWhId(e.target.value)}
                >
                  {allWarehousesForTransfer
                    .filter((w) => w.id !== srcWhId)
                    .map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                </SelectField>
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-[#DCE4E0] bg-[#F5F7F6] p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#173B32]">Produits à transférer</span>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    setTrfItems((prev) => [
                      ...prev,
                      { productId: activeProducts[0]?.id ?? "", quantity: 5 },
                    ])
                  }
                >
                  <Plus className="h-3.5 w-3.5" /> Ligne
                </Button>
              </div>
              {trfItems.map((row, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <SelectField
                    value={row.productId}
                    onChange={(e) =>
                      setTrfItems((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, productId: e.target.value } : r))
                      )
                    }
                  >
                    {activeProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.sku})
                      </option>
                    ))}
                  </SelectField>
                  <Input
                    type="number"
                    min="1"
                    className="w-24"
                    value={row.quantity}
                    onChange={(e) =>
                      setTrfItems((prev) =>
                        prev.map((r, i) =>
                          i === idx ? { ...r, quantity: Number(e.target.value) || 1 } : r
                        )
                      )
                    }
                  />
                  {trfItems.length > 1 ? (
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      onClick={() => setTrfItems((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      <Trash2 className="h-4 w-4 text-[#B91C1C]" />
                    </Button>
                  ) : null}
                </div>
              ))}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="trf-notes">Notes logistiques</Label>
              <Input
                id="trf-notes"
                value={trfNotes}
                onChange={(e) => setTrfNotes(e.target.value)}
                placeholder="Réassort hebdomadaire..."
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setNewTransferOpen(false)}>
                Annuler
              </Button>
              <Button type="submit" variant="emerald" disabled={isPending}>
                {isPending ? "Envoi..." : "Créer la demande"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Confirmation Réception Transfert avec Contrôle d'Écart */}
      <Dialog open={Boolean(receiveTarget)} onOpenChange={(o) => !o && setReceiveTarget(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Confirmer la réception — {receiveTarget?.transferNumber}</DialogTitle>
            <DialogDescription>
              Saisissez les quantités réellement reçues à {receiveTarget?.destinationWarehouseName}.
              Tout écart avec la quantité expédiée doit être explicitement justifié (aucun
              ajustement silencieux).
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleConfirmReceipt} className="space-y-4">
            {receiveTarget?.items.map((it) => {
              const rec = receiveQtyMap[it.productId] ?? it.dispatchedQty;
              const diff = it.dispatchedQty - rec;
              return (
                <div
                  key={it.id}
                  className="rounded-xl border border-[#DCE4E0] bg-[#F5F7F6] p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#173B32]">
                      {it.productName} ({it.productSku})
                    </span>
                    <span className="font-mono text-[#075985]">Expédié : {it.dispatchedQty}</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <Label>Quantité reçue</Label>
                      <Input
                        type="number"
                        min="0"
                        max={it.dispatchedQty}
                        required
                        value={rec}
                        onChange={(e) =>
                          setReceiveQtyMap((prev) => ({
                            ...prev,
                            [it.productId]: Number(e.target.value),
                          }))
                        }
                      />
                    </div>
                    {diff !== 0 ? (
                      <div>
                        <Label className="text-[#991B1B]">
                          Motif de l&apos;écart (−{diff}) *
                        </Label>
                        <Input
                          required
                          value={receiveReasonMap[it.productId] ?? ""}
                          onChange={(e) =>
                            setReceiveReasonMap((prev) => ({
                              ...prev,
                              [it.productId]: e.target.value,
                            }))
                          }
                          placeholder="Colis manquant / flacon cassé"
                        />
                      </div>
                    ) : (
                      <div className="flex items-end pb-2 text-xs text-[#237A57] font-medium">
                        <CheckCircle2 className="h-4 w-4 mr-1" /> Conforme à l&apos;expédition
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            <div className="space-y-1.5">
              <Label htmlFor="rec-notes">Notes de réception</Label>
              <Input
                id="rec-notes"
                value={receiveNotes}
                onChange={(e) => setReceiveNotes(e.target.value)}
                placeholder="Commentaire du réceptionnaire..."
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setReceiveTarget(null)}>
                Annuler
              </Button>
              <Button type="submit" variant="emerald" disabled={isPending}>
                {isPending ? "Validation..." : "Valider la réception"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Nouvelle Commande Commerciale */}
      <Dialog open={newOrderOpen} onOpenChange={setNewOrderOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nouvelle commande commerciale</DialogTitle>
            <DialogDescription>
              Réserve immédiatement le stock sur l&apos;entrepôt commercial sélectionné et fige le
              prix unitaire MAD.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateOrder} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="ord-wh">Entrepôt de vente *</Label>
              <SelectField
                id="ord-wh"
                value={orderWhId}
                onChange={(e) => setOrderWhId(e.target.value)}
              >
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({w.code})
                  </option>
                ))}
              </SelectField>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="ord-cust">Nom du client *</Label>
                <Input
                  id="ord-cust"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Salon Yasmina Casablanca"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ord-phone">Téléphone</Label>
                <Input
                  id="ord-phone"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="+212 6 ..."
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2 space-y-1.5">
                <Label htmlFor="ord-prod">Produit / Pack</Label>
                <SelectField
                  id="ord-prod"
                  value={orderProductId}
                  onChange={(e) => setOrderProductId(e.target.value)}
                >
                  {activeProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — {formatMad(p.sellingPriceMad)}
                    </option>
                  ))}
                </SelectField>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ord-qty">Quantité</Label>
                <Input
                  id="ord-qty"
                  type="number"
                  min="1"
                  required
                  value={orderQty}
                  onChange={(e) => setOrderQty(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setNewOrderOpen(false)}>
                Annuler
              </Button>
              <Button type="submit" variant="emerald" disabled={isPending}>
                {isPending ? "Réservation..." : "Confirmer & Réserver"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Retour Client lié à une Commande */}
      <Dialog open={Boolean(returnOrder)} onOpenChange={(o) => !o && setReturnOrder(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Retour client — {returnOrder?.orderNumber}</DialogTitle>
            <DialogDescription>
              Règle métier : tout produit endommagé ou ouvert est placé en quarantaine et ne rejoint
              jamais le stock vendable.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmitReturn} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="ret-prod">Article de la commande</Label>
              <SelectField
                id="ret-prod"
                value={returnProductId}
                onChange={(e) => setReturnProductId(e.target.value)}
              >
                {returnOrder?.items.map((it) => (
                  <option key={it.id} value={it.productId}>
                    {it.productName} (commandé : {it.quantity})
                  </option>
                ))}
              </SelectField>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="ret-qty">Quantité retournée</Label>
                <Input
                  id="ret-qty"
                  type="number"
                  min="1"
                  required
                  value={returnQty}
                  onChange={(e) => setReturnQty(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ret-cond">État après contrôle</Label>
                <SelectField
                  id="ret-cond"
                  value={returnCondition}
                  onChange={(e) =>
                    setReturnCondition(e.target.value as "intact" | "damaged" | "opened")
                  }
                >
                  <option value="intact">Intact (scellé → stock vendable)</option>
                  <option value="damaged">Endommagé (→ quarantaine)</option>
                  <option value="opened">Ouvert / descellé (→ quarantaine)</option>
                </SelectField>
              </div>
            </div>
            {returnCondition !== "intact" ? (
              <div className="flex items-start gap-2 rounded-lg border border-[#FDE68A] bg-[#FEF3C7] p-3 text-xs text-[#92400E]">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  Ce retour sera comptabilisé en <strong>Quarantaine</strong> et restera exclu du
                  stock disponible à la vente.
                </span>
              </div>
            ) : null}
            <div className="space-y-1.5">
              <Label htmlFor="ret-notes">Notes d&apos;inspection</Label>
              <Input
                id="ret-notes"
                value={returnNotes}
                onChange={(e) => setReturnNotes(e.target.value)}
                placeholder="Motif du retour..."
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setReturnOrder(null)}>
                Annuler
              </Button>
              <Button type="submit" variant="emerald" disabled={isPending}>
                {isPending ? "Enregistrement..." : "Valider le retour"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
