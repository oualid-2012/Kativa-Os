"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, History, RotateCcw, Search, ShieldCheck } from "lucide-react";
import type {
  Product,
  StockMovement,
  StockMovementType,
  UserRole,
  Warehouse,
} from "@/types/inventory";
import { formatDateTimeFr, MOVEMENT_TYPE_LABELS } from "@/lib/utils";
import { reverseMovementAction } from "@/app/actions/inventory";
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
import { Badge } from "@/components/ui/badge";
import { MovementTypeBadge } from "@/components/ui/status-badges";
import { EmptyState } from "@/components/ui/empty-state";
import { FeedbackBanner } from "@/components/ui/feedback-banner";

const REVERSIBLE_TYPES = new Set<StockMovementType>([
  "entry",
  "exit",
  "adjustment",
  "return_sellable",
  "return_quarantine",
]);

export function MovementsClient({
  movements,
  products,
  warehouses,
  userRole,
  initialFilters,
}: {
  movements: StockMovement[];
  products: Product[];
  warehouses: Warehouse[];
  userRole: UserRole;
  initialFilters: {
    search: string;
    productId: string;
    warehouseId: string;
    movementType: string;
    userQuery: string;
    dateFrom: string;
    dateTo: string;
  };
}) {
  const router = useRouter();
  const [search, setSearch] = React.useState(initialFilters.search);
  const [userQuery, setUserQuery] = React.useState(initialFilters.userQuery);
  const [dateFrom, setDateFrom] = React.useState(initialFilters.dateFrom);
  const [dateTo, setDateTo] = React.useState(initialFilters.dateTo);

  const [detailTarget, setDetailTarget] = React.useState<StockMovement | null>(null);
  const [reverseTarget, setReverseTarget] = React.useState<StockMovement | null>(null);
  const [reverseReason, setReverseReason] = React.useState("");
  const [reverseNotes, setReverseNotes] = React.useState("");
  const [feedback, setFeedback] = React.useState<{
    status: "success" | "error";
    message: string;
  } | null>(null);
  const [isPending, startTransition] = React.useTransition();

  function pushFilters(overrides?: Partial<typeof initialFilters>) {
    const f = {
      ...initialFilters,
      search,
      userQuery,
      dateFrom,
      dateTo,
      ...overrides,
    };
    const params = new URLSearchParams();
    if (f.search.trim()) params.set("q", f.search.trim());
    if (f.productId !== "all") params.set("product", f.productId);
    if (f.warehouseId !== "all") params.set("warehouse", f.warehouseId);
    if (f.movementType !== "all") params.set("type", f.movementType);
    if (f.userQuery.trim()) params.set("user", f.userQuery.trim());
    if (f.dateFrom) params.set("from", f.dateFrom);
    if (f.dateTo) params.set("to", f.dateTo);
    const qs = params.toString();
    router.push(qs ? `/mouvements?${qs}` : "/mouvements");
  }

  function handleConfirmReversal(e: React.FormEvent) {
    e.preventDefault();
    if (!reverseTarget) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await reverseMovementAction({
        movementId: reverseTarget.id,
        reason: reverseReason,
        notes: reverseNotes,
      });
      setFeedback({ status: res.ok ? "success" : "error", message: res.message });
      if (res.ok) {
        setReverseTarget(null);
        setReverseReason("");
        setReverseNotes("");
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#173B32]">
            Historique des mouvements
          </h1>
          <p className="mt-1 text-sm text-[#52635D]">
            Journal d&apos;audit immuable ({movements.length} écriture(s)). Aucune écriture ne peut
            être modifiée ou supprimée ; toute correction s&apos;effectue par contre-passation.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 self-start rounded-full border border-[#BFE0D0] bg-[#E8F3EE] px-3 py-1.5 text-xs font-semibold text-[#173B32]">
          <ShieldCheck className="h-3.5 w-3.5 text-[#237A57]" />
          Registre infalsifiable
        </span>
      </div>

      {feedback ? <FeedbackBanner status={feedback.status} message={feedback.message} /> : null}

      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              pushFilters();
            }}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
          >
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7A8B85]" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ID, SKU, motif, référence..."
                className="pl-9"
              />
            </div>

            <SelectField
              aria-label="Filtrer par produit"
              value={initialFilters.productId}
              onChange={(e) => pushFilters({ productId: e.target.value })}
            >
              <option value="all">Tous produits</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.sku})
                </option>
              ))}
            </SelectField>

            <SelectField
              aria-label="Filtrer par entrepôt"
              value={initialFilters.warehouseId}
              onChange={(e) => pushFilters({ warehouseId: e.target.value })}
            >
              <option value="all">Tous entrepôts</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </SelectField>

            <SelectField
              aria-label="Filtrer par type"
              value={initialFilters.movementType}
              onChange={(e) => pushFilters({ movementType: e.target.value })}
            >
              <option value="all">Tous types de mouvement</option>
              {(Object.keys(MOVEMENT_TYPE_LABELS) as StockMovementType[]).map((k) => (
                <option key={k} value={k}>
                  {MOVEMENT_TYPE_LABELS[k]}
                </option>
              ))}
            </SelectField>

            <Input
              value={userQuery}
              onChange={(e) => setUserQuery(e.target.value)}
              placeholder="Filtrer par utilisateur..."
              aria-label="Filtrer par utilisateur"
            />

            <Input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              aria-label="Date de début"
            />
            <Input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              aria-label="Date de fin"
            />

            <div className="flex gap-2">
              <Button type="submit" variant="default" className="flex-1">
                Appliquer
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setSearch("");
                  setUserQuery("");
                  setDateFrom("");
                  setDateTo("");
                  router.push("/mouvements");
                }}
              >
                Effacer
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {movements.length === 0 ? (
        <EmptyState
          icon={History}
          title="Aucun mouvement trouvé"
          description="Aucune opération ne correspond aux filtres sélectionnés."
        />
      ) : (
        <>
          {/* Mobile stacked cards */}
          <div className="space-y-3 lg:hidden">
            {movements.map((m) => (
              <Card key={m.id}>
                <CardContent className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-xs font-bold text-[#173B32]">
                        {m.movementNumber}
                      </p>
                      <p className="text-[11px] text-[#52635D]">
                        {formatDateTimeFr(m.createdAt)}
                      </p>
                    </div>
                    <MovementTypeBadge type={m.movementType} />
                  </div>
                  <div>
                    <Link
                      href={`/produits/${m.productId}`}
                      className="font-semibold text-sm text-[#173B32] hover:underline"
                    >
                      {m.productName}
                    </Link>
                    <p className="text-xs text-[#52635D] font-mono">{m.productSku}</p>
                  </div>
                  <div className="flex items-center justify-between text-xs pt-1 border-t border-[#EEF2F0]">
                    <span className="text-[#394A44]">
                      {m.sourceWarehouseName ?? "Ext."} → {m.destinationWarehouseName ?? "Ext."}
                    </span>
                    <span className="font-bold text-[#173B32] tabular-nums">{m.quantity} u.</span>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[11px] text-[#52635D] truncate">{m.performedByName}</span>
                    <Button size="sm" variant="outline" onClick={() => setDetailTarget(m)}>
                      <Eye className="h-3.5 w-3.5" /> Détails
                    </Button>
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
                  <TableHead>ID Mouvement</TableHead>
                  <TableHead>Date & heure</TableHead>
                  <TableHead>Produit & SKU</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Source</TableHead>
                  <TableHead>Destination</TableHead>
                  <TableHead className="text-right">Qté</TableHead>
                  <TableHead>Motif / Référence</TableHead>
                  <TableHead>Utilisateur</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {movements.map((m) => {
                  const canReverse =
                    userRole === "admin" &&
                    !m.isReversed &&
                    REVERSIBLE_TYPES.has(m.movementType);
                  return (
                    <TableRow key={m.id}>
                      <TableCell>
                        <div className="flex flex-col gap-0.5">
                          <span className="font-mono text-xs font-semibold text-[#173B32]">
                            {m.movementNumber}
                          </span>
                          {m.isReversed ? (
                            <Badge variant="warning" className="w-fit text-[10px]">
                              Contre-passé
                            </Badge>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-[#52635D] whitespace-nowrap">
                        {formatDateTimeFr(m.createdAt)}
                      </TableCell>
                      <TableCell>
                        <Link
                          href={`/produits/${m.productId}`}
                          className="font-medium text-[#173B32] hover:underline block"
                        >
                          {m.productName}
                        </Link>
                        <span className="font-mono text-[11px] text-[#52635D]">{m.productSku}</span>
                      </TableCell>
                      <TableCell>
                        <MovementTypeBadge type={m.movementType} />
                      </TableCell>
                      <TableCell className="text-xs text-[#394A44]">
                        {m.sourceWarehouseName ?? "—"}
                      </TableCell>
                      <TableCell className="text-xs text-[#394A44]">
                        {m.destinationWarehouseName ?? "—"}
                      </TableCell>
                      <TableCell className="text-right font-bold tabular-nums text-[#173B32]">
                        {m.quantity}
                      </TableCell>
                      <TableCell className="text-xs max-w-[220px]">
                        <p className="truncate font-medium text-[#18201E]" title={m.reason}>
                          {m.reason}
                        </p>
                        {m.referenceCode ? (
                          <p className="font-mono text-[11px] text-[#52635D]">{m.referenceCode}</p>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-xs text-[#394A44]">{m.performedByName}</TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setDetailTarget(m)}
                            title="Détails complets"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
                          {canReverse ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                setReverseTarget(m);
                                setReverseReason("");
                                setReverseNotes("");
                              }}
                              title="Contre-passer ce mouvement"
                            >
                              <RotateCcw className="h-3.5 w-3.5 text-[#92400E]" />
                            </Button>
                          ) : null}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Card>
        </>
      )}

      {/* Full Movement Details Modal */}
      <Dialog open={Boolean(detailTarget)} onOpenChange={(o) => !o && setDetailTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Détail du mouvement {detailTarget?.movementNumber}</DialogTitle>
            <DialogDescription>
              Écriture comptable d&apos;inventaire immuable horodatée.
            </DialogDescription>
          </DialogHeader>
          {detailTarget ? (
            <div className="space-y-3 text-sm">
              <div className="rounded-xl border border-[#DCE4E0] bg-[#F5F7F6] p-4 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#52635D]">Produit</span>
                  <span className="font-semibold text-[#173B32]">
                    {detailTarget.productName} ({detailTarget.productSku})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#52635D]">Type d&apos;opération</span>
                  <MovementTypeBadge type={detailTarget.movementType} />
                </div>
                <div className="flex justify-between">
                  <span className="text-[#52635D]">Compartiment</span>
                  <span className="font-mono font-semibold">{detailTarget.stockBucket}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#52635D]">Quantité</span>
                  <span className="font-bold tabular-nums">{detailTarget.quantity} unités</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#52635D]">Source</span>
                  <span>{detailTarget.sourceWarehouseName ?? "—"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#52635D]">Destination</span>
                  <span>{detailTarget.destinationWarehouseName ?? "—"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#52635D]">Référence document</span>
                  <span className="font-mono">{detailTarget.referenceCode ?? "—"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#52635D]">Opérateur</span>
                  <span>{detailTarget.performedByName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#52635D]">Horodatage</span>
                  <span>{formatDateTimeFr(detailTarget.createdAt)}</span>
                </div>
              </div>
              <div className="space-y-1">
                <p className="text-xs font-semibold text-[#394A44]">Motif</p>
                <p className="rounded-lg border border-[#EEF2F0] p-3 text-xs text-[#18201E]">
                  {detailTarget.reason}
                </p>
              </div>
              {detailTarget.notes ? (
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-[#394A44]">Notes</p>
                  <p className="rounded-lg border border-[#EEF2F0] p-3 text-xs text-[#394A44]">
                    {detailTarget.notes}
                  </p>
                </div>
              ) : null}
            </div>
          ) : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDetailTarget(null)}>
              Fermer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reversal Modal */}
      <Dialog open={Boolean(reverseTarget)} onOpenChange={(o) => !o && setReverseTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Contre-passer {reverseTarget?.movementNumber}</DialogTitle>
            <DialogDescription>
              L&apos;écriture d&apos;origine reste intacte dans l&apos;historique. Un mouvement
              compensateur de {reverseTarget?.quantity} u. sera généré en sens inverse.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleConfirmReversal} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="rev-reason">Motif obligatoire *</Label>
              <Input
                id="rev-reason"
                required
                minLength={5}
                value={reverseReason}
                onChange={(e) => setReverseReason(e.target.value)}
                placeholder="Erreur de saisie quantité / bon annulé"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rev-notes">Justification d&apos;audit</Label>
              <Textarea
                id="rev-notes"
                value={reverseNotes}
                onChange={(e) => setReverseNotes(e.target.value)}
                placeholder="Détails complémentaires pour l'audit..."
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setReverseTarget(null)}>
                Annuler
              </Button>
              <Button type="submit" variant="warning" disabled={isPending}>
                {isPending ? "Validation..." : "Créer la contre-passation"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
