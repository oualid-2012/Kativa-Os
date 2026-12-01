import type {
  AlertLevel,
  OrderItem,
  StockAlert,
  StockLevel,
  StockMovement,
  StockStatus,
} from "@/types/inventory";

export class InventoryDomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InventoryDomainError";
  }
}

/**
 * Calcule le stock disponible à la vente.
 * Formule stricte : Stock disponible = Stock physique - Stock réservé.
 * Le stock en transit et le stock en quarantaine sont exclus.
 */
export function computeAvailableStock(physicalQty: number, reservedQty: number): number {
  if (!Number.isInteger(physicalQty) || !Number.isInteger(reservedQty)) {
    throw new InventoryDomainError("Les quantités de stock doivent être des entiers.");
  }
  if (physicalQty < 0 || reservedQty < 0) {
    throw new InventoryDomainError("Les quantités physique et réservée ne peuvent pas être négatives.");
  }
  const available = physicalQty - reservedQty;
  if (available < 0) {
    throw new InventoryDomainError(
      `Incohérence de stock : réservé (${reservedQty}) supérieur au physique (${physicalQty}).`
    );
  }
  return available;
}

export function computeAlertLevel(availableQty: number, threshold: number): AlertLevel {
  if (availableQty === 0 || availableQty <= Math.max(1, Math.floor(threshold * 0.3))) {
    return "critical";
  }
  return "warning";
}

export function computeStockStatus(availableQty: number, threshold: number): StockStatus {
  if (availableQty > threshold) return "optimal";
  return computeAlertLevel(availableQty, threshold);
}

export interface MutableStockSnapshot {
  physicalQty: number;
  reservedQty: number;
  inTransitQty: number;
  damagedQuarantineQty: number;
  lowStockThreshold: number;
}

export function applyStockEntry(
  snapshot: MutableStockSnapshot,
  quantity: number,
  options: { isDamagedQuarantine: boolean }
): MutableStockSnapshot {
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new InventoryDomainError("La quantité d'entrée doit être un entier strictement positif.");
  }

  if (options.isDamagedQuarantine) {
    // Règle métier #15 : produit ouvert ou endommagé -> quarantaine, jamais vendable
    return {
      ...snapshot,
      damagedQuarantineQty: snapshot.damagedQuarantineQty + quantity,
    };
  }

  return {
    ...snapshot,
    physicalQty: snapshot.physicalQty + quantity,
  };
}

export function applyStockExit(
  snapshot: MutableStockSnapshot,
  quantity: number,
  reason: string
): MutableStockSnapshot {
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new InventoryDomainError("La quantité de sortie doit être un entier strictement positif.");
  }

  if (reason.toLowerCase().includes("transfert")) {
    throw new InventoryDomainError(
      "Les transferts inter-entrepôts doivent utiliser le workflow dédié aux transferts."
    );
  }

  const available = computeAvailableStock(snapshot.physicalQty, snapshot.reservedQty);
  if (available < quantity) {
    throw new InventoryDomainError(
      `Stock disponible insuffisant (disponible : ${available}, demandé : ${quantity}). Le stock réservé (${snapshot.reservedQty}) est protégé.`
    );
  }

  const nextPhysical = snapshot.physicalQty - quantity;
  computeAvailableStock(nextPhysical, snapshot.reservedQty);

  return {
    ...snapshot,
    physicalQty: nextPhysical,
  };
}

export function applyMovementReversal(
  snapshot: MutableStockSnapshot,
  movement: Pick<
    StockMovement,
    "movementType" | "quantity" | "stockBucket" | "destinationWarehouseId" | "sourceWarehouseId"
  >
): { next: MutableStockSnapshot; delta: number } {
  const allowed = new Set([
    "entry",
    "exit",
    "adjustment",
    "return_sellable",
    "return_quarantine",
  ]);
  if (!allowed.has(movement.movementType)) {
    throw new InventoryDomainError(
      `Le type de mouvement "${movement.movementType}" ne peut pas être contre-passé directement.`
    );
  }

  const isIncrease = Boolean(movement.destinationWarehouseId);
  const delta = isIncrease ? -movement.quantity : movement.quantity;

  if (movement.stockBucket === "quarantine") {
    const nextQuarantine = snapshot.damagedQuarantineQty + delta;
    if (nextQuarantine < 0) {
      throw new InventoryDomainError("Stock en quarantaine insuffisant pour effectuer la contre-passation.");
    }
    return {
      next: { ...snapshot, damagedQuarantineQty: nextQuarantine },
      delta,
    };
  }

  const available = computeAvailableStock(snapshot.physicalQty, snapshot.reservedQty);
  if (available + delta < 0) {
    throw new InventoryDomainError(
      "Stock disponible insuffisant : la contre-passation rendrait le stock disponible négatif."
    );
  }

  return {
    next: { ...snapshot, physicalQty: snapshot.physicalQty + delta },
    delta,
  };
}

export interface BundleComponentRequirement {
  componentProductId: string;
  componentName: string;
  componentSku: string;
  quantityPerBundle: number;
}

export function applyBundleAssembly(
  componentSnapshots: Map<string, MutableStockSnapshot>,
  requirements: BundleComponentRequirement[],
  bundleSnapshot: MutableStockSnapshot,
  bundleQty: number
): {
  updatedComponents: Map<string, MutableStockSnapshot>;
  updatedBundle: MutableStockSnapshot;
  consumedDetails: Array<{ componentProductId: string; consumedQty: number }>;
} {
  if (!Number.isInteger(bundleQty) || bundleQty <= 0) {
    throw new InventoryDomainError("La quantité de packs à assembler doit être positive.");
  }
  if (requirements.length === 0) {
    throw new InventoryDomainError("Ce pack ne possède aucun composant configuré.");
  }

  const updatedComponents = new Map<string, MutableStockSnapshot>();
  const consumedDetails: Array<{ componentProductId: string; consumedQty: number }> = [];

  for (const req of requirements) {
    const current = componentSnapshots.get(req.componentProductId);
    if (!current) {
      throw new InventoryDomainError(
        `Niveau de stock introuvable pour le composant ${req.componentName} (${req.componentSku}).`
      );
    }
    const needed = req.quantityPerBundle * bundleQty;
    const available = computeAvailableStock(current.physicalQty, current.reservedQty);
    if (available < needed) {
      throw new InventoryDomainError(
        `Composant insuffisant (${req.componentName} - ${req.componentSku}) : disponible ${available}, requis ${needed}.`
      );
    }
    updatedComponents.set(req.componentProductId, {
      ...current,
      physicalQty: current.physicalQty - needed,
    });
    consumedDetails.push({ componentProductId: req.componentProductId, consumedQty: needed });
  }

  return {
    updatedComponents,
    updatedBundle: {
      ...bundleSnapshot,
      physicalQty: bundleSnapshot.physicalQty + bundleQty,
    },
    consumedDetails,
  };
}

export function applyTransferDispatch(
  sourceSnapshot: MutableStockSnapshot,
  destSnapshot: MutableStockSnapshot,
  dispatchedQty: number
): { nextSource: MutableStockSnapshot; nextDest: MutableStockSnapshot } {
  if (!Number.isInteger(dispatchedQty) || dispatchedQty <= 0) {
    throw new InventoryDomainError("La quantité expédiée doit être positive.");
  }
  const sourceAvailable = computeAvailableStock(sourceSnapshot.physicalQty, sourceSnapshot.reservedQty);
  if (sourceAvailable < dispatchedQty) {
    throw new InventoryDomainError(
      `Stock source insuffisant pour expédition (disponible : ${sourceAvailable}, expédié : ${dispatchedQty}).`
    );
  }

  return {
    nextSource: {
      ...sourceSnapshot,
      physicalQty: sourceSnapshot.physicalQty - dispatchedQty,
    },
    nextDest: {
      ...destSnapshot,
      inTransitQty: destSnapshot.inTransitQty + dispatchedQty,
    },
  };
}

export function applyTransferReceipt(
  destSnapshot: MutableStockSnapshot,
  dispatchedQty: number,
  receivedQty: number,
  discrepancyReason?: string | null
): {
  nextDest: MutableStockSnapshot;
  discrepancyQty: number;
  hasDiscrepancy: boolean;
} {
  if (!Number.isInteger(receivedQty) || receivedQty < 0 || receivedQty > dispatchedQty) {
    throw new InventoryDomainError(
      `La quantité reçue (${receivedQty}) doit être comprise entre 0 et la quantité expédiée (${dispatchedQty}).`
    );
  }

  const discrepancyQty = dispatchedQty - receivedQty;
  const hasDiscrepancy = discrepancyQty !== 0;

  if (hasDiscrepancy && (!discrepancyReason || discrepancyReason.trim().length < 3)) {
    throw new InventoryDomainError(
      "Un motif d'écart explicite est obligatoire lorsque la quantité reçue diffère de la quantité expédiée."
    );
  }

  return {
    nextDest: {
      ...destSnapshot,
      inTransitQty: Math.max(0, destSnapshot.inTransitQty - dispatchedQty),
      physicalQty: destSnapshot.physicalQty + receivedQty,
    },
    discrepancyQty,
    hasDiscrepancy,
  };
}

export function applyOrderReservation(
  snapshot: MutableStockSnapshot,
  orderQty: number
): MutableStockSnapshot {
  if (!Number.isInteger(orderQty) || orderQty <= 0) {
    throw new InventoryDomainError("La quantité commandée doit être positive.");
  }
  const available = computeAvailableStock(snapshot.physicalQty, snapshot.reservedQty);
  if (available < orderQty) {
    throw new InventoryDomainError(
      `Stock insuffisant dans l'entrepôt commercial pour réserver ${orderQty} unité(s) (disponible : ${available}).`
    );
  }
  return {
    ...snapshot,
    reservedQty: snapshot.reservedQty + orderQty,
  };
}

export function applyOrderDelivery(
  snapshot: MutableStockSnapshot,
  orderQty: number
): MutableStockSnapshot {
  if (snapshot.reservedQty < orderQty || snapshot.physicalQty < orderQty) {
    throw new InventoryDomainError("Réservation insuffisante pour finaliser la livraison.");
  }
  return {
    ...snapshot,
    physicalQty: snapshot.physicalQty - orderQty,
    reservedQty: snapshot.reservedQty - orderQty,
  };
}

export function applyOrderCancellation(
  snapshot: MutableStockSnapshot,
  orderQty: number
): MutableStockSnapshot {
  return {
    ...snapshot,
    reservedQty: Math.max(0, snapshot.reservedQty - orderQty),
  };
}

export function applyOrderReturn(
  snapshot: MutableStockSnapshot,
  orderItem: Pick<OrderItem, "productId" | "quantity">,
  returnedQty: number,
  condition: "intact" | "damaged" | "opened"
): { next: MutableStockSnapshot; bucket: "sellable" | "quarantine" } {
  if (!Number.isInteger(returnedQty) || returnedQty <= 0 || returnedQty > orderItem.quantity) {
    throw new InventoryDomainError(
      `Quantité retournée invalide (${returnedQty}) par rapport à la commande d'origine (${orderItem.quantity}).`
    );
  }
  if (condition === "intact") {
    return {
      next: { ...snapshot, physicalQty: snapshot.physicalQty + returnedQty },
      bucket: "sellable",
    };
  }
  return {
    next: {
      ...snapshot,
      damagedQuarantineQty: snapshot.damagedQuarantineQty + returnedQty,
    },
    bucket: "quarantine",
  };
}

/**
 * Synchronise la liste des alertes sans jamais créer de doublon actif pour un même (produit, entrepôt).
 */
export function reconcileAlertsForLevel(
  alerts: StockAlert[],
  level: StockLevel,
  nowIso: string
): StockAlert[] {
  const available = computeAvailableStock(level.physicalQty, level.reservedQty);
  const existingIdx = alerts.findIndex(
    (a) =>
      a.productId === level.productId &&
      a.warehouseId === level.warehouseId &&
      (a.status === "active" || a.status === "acknowledged")
  );

  if (available <= level.lowStockThreshold) {
    const alertLevel = computeAlertLevel(available, level.lowStockThreshold);
    if (existingIdx >= 0) {
      const updated = [...alerts];
      updated[existingIdx] = {
        ...updated[existingIdx],
        alertLevel,
        physicalQty: level.physicalQty,
        reservedQty: level.reservedQty,
        availableQty: available,
        inTransitQty: level.inTransitQty,
        threshold: level.lowStockThreshold,
      };
      return updated;
    }

    const created: StockAlert = {
      id: `alt-${level.productId.slice(-4)}-${level.warehouseId.slice(-4)}-${Date.now()}`,
      productId: level.productId,
      productSku: level.productSku,
      productName: level.productName,
      categoryName: level.categoryName,
      warehouseId: level.warehouseId,
      warehouseName: level.warehouseName,
      warehouseType: level.warehouseType,
      alertLevel,
      status: "active",
      physicalQty: level.physicalQty,
      reservedQty: level.reservedQty,
      availableQty: available,
      inTransitQty: level.inTransitQty,
      threshold: level.lowStockThreshold,
      triggeredAt: nowIso,
      acknowledgedByName: null,
      acknowledgedAt: null,
      resolvedAt: null,
      notes: null,
    };
    return [created, ...alerts];
  }

  if (existingIdx >= 0) {
    const updated = [...alerts];
    updated[existingIdx] = {
      ...updated[existingIdx],
      status: "resolved",
      resolvedAt: nowIso,
      physicalQty: level.physicalQty,
      reservedQty: level.reservedQty,
      availableQty: available,
      inTransitQty: level.inTransitQty,
      threshold: level.lowStockThreshold,
    };
    return updated;
  }

  return alerts;
}

/**
 * Verrou asynchrone par clé (ex: stock_level ou entrepôt) pour sérialiser les mutations concurrentes.
 */
export class KeyedMutex {
  private queues = new Map<string, Promise<void>>();

  async runExclusive<T>(keys: string[], task: () => Promise<T> | T): Promise<T> {
    const sortedKeys = Array.from(new Set(keys)).sort();
    const acquireAll = async (idx: number): Promise<T> => {
      if (idx >= sortedKeys.length) {
        return await task();
      }
      const key = sortedKeys[idx];
      const previous = this.queues.get(key) ?? Promise.resolve();
      let release!: () => void;
      const current = new Promise<void>((resolve) => {
        release = resolve;
      });
      const chained = previous.then(() => current);
      this.queues.set(key, chained);

      await previous;
      try {
        return await acquireAll(idx + 1);
      } finally {
        release();
        if (this.queues.get(key) === chained) {
          this.queues.delete(key);
        }
      }
    };

    return acquireAll(0);
  }
}
