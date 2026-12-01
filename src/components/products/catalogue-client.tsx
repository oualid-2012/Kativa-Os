"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Archive,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Eye,
  Package,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import type {
  ProductCategory,
  ProductStatus,
  ProductType,
  ProductWithStockSummary,
  Warehouse,
} from "@/types/inventory";
import { formatMad, formatNumber } from "@/lib/utils";
import {
  archiveProductAction,
  createProductAction,
  updateProductAction,
} from "@/app/actions/inventory";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  ProductStatusBadge,
  ProductTypeBadge,
  StockStatusBadge,
} from "@/components/ui/status-badges";
import { EmptyState } from "@/components/ui/empty-state";
import { FeedbackBanner } from "@/components/ui/feedback-banner";

interface CatalogueClientProps {
  items: ProductWithStockSummary[];
  allProductsForBundle: Array<{ id: string; sku: string; name: string; productType: ProductType }>;
  totalCount: number;
  page: number;
  pageSize: number;
  categories: ProductCategory[];
  warehouses: Warehouse[];
  isAdmin: boolean;
  initialFilters: {
    search: string;
    categoryId: string;
    productType: string;
    status: string;
    warehouseId: string;
  };
  openNewOnMount?: boolean;
}

export function CatalogueClient({
  items,
  allProductsForBundle,
  totalCount,
  page,
  pageSize,
  categories,
  warehouses,
  isAdmin,
  initialFilters,
  openNewOnMount = false,
}: CatalogueClientProps) {
  const router = useRouter();
  const [search, setSearch] = React.useState(initialFilters.search);
  const [categoryId, setCategoryId] = React.useState(initialFilters.categoryId);
  const [productType, setProductType] = React.useState(initialFilters.productType);
  const [status, setStatus] = React.useState(initialFilters.status);
  const [warehouseId, setWarehouseId] = React.useState(initialFilters.warehouseId);

  const [createOpen, setCreateOpen] = React.useState(openNewOnMount && isAdmin);
  const [editTarget, setEditTarget] = React.useState<ProductWithStockSummary | null>(null);
  const [archiveTarget, setArchiveTarget] = React.useState<ProductWithStockSummary | null>(null);
  const [feedback, setFeedback] = React.useState<{ status: "success" | "error"; message: string } | null>(
    null
  );
  const [isPending, startTransition] = React.useTransition();

  // Create form state
  const [newSku, setNewSku] = React.useState("");
  const [newName, setNewName] = React.useState("");
  const [newCatId, setNewCatId] = React.useState(categories[0]?.id ?? "");
  const [newFormat, setNewFormat] = React.useState("355 ml");
  const [newType, setNewType] = React.useState<ProductType>("individual");
  const [newPrice, setNewPrice] = React.useState("80");
  const [newCost, setNewCost] = React.useState("");
  const [newStatus, setNewStatus] = React.useState<ProductStatus>("active");
  const [newDesc, setNewDesc] = React.useState("");
  const [bundleComps, setBundleComps] = React.useState<
    Array<{ componentProductId: string; quantity: number }>
  >([]);

  // Edit form state
  const [editName, setEditName] = React.useState("");
  const [editCatId, setEditCatId] = React.useState("");
  const [editFormat, setEditFormat] = React.useState("");
  const [editPrice, setEditPrice] = React.useState("");
  const [editCost, setEditCost] = React.useState("");
  const [editStatus, setEditStatus] = React.useState<ProductStatus>("active");
  const [editDesc, setEditDesc] = React.useState("");

  function applyQuery(nextPage = 1, overrides?: Partial<typeof initialFilters>) {
    const f = {
      search: overrides?.search ?? search,
      categoryId: overrides?.categoryId ?? categoryId,
      productType: overrides?.productType ?? productType,
      status: overrides?.status ?? status,
      warehouseId: overrides?.warehouseId ?? warehouseId,
    };
    const params = new URLSearchParams();
    if (f.search.trim()) params.set("q", f.search.trim());
    if (f.categoryId !== "all") params.set("category", f.categoryId);
    if (f.productType !== "all") params.set("type", f.productType);
    if (f.status !== "all") params.set("status", f.status);
    if (f.warehouseId !== "all") params.set("warehouse", f.warehouseId);
    if (nextPage > 1) params.set("page", String(nextPage));
    const qs = params.toString();
    router.push(qs ? `/produits?${qs}` : "/produits");
  }

  function openEditDialog(p: ProductWithStockSummary) {
    setEditTarget(p);
    setEditName(p.name);
    setEditCatId(p.categoryId);
    setEditFormat(p.formatVolume);
    setEditPrice(String(p.sellingPriceMad));
    setEditCost(p.costPriceMad !== null ? String(p.costPriceMad) : "");
    setEditStatus(p.status);
    setEditDesc(p.description);
    setFeedback(null);
  }

  function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await createProductAction({
        sku: newSku.trim().toUpperCase(),
        name: newName,
        categoryId: newCatId,
        formatVolume: newFormat,
        productType: newType,
        sellingPriceMad: Number(newPrice),
        costPriceMad: newCost.trim() ? Number(newCost) : null,
        status: newStatus,
        description: newDesc,
        bundleComponents: newType === "bundle" ? bundleComps : undefined,
      });
      setFeedback({ status: res.ok ? "success" : "error", message: res.message });
      if (res.ok) {
        setCreateOpen(false);
        setNewSku("");
        setNewName("");
        setNewDesc("");
        setBundleComps([]);
        router.refresh();
      }
    });
  }

  function handleEditSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!editTarget) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await updateProductAction({
        id: editTarget.id,
        name: editName,
        categoryId: editCatId,
        formatVolume: editFormat,
        sellingPriceMad: Number(editPrice),
        costPriceMad: editCost.trim() ? Number(editCost) : null,
        status: editStatus,
        description: editDesc,
      });
      setFeedback({ status: res.ok ? "success" : "error", message: res.message });
      if (res.ok) {
        setEditTarget(null);
        router.refresh();
      }
    });
  }

  function handleConfirmArchive() {
    if (!archiveTarget) return;
    startTransition(async () => {
      const res = await archiveProductAction(archiveTarget.id);
      setFeedback({ status: res.ok ? "success" : "error", message: res.message });
      setArchiveTarget(null);
      router.refresh();
    });
  }

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const individualOptions = allProductsForBundle.filter((p) => p.productType === "individual");

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#173B32]">
            Catalogue produits
          </h1>
          <p className="mt-1 text-sm text-[#52635D]">
            Références unitaires et packs pré-assemblés en MAD / DH ({totalCount} référence(s)).
          </p>
        </div>

        {isAdmin ? (
          <Button
            variant="emerald"
            onClick={() => {
              setFeedback(null);
              setCreateOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Nouveau produit
          </Button>
        ) : null}
      </div>

      {feedback ? <FeedbackBanner status={feedback.status} message={feedback.message} /> : null}

      {/* Filters Bar */}
      <Card>
        <CardContent className="p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              applyQuery(1);
            }}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3"
          >
            <div className="lg:col-span-2 relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7A8B85]" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Rechercher par nom, SKU, format..."
                className="pl-9"
                aria-label="Rechercher un produit"
              />
            </div>

            <SelectField
              aria-label="Filtrer par catégorie"
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value);
                applyQuery(1, { categoryId: e.target.value });
              }}
            >
              <option value="all">Toutes catégories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </SelectField>

            <SelectField
              aria-label="Filtrer par type"
              value={productType}
              onChange={(e) => {
                setProductType(e.target.value);
                applyQuery(1, { productType: e.target.value });
              }}
            >
              <option value="all">Tous types</option>
              <option value="individual">Produit individuel</option>
              <option value="bundle">Bundle / Pack</option>
            </SelectField>

            <SelectField
              aria-label="Filtrer par statut"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                applyQuery(1, { status: e.target.value });
              }}
            >
              <option value="all">Tous statuts</option>
              <option value="active">Actif</option>
              <option value="draft">Brouillon</option>
              <option value="archived">Archivé</option>
            </SelectField>

            <div className="flex gap-2">
              <SelectField
                aria-label="Filtrer par entrepôt"
                value={warehouseId}
                onChange={(e) => {
                  setWarehouseId(e.target.value);
                  applyQuery(1, { warehouseId: e.target.value });
                }}
              >
                <option value="all">Tous entrepôts</option>
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </SelectField>
              <Button type="submit" variant="default" className="shrink-0">
                Filtrer
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Catalogue Table (Desktop) & Cards (Mobile) */}
      {items.length === 0 ? (
        <EmptyState
          icon={Package}
          title="Aucun produit trouvé"
          description="Aucun article ne correspond aux critères de recherche ou aux filtres sélectionnés."
          action={
            <Button
              variant="outline"
              onClick={() => {
                setSearch("");
                setCategoryId("all");
                setProductType("all");
                setStatus("all");
                setWarehouseId("all");
                router.push("/produits");
              }}
            >
              Réinitialiser les filtres
            </Button>
          }
        />
      ) : (
        <>
          {/* Mobile Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 lg:hidden">
            {items.map((p) => (
              <Card key={p.id}>
                <CardContent className="p-4 space-y-3">
                  <div className="flex items-start gap-3">
                    <Image
                      src={p.imageUrl}
                      alt={p.name}
                      width={64}
                      height={64}
                      unoptimized
                      className="h-16 w-16 rounded-xl border border-[#DCE4E0] object-cover shrink-0 bg-[#F5F7F6]"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          href={`/produits/${p.id}`}
                          className="font-semibold text-sm text-[#173B32] hover:underline leading-snug"
                        >
                          {p.name}
                        </Link>
                        <ProductStatusBadge status={p.status} />
                      </div>
                      <p className="mt-0.5 font-mono text-xs text-[#52635D]">{p.sku}</p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        <ProductTypeBadge type={p.productType} />
                        <span className="text-xs text-[#52635D]">• {p.formatVolume}</span>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 rounded-lg bg-[#F5F7F6] p-2.5 text-center">
                    <div>
                      <p className="text-[10px] uppercase text-[#52635D]">Prix</p>
                      <p className="text-xs font-bold text-[#173B32] tabular-nums">
                        {formatMad(p.sellingPriceMad)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase text-[#52635D]">Disponible</p>
                      <p className="text-xs font-bold text-[#237A57] tabular-nums">
                        {formatNumber(p.totalAvailable)} u.
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase text-[#52635D]">Transit</p>
                      <p className="text-xs font-semibold text-[#92400E] tabular-nums">
                        {formatNumber(p.totalInTransit)} u.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <StockStatusBadge status={p.worstStockStatus} />
                    <div className="flex items-center gap-1.5">
                      <Button asChild size="sm" variant="outline">
                        <Link href={`/produits/${p.id}`}>
                          <Eye className="h-3.5 w-3.5" /> Fiche
                        </Link>
                      </Button>
                      {isAdmin ? (
                        <Button size="sm" variant="ghost" onClick={() => openEditDialog(p)}>
                          <Edit3 className="h-3.5 w-3.5" />
                        </Button>
                      ) : null}
                    </div>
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
                  <TableHead>Produit & SKU</TableHead>
                  <TableHead>Catégorie</TableHead>
                  <TableHead>Format</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead className="text-right">Prix vente</TableHead>
                  <TableHead>Statut</TableHead>
                  <TableHead className="text-right">Synthèse stock</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <Image
                          src={p.imageUrl}
                          alt={p.name}
                          width={44}
                          height={44}
                          unoptimized
                          className="h-11 w-11 rounded-lg border border-[#DCE4E0] object-cover shrink-0 bg-[#F5F7F6]"
                        />
                        <div className="min-w-0">
                          <Link
                            href={`/produits/${p.id}`}
                            className="font-semibold text-[#173B32] hover:text-[#237A57] hover:underline block truncate max-w-[230px]"
                          >
                            {p.name}
                          </Link>
                          <span className="font-mono text-xs text-[#52635D]">{p.sku}</span>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-xs text-[#394A44]">{p.categoryName}</TableCell>
                    <TableCell className="text-xs text-[#394A44]">{p.formatVolume}</TableCell>
                    <TableCell>
                      <ProductTypeBadge type={p.productType} />
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums text-[#173B32]">
                      {formatMad(p.sellingPriceMad)}
                    </TableCell>
                    <TableCell>
                      <ProductStatusBadge status={p.status} />
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex flex-col items-end gap-0.5 tabular-nums">
                        <span className="text-xs font-bold text-[#173B32]">
                          {formatNumber(p.totalAvailable)} dispo
                        </span>
                        <span className="text-[11px] text-[#52635D]">
                          Phys: {p.totalPhysical} • Rés: {p.totalReserved}
                          {p.totalInTransit > 0 ? ` • Tr: ${p.totalInTransit}` : ""}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center justify-end gap-1">
                        <Button asChild size="sm" variant="outline">
                          <Link href={`/produits/${p.id}`}>
                            <Eye className="h-3.5 w-3.5" />
                            Voir
                          </Link>
                        </Button>
                        {isAdmin ? (
                          <>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => openEditDialog(p)}
                              aria-label={`Modifier ${p.name}`}
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </Button>
                            {p.status !== "archived" ? (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => setArchiveTarget(p)}
                                aria-label={`Archiver ${p.name}`}
                              >
                                <Archive className="h-3.5 w-3.5 text-[#92400E]" />
                              </Button>
                            ) : null}
                          </>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>

          {/* Pagination */}
          {totalPages > 1 ? (
            <div className="flex items-center justify-between">
              <p className="text-xs text-[#52635D]">
                Page {page} sur {totalPages} ({totalCount} produits)
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => applyQuery(page - 1)}
                >
                  <ChevronLeft className="h-4 w-4" /> Précédent
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => applyQuery(page + 1)}
                >
                  Suivant <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ) : null}
        </>
      )}

      {/* Modal Création Produit (Admin) */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Créer une référence produit</DialogTitle>
            <DialogDescription>
              Ajoutez un produit individuel ou un pack pré-assemblé (SKU autonome).
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="new-sku">SKU / Référence unique *</Label>
                <Input
                  id="new-sku"
                  required
                  value={newSku}
                  onChange={(e) => setNewSku(e.target.value.toUpperCase())}
                  placeholder="KAT-MAC-SR-100"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-name">Nom du produit *</Label>
                <Input
                  id="new-name"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Sérum Macadamia Brillance"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-cat">Catégorie *</Label>
                <SelectField
                  id="new-cat"
                  value={newCatId}
                  onChange={(e) => setNewCatId(e.target.value)}
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </SelectField>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-format">Format / Volume *</Label>
                <Input
                  id="new-format"
                  required
                  value={newFormat}
                  onChange={(e) => setNewFormat(e.target.value)}
                  placeholder="355 ml"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-type">Type de produit</Label>
                <SelectField
                  id="new-type"
                  value={newType}
                  onChange={(e) => setNewType(e.target.value as ProductType)}
                >
                  <option value="individual">Produit individuel</option>
                  <option value="bundle">Bundle / Pack pré-assemblé</option>
                </SelectField>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-status">Statut</Label>
                <SelectField
                  id="new-status"
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value as ProductStatus)}
                >
                  <option value="active">Actif</option>
                  <option value="draft">Brouillon</option>
                </SelectField>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-price">Prix de vente (MAD / DH) *</Label>
                <Input
                  id="new-price"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={newPrice}
                  onChange={(e) => setNewPrice(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-cost">Prix d&apos;achat (Admin uniquement)</Label>
                <Input
                  id="new-cost"
                  type="number"
                  step="0.01"
                  min="0"
                  value={newCost}
                  onChange={(e) => setNewCost(e.target.value)}
                  placeholder="Optionnel"
                />
              </div>
            </div>

            {newType === "bundle" ? (
              <div className="rounded-xl border border-[#DCE4E0] bg-[#F5F7F6] p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-[#173B32]">
                    Composition du pack (consommée à l&apos;assemblage)
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      setBundleComps((prev) => [
                        ...prev,
                        { componentProductId: individualOptions[0]?.id ?? "", quantity: 1 },
                      ])
                    }
                  >
                    + Ajouter un composant
                  </Button>
                </div>
                {bundleComps.map((comp, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <SelectField
                      value={comp.componentProductId}
                      onChange={(e) =>
                        setBundleComps((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, componentProductId: e.target.value } : row
                          )
                        )
                      }
                    >
                      {individualOptions.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.name} ({opt.sku})
                        </option>
                      ))}
                    </SelectField>
                    <Input
                      type="number"
                      min="1"
                      className="w-24"
                      value={comp.quantity}
                      onChange={(e) =>
                        setBundleComps((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, quantity: Number(e.target.value) || 1 } : row
                          )
                        )
                      }
                    />
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      onClick={() => setBundleComps((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      <Trash2 className="h-4 w-4 text-[#B91C1C]" />
                    </Button>
                  </div>
                ))}
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="new-desc">Description</Label>
              <Textarea
                id="new-desc"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Description commerciale et technique du soin..."
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Annuler
              </Button>
              <Button type="submit" variant="emerald" disabled={isPending}>
                {isPending ? "Enregistrement..." : "Créer le produit"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Modification Produit */}
      <Dialog open={Boolean(editTarget)} onOpenChange={(o) => !o && setEditTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Modifier {editTarget?.name}</DialogTitle>
            <DialogDescription>SKU : {editTarget?.sku}</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleEditSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="edit-name">Nom du produit</Label>
                <Input
                  id="edit-name"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-cat">Catégorie</Label>
                <SelectField
                  id="edit-cat"
                  value={editCatId}
                  onChange={(e) => setEditCatId(e.target.value)}
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </SelectField>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-format">Format / Volume</Label>
                <Input
                  id="edit-format"
                  required
                  value={editFormat}
                  onChange={(e) => setEditFormat(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-price">Prix de vente (MAD)</Label>
                <Input
                  id="edit-price"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={editPrice}
                  onChange={(e) => setEditPrice(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-cost">Prix d&apos;achat (Admin)</Label>
                <Input
                  id="edit-cost"
                  type="number"
                  step="0.01"
                  min="0"
                  value={editCost}
                  onChange={(e) => setEditCost(e.target.value)}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="edit-status">Statut</Label>
                <SelectField
                  id="edit-status"
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as ProductStatus)}
                >
                  <option value="active">Actif</option>
                  <option value="draft">Brouillon</option>
                  <option value="archived">Archivé</option>
                </SelectField>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-desc">Description</Label>
              <Textarea
                id="edit-desc"
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditTarget(null)}>
                Annuler
              </Button>
              <Button type="submit" variant="emerald" disabled={isPending}>
                {isPending ? "Sauvegarde..." : "Enregistrer"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Archivage Sécurisé */}
      <Dialog open={Boolean(archiveTarget)} onOpenChange={(o) => !o && setArchiveTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Archiver {archiveTarget?.name} ?</DialogTitle>
            <DialogDescription>
              Règle d&apos;intégrité : un produit référencé par des mouvements de stock ou des
              commandes historiques ne peut jamais être supprimé. L&apos;archivage bloque les
              nouvelles ventes tout en préservant l&apos;historique et les prix passés.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setArchiveTarget(null)}>
              Annuler
            </Button>
            <Button type="button" variant="warning" onClick={handleConfirmArchive} disabled={isPending}>
              {isPending ? "Archivage..." : "Confirmer l'archivage"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
