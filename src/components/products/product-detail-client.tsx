"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowUpFromLine,
  Boxes,
  History,
  Layers,
  Lock,
  Save,
  Warehouse as WarehouseIcon,
} from "lucide-react";
import type {
  Product,
  StockLevel,
  StockMovement,
  UserRole,
  Warehouse,
} from "@/types/inventory";
import { formatDateTimeFr, formatMad, formatNumber } from "@/lib/utils";
import { assembleBundleAction, updateThresholdAction } from "@/app/actions/inventory";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  MovementTypeBadge,
  ProductStatusBadge,
  ProductTypeBadge,
  StockStatusBadge,
} from "@/components/ui/status-badges";
import { EmptyState } from "@/components/ui/empty-state";
import { FeedbackBanner } from "@/components/ui/feedback-banner";

export function ProductDetailClient({
  product,
  levels,
  movements,
  componentLevels,
  warehouses,
  userRole,
  allProductsForSwitcher,
}: {
  product: Product;
  levels: StockLevel[];
  movements: StockMovement[];
  componentLevels: StockLevel[];
  warehouses: Warehouse[];
  userRole: UserRole;
  allProductsForSwitcher?: Array<{ id: string; name: string; sku: string }>;
}) {
  const router = useRouter();
  const [thresholds, setThresholds] = React.useState<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    for (const lvl of levels) {
      map[lvl.warehouseId] = lvl.lowStockThreshold;
    }
    return map;
  });
  const [feedback, setFeedback] = React.useState<{
    status: "success" | "error";
    message: string;
  } | null>(null);
  const [isPending, startTransition] = React.useTransition();

  // Bundle Assembly modal
  const [assembleOpen, setAssembleOpen] = React.useState(false);
  const [assembleWhId, setAssembleWhId] = React.useState(warehouses[0]?.id ?? "");
  const [assembleQty, setAssembleQty] = React.useState("5");
  const [assembleRef, setAssembleRef] = React.useState("");
  const [assembleNotes, setAssembleNotes] = React.useState("");

  const totalPhysical = levels.reduce((s, l) => s + l.physicalQty, 0);
  const totalReserved = levels.reduce((s, l) => s + l.reservedQty, 0);
  const totalAvailable = levels.reduce((s, l) => s + l.availableQty, 0);
  const totalInTransit = levels.reduce((s, l) => s + l.inTransitQty, 0);
  const totalQuarantine = levels.reduce((s, l) => s + l.damagedQuarantineQty, 0);

  const canEditStock = userRole === "admin" || userRole === "warehouse";

  function handleSaveThreshold(warehouseId: string) {
    setFeedback(null);
    const val = thresholds[warehouseId] ?? 10;
    startTransition(async () => {
      const res = await updateThresholdAction({
        productId: product.id,
        warehouseId,
        threshold: val,
      });
      setFeedback({ status: res.ok ? "success" : "error", message: res.message });
      if (res.ok) router.refresh();
    });
  }

  function handleAssembleBundle(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await assembleBundleAction({
        bundleProductId: product.id,
        warehouseId: assembleWhId,
        quantity: Number(assembleQty),
        referenceCode: assembleRef,
        notes: assembleNotes,
      });
      setFeedback({ status: res.ok ? "success" : "error", message: res.message });
      if (res.ok) {
        setAssembleOpen(false);
        setAssembleRef("");
        setAssembleNotes("");
        router.refresh();
      }
    });
  }

  // Max assembleable calculation per selected warehouse
  const maxAssembleable = React.useMemo(() => {
    if (product.productType !== "bundle" || !product.bundleComponents?.length) return 0;
    const limits = product.bundleComponents.map((comp) => {
      const lvl = componentLevels.find(
        (l) => l.productId === comp.componentProductId && l.warehouseId === assembleWhId
      );
      if (!lvl) return 0;
      return Math.floor(lvl.availableQty / comp.quantity);
    });
    return limits.length ? Math.min(...limits) : 0;
  }, [product, componentLevels, assembleWhId]);

  const marginMad =
    userRole === "admin" && product.costPriceMad !== null
      ? product.sellingPriceMad - product.costPriceMad
      : null;

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb + Quick Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <Link
          href="/produits"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#237A57] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Retour au catalogue produits
        </Link>

        {allProductsForSwitcher && allProductsForSwitcher.length > 0 ? (
          <div className="w-full sm:w-80">
            <SelectField
              aria-label="Sélectionner une fiche produit"
              value={product.id}
              onChange={(e) => router.push(`/produits/${e.target.value}`)}
            >
              {allProductsForSwitcher.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.sku})
                </option>
              ))}
            </SelectField>
          </div>
        ) : null}
      </div>

      {feedback ? <FeedbackBanner status={feedback.status} message={feedback.message} /> : null}

      {/* Product Hero Card */}
      <Card>
        <CardContent className="p-5 sm:p-6">
          <div className="flex flex-col md:flex-row gap-6">
            <Image
              src={product.imageUrl}
              alt={product.name}
              width={144}
              height={144}
              unoptimized
              className="h-28 w-28 sm:h-36 sm:w-36 rounded-2xl border border-[#DCE4E0] bg-[#F5F7F6] object-cover shrink-0"
            />
            <div className="flex-1 min-w-0 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-2xl font-bold tracking-tight text-[#173B32]">
                      {product.name}
                    </h1>
                    <ProductStatusBadge status={product.status} />
                    <ProductTypeBadge type={product.productType} />
                  </div>
                  <p className="mt-1 text-sm text-[#52635D]">
                    SKU : <span className="font-mono font-semibold text-[#173B32]">{product.sku}</span>
                    {" • "}
                    {product.categoryName}
                    {" • "}
                    Format : <span className="font-medium text-[#18201E]">{product.formatVolume}</span>
                  </p>
                </div>

                <div className="text-left md:text-right">
                  <p className="text-xs uppercase tracking-wide text-[#52635D]">Prix de vente</p>
                  <p className="text-2xl font-bold text-[#173B32] tabular-nums">
                    {formatMad(product.sellingPriceMad)}
                  </p>
                  {userRole === "admin" ? (
                    <p className="text-xs text-[#52635D] tabular-nums">
                      Coût d&apos;achat :{" "}
                      {product.costPriceMad !== null ? formatMad(product.costPriceMad) : "Non défini"}
                    </p>
                  ) : (
                    <p className="inline-flex items-center gap-1 text-[11px] text-[#7A8B85]">
                      <Lock className="h-3 w-3" /> Coût d&apos;achat réservé Admin
                    </p>
                  )}
                </div>
              </div>

              <p className="text-sm text-[#394A44] leading-relaxed">{product.description}</p>

              <div className="flex flex-wrap gap-2 pt-1">
                {canEditStock ? (
                  <>
                    <Button asChild size="sm" variant="emerald">
                      <Link href={`/entrees?productId=${product.id}`}>
                        <ArrowDownToLine className="h-3.5 w-3.5" /> Entrée de stock
                      </Link>
                    </Button>
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/sorties?productId=${product.id}`}>
                        <ArrowUpFromLine className="h-3.5 w-3.5" /> Sortie de stock
                      </Link>
                    </Button>
                  </>
                ) : null}
                {product.productType === "bundle" && canEditStock ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setFeedback(null);
                      setAssembleOpen(true);
                    }}
                  >
                    <Layers className="h-3.5 w-3.5" /> Assembler des packs
                  </Button>
                ) : null}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Tabs */}
      <Tabs defaultValue="overview">
        <TabsList>
          <TabsTrigger value="overview">Vue d&apos;ensemble</TabsTrigger>
          <TabsTrigger value="stock">Stock ({levels.length})</TabsTrigger>
          <TabsTrigger value="history">Historique ({movements.length})</TabsTrigger>
          {product.productType === "bundle" ? (
            <TabsTrigger value="bundle">
              Composition du pack ({product.bundleComponents?.length ?? 0})
            </TabsTrigger>
          ) : null}
        </TabsList>

        <TabsContent value="overview" className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-[#52635D]">Physique total</p>
                <p className="mt-1 text-xl font-bold text-[#173B32] tabular-nums">
                  {formatNumber(totalPhysical)}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-[#52635D]">Réservé</p>
                <p className="mt-1 text-xl font-bold text-[#075985] tabular-nums">
                  {formatNumber(totalReserved)}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-[#52635D]">Disponible</p>
                <p className="mt-1 text-xl font-bold text-[#237A57] tabular-nums">
                  {formatNumber(totalAvailable)}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-[#52635D]">En transit</p>
                <p className="mt-1 text-xl font-bold text-[#92400E] tabular-nums">
                  {formatNumber(totalInTransit)}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-[#52635D]">Quarantaine</p>
                <p className="mt-1 text-xl font-bold text-[#991B1B] tabular-nums">
                  {formatNumber(totalQuarantine)}
                </p>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card>
              <CardHeader>
                <CardTitle>Informations & Tarification</CardTitle>
                <CardDescription>
                  Les prix unitaires sur les commandes confirmées restent figés historiquement.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5 text-sm">
                <div className="flex justify-between py-1 border-b border-[#EEF2F0]">
                  <span className="text-[#52635D]">Référence SKU</span>
                  <span className="font-mono font-semibold text-[#173B32]">{product.sku}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-[#EEF2F0]">
                  <span className="text-[#52635D]">Format / Contenance</span>
                  <span className="font-medium">{product.formatVolume}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-[#EEF2F0]">
                  <span className="text-[#52635D]">Prix de vente catalogue</span>
                  <span className="font-semibold text-[#173B32]">
                    {formatMad(product.sellingPriceMad)}
                  </span>
                </div>
                {userRole === "admin" && marginMad !== null ? (
                  <div className="flex justify-between py-1 border-b border-[#EEF2F0]">
                    <span className="text-[#52635D]">Marge unitaire brute (Admin)</span>
                    <span className="font-semibold text-[#237A57]">
                      {formatMad(marginMad)} (
                      {product.sellingPriceMad > 0
                        ? Math.round((marginMad / product.sellingPriceMad) * 100)
                        : 0}
                      %)
                    </span>
                  </div>
                ) : null}
                <div className="flex justify-between py-1">
                  <span className="text-[#52635D]">Dernière mise à jour</span>
                  <span className="text-xs text-[#52635D]">
                    {formatDateTimeFr(product.updatedAt)}
                  </span>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Règles de gestion applicables</CardTitle>
                <CardDescription>Traçabilité et protection contre les ruptures</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-xs text-[#394A44] leading-relaxed">
                <p>
                  • <strong>Stock disponible = Physique − Réservé</strong>. Les quantités en transit ou
                  en quarantaine ne sont jamais vendables.
                </p>
                {product.productType === "bundle" ? (
                  <p>
                    • <strong>SKU Bundle autonome :</strong> la vente de ce pack déduit uniquement le
                    stock du pack ; les composants sont déduits lors de l&apos;assemblage préalable.
                  </p>
                ) : (
                  <p>
                    • <strong>Ventes commerciales :</strong> chaque commercial vend exclusivement
                    depuis son propre entrepôt assigné.
                  </p>
                )}
                <p>
                  • <strong>Conservation historique :</strong> ce produit ne peut pas être supprimé
                  s&apos;il est référencé ; utilisez l&apos;archivage.
                </p>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="stock">
          <Card>
            <CardHeader>
              <CardTitle>Niveaux par entrepôt & seuils configurables</CardTitle>
              <CardDescription>
                Une alerte de stock bas est déclenchée automatiquement lorsque Disponible &le; Seuil.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              {levels.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={WarehouseIcon}
                    title="Aucun stock enregistré"
                    description="Enregistrez une entrée de stock ou un transfert vers un entrepôt pour initialiser ce produit."
                  />
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Entrepôt</TableHead>
                      <TableHead className="text-right">Physique</TableHead>
                      <TableHead className="text-right">Réservé</TableHead>
                      <TableHead className="text-right">Disponible</TableHead>
                      <TableHead className="text-right">En transit</TableHead>
                      <TableHead className="text-right">Quarantaine</TableHead>
                      <TableHead>Seuil bas</TableHead>
                      <TableHead>Statut</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {levels.map((lvl) => (
                      <TableRow key={lvl.id}>
                        <TableCell className="font-semibold text-[#173B32]">
                          {lvl.warehouseName}
                          <span className="ml-2 font-mono text-[11px] font-normal text-[#52635D]">
                            {lvl.warehouseCode}
                          </span>
                        </TableCell>
                        <TableCell className="text-right tabular-nums font-medium">
                          {lvl.physicalQty}
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-[#075985]">
                          {lvl.reservedQty}
                        </TableCell>
                        <TableCell className="text-right tabular-nums font-bold text-[#173B32]">
                          {lvl.availableQty}
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-[#92400E]">
                          {lvl.inTransitQty}
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-[#991B1B]">
                          {lvl.damagedQuarantineQty}
                        </TableCell>
                        <TableCell>
                          {canEditStock ? (
                            <div className="flex items-center gap-1.5">
                              <Input
                                type="number"
                                min="0"
                                aria-label={`Seuil pour ${lvl.warehouseName}`}
                                className="h-8 w-20 text-xs tabular-nums"
                                value={thresholds[lvl.warehouseId] ?? lvl.lowStockThreshold}
                                onChange={(e) =>
                                  setThresholds((prev) => ({
                                    ...prev,
                                    [lvl.warehouseId]: Number(e.target.value),
                                  }))
                                }
                              />
                              <Button
                                type="button"
                                size="sm"
                                variant="secondary"
                                disabled={isPending}
                                onClick={() => handleSaveThreshold(lvl.warehouseId)}
                                title="Enregistrer le seuil"
                              >
                                <Save className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          ) : (
                            <span className="tabular-nums text-xs">{lvl.lowStockThreshold}</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <StockStatusBadge status={lvl.stockStatus} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="history">
          <Card>
            <CardHeader>
              <CardTitle>Historique des mouvements du produit</CardTitle>
              <CardDescription>
                Journal immuable des opérations liées à {product.sku}.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              {movements.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={History}
                    title="Aucun mouvement enregistré"
                    description="Aucune opération n'a encore été journalisée pour ce produit."
                  />
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>ID</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Flux</TableHead>
                      <TableHead className="text-right">Quantité</TableHead>
                      <TableHead>Motif & Réf.</TableHead>
                      <TableHead>Utilisateur</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {movements.map((m) => (
                      <TableRow key={m.id}>
                        <TableCell className="font-mono text-xs font-semibold text-[#173B32]">
                          {m.movementNumber}
                        </TableCell>
                        <TableCell className="text-xs text-[#52635D] whitespace-nowrap">
                          {formatDateTimeFr(m.createdAt)}
                        </TableCell>
                        <TableCell>
                          <MovementTypeBadge type={m.movementType} />
                        </TableCell>
                        <TableCell className="text-xs">
                          {m.sourceWarehouseName ?? "—"} → {m.destinationWarehouseName ?? "—"}
                        </TableCell>
                        <TableCell className="text-right font-bold tabular-nums">
                          {m.quantity}
                        </TableCell>
                        <TableCell className="text-xs">
                          <span>{m.reason}</span>
                          {m.referenceCode ? (
                            <span className="ml-1.5 font-mono text-[11px] text-[#52635D]">
                              ({m.referenceCode})
                            </span>
                          ) : null}
                        </TableCell>
                        <TableCell className="text-xs text-[#394A44]">
                          {m.performedByName}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {product.productType === "bundle" ? (
          <TabsContent value="bundle">
            <Card>
              <CardHeader className="flex-row items-center justify-between">
                <div>
                  <CardTitle>Composition du pack {product.sku}</CardTitle>
                  <CardDescription>
                    Les composants sont déduits lors de l&apos;assemblage en entrepôt, jamais au
                    moment de la vente client.
                  </CardDescription>
                </div>
                {canEditStock ? (
                  <Button
                    variant="emerald"
                    size="sm"
                    onClick={() => setAssembleOpen(true)}
                  >
                    <Boxes className="h-4 w-4" /> Assembler des packs
                  </Button>
                ) : null}
              </CardHeader>
              <CardContent className="p-0">
                {!product.bundleComponents?.length ? (
                  <div className="p-6">
                    <EmptyState
                      icon={Layers}
                      title="Aucun composant configuré"
                      description="Ajoutez les références unitaires composant ce bundle."
                    />
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Composant</TableHead>
                        <TableHead>SKU</TableHead>
                        <TableHead>Format</TableHead>
                        <TableHead className="text-right">Qté par pack</TableHead>
                        <TableHead className="text-right">Dispo (Dépôt principal)</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {product.bundleComponents.map((c) => {
                        const mainWh = warehouses.find((w) => w.type === "main") ?? warehouses[0];
                        const compLvl = mainWh
                          ? componentLevels.find(
                              (l) =>
                                l.productId === c.componentProductId &&
                                l.warehouseId === mainWh.id
                            )
                          : undefined;
                        return (
                          <TableRow key={c.id}>
                            <TableCell className="font-medium text-[#173B32]">
                              <Link
                                href={`/produits/${c.componentProductId}`}
                                className="hover:underline"
                              >
                                {c.componentName}
                              </Link>
                            </TableCell>
                            <TableCell className="font-mono text-xs text-[#52635D]">
                              {c.componentSku}
                            </TableCell>
                            <TableCell className="text-xs">{c.componentFormatVolume}</TableCell>
                            <TableCell className="text-right font-bold tabular-nums">
                              {c.quantity}
                            </TableCell>
                            <TableCell className="text-right font-semibold tabular-nums text-[#237A57]">
                              {compLvl ? `${compLvl.availableQty} u.` : "0 u."}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        ) : null}
      </Tabs>

      {/* Modal Assemblage de Pack */}
      <Dialog open={assembleOpen} onOpenChange={setAssembleOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Assembler {product.name}</DialogTitle>
            <DialogDescription>
              Consomme automatiquement les composants dans l&apos;entrepôt choisi et crédite le SKU
              bundle {product.sku}.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAssembleBundle} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="asm-wh">Entrepôt d&apos;assemblage</Label>
              <SelectField
                id="asm-wh"
                value={assembleWhId}
                onChange={(e) => setAssembleWhId(e.target.value)}
              >
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </SelectField>
              <p className="text-xs text-[#237A57] font-medium">
                Capacité maximale assemblable dans cet entrepôt : {maxAssembleable} pack(s)
              </p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="asm-qty">Nombre de packs à assembler</Label>
              <Input
                id="asm-qty"
                type="number"
                min="1"
                required
                value={assembleQty}
                onChange={(e) => setAssembleQty(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="asm-ref">Référence d&apos;ordre d&apos;assemblage</Label>
              <Input
                id="asm-ref"
                value={assembleRef}
                onChange={(e) => setAssembleRef(e.target.value)}
                placeholder="ASM-2026-020"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="asm-notes">Notes</Label>
              <Input
                id="asm-notes"
                value={assembleNotes}
                onChange={(e) => setAssembleNotes(e.target.value)}
                placeholder="Préparation campagne..."
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAssembleOpen(false)}>
                Annuler
              </Button>
              <Button type="submit" variant="emerald" disabled={isPending}>
                {isPending ? "Assemblage..." : "Confirmer l'assemblage"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
