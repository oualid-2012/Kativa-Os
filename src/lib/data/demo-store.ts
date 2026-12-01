import { cookies } from "next/headers";
import type {
  BundleComponent,
  Order,
  Product,
  ProductCategory,
  SessionUser,
  StockAlert,
  StockLevel,
  StockMovement,
  StockMovementType,
  StockTransfer,
  Warehouse,
} from "@/types/inventory";
import {
  applyBundleAssembly,
  applyMovementReversal,
  applyOrderCancellation,
  applyOrderDelivery,
  applyOrderReservation,
  applyOrderReturn,
  applyStockEntry,
  applyStockExit,
  applyTransferDispatch,
  applyTransferReceipt,
  computeAvailableStock,
  computeStockStatus,
  InventoryDomainError,
  KeyedMutex,
  reconcileAlertsForLevel,
  type MutableStockSnapshot,
} from "@/lib/inventory/rules";
import { slugify } from "@/lib/utils";
import {
  createInitialDemoAlerts,
  createInitialDemoMovements,
  createInitialDemoOrders,
  createInitialDemoProducts,
  createInitialDemoStockLevels,
  createInitialDemoTransfers,
  DEMO_CATEGORIES,
  DEMO_USERS,
  DEMO_WAREHOUSES,
} from "./demo-data";

export const DEMO_ROLE_COOKIE = "kativa_demo_persona";

export interface DemoStoreState {
  categories: ProductCategory[];
  warehouses: Warehouse[];
  products: Product[];
  stockLevels: StockLevel[];
  movements: StockMovement[];
  alerts: StockAlert[];
  transfers: StockTransfer[];
  orders: Order[];
  movementSeq: number;
  transferSeq: number;
  orderSeq: number;
  mutex: KeyedMutex;
}

const globalForDemo = globalThis as unknown as {
  __kativaDemoStore?: DemoStoreState;
};

function createFreshState(): DemoStoreState {
  const products = createInitialDemoProducts();
  const stockLevels = createInitialDemoStockLevels(products);
  const alerts = createInitialDemoAlerts(stockLevels);
  return {
    categories: [...DEMO_CATEGORIES],
    warehouses: [...DEMO_WAREHOUSES],
    products,
    stockLevels,
    movements: createInitialDemoMovements(),
    alerts,
    transfers: createInitialDemoTransfers(),
    orders: createInitialDemoOrders(),
    movementSeq: 1008,
    transferSeq: 105,
    orderSeq: 2003,
    mutex: new KeyedMutex(),
  };
}

export function getDemoStore(): DemoStoreState {
  if (!globalForDemo.__kativaDemoStore) {
    globalForDemo.__kativaDemoStore = createFreshState();
  }
  return globalForDemo.__kativaDemoStore;
}

export function resetDemoStore(): DemoStoreState {
  globalForDemo.__kativaDemoStore = createFreshState();
  return globalForDemo.__kativaDemoStore;
}

export async function getDemoSessionUser(): Promise<SessionUser> {
  try {
    const cookieStore = await cookies();
    const persona = cookieStore.get(DEMO_ROLE_COOKIE)?.value;
    if (persona && persona in DEMO_USERS) {
      return DEMO_USERS[persona];
    }
  } catch {
    // Hors contexte requête HTTP (ex: tests unitaires)
  }
  return DEMO_USERS.admin;
}

export function canUserAccessWarehouse(user: SessionUser, warehouseId: string): boolean {
  if (user.role === "admin") return true;
  return user.assignedWarehouseIds.includes(warehouseId);
}

function toMutableSnapshot(level: StockLevel): MutableStockSnapshot {
  return {
    physicalQty: level.physicalQty,
    reservedQty: level.reservedQty,
    inTransitQty: level.inTransitQty,
    damagedQuarantineQty: level.damagedQuarantineQty,
    lowStockThreshold: level.lowStockThreshold,
  };
}

function applySnapshotToLevel(level: StockLevel, snap: MutableStockSnapshot, nowIso: string): StockLevel {
  const availableQty = computeAvailableStock(snap.physicalQty, snap.reservedQty);
  return {
    ...level,
    physicalQty: snap.physicalQty,
    reservedQty: snap.reservedQty,
    availableQty,
    inTransitQty: snap.inTransitQty,
    damagedQuarantineQty: snap.damagedQuarantineQty,
    lowStockThreshold: snap.lowStockThreshold,
    stockStatus: computeStockStatus(availableQty, snap.lowStockThreshold),
    updatedAt: nowIso,
  };
}

function getOrCreateLevel(
  state: DemoStoreState,
  product: Product,
  warehouse: Warehouse
): { level: StockLevel; index: number } {
  const idx = state.stockLevels.findIndex(
    (l) => l.productId === product.id && l.warehouseId === warehouse.id
  );
  if (idx >= 0) {
    return { level: state.stockLevels[idx], index: idx };
  }
  const newLevel: StockLevel = {
    id: `lvl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    productId: product.id,
    productSku: product.sku,
    productName: product.name,
    categoryId: product.categoryId,
    categoryName: product.categoryName,
    formatVolume: product.formatVolume,
    productType: product.productType,
    productStatus: product.status,
    imageUrl: product.imageUrl,
    warehouseId: warehouse.id,
    warehouseCode: warehouse.code,
    warehouseName: warehouse.name,
    warehouseType: warehouse.type,
    physicalQty: 0,
    reservedQty: 0,
    availableQty: 0,
    inTransitQty: 0,
    damagedQuarantineQty: 0,
    lowStockThreshold: 10,
    stockStatus: "critical",
    updatedAt: new Date().toISOString(),
  };
  state.stockLevels.push(newLevel);
  return { level: newLevel, index: state.stockLevels.length - 1 };
}

function nextMovementNumber(state: DemoStoreState): string {
  const num = state.movementSeq++;
  return `MVT-2026-${String(num).padStart(5, "0")}`;
}

export async function demoCreateProduct(
  user: SessionUser,
  input: {
    sku: string;
    name: string;
    categoryId: string;
    formatVolume: string;
    productType: "individual" | "bundle";
    description: string;
    sellingPriceMad: number;
    costPriceMad?: number | null;
    status: "active" | "draft" | "archived";
    imageUrl?: string;
    bundleComponents?: Array<{ componentProductId: string; quantity: number }>;
  }
): Promise<Product> {
  if (user.role !== "admin") {
    throw new InventoryDomainError("Seul un administrateur peut créer un produit.");
  }
  const state = getDemoStore();
  if (state.products.some((p) => p.sku.toUpperCase() === input.sku.toUpperCase())) {
    throw new InventoryDomainError(`Le SKU ${input.sku} existe déjà.`);
  }
  const category = state.categories.find((c) => c.id === input.categoryId);
  if (!category) {
    throw new InventoryDomainError("Catégorie introuvable.");
  }
  const nowIso = new Date().toISOString();
  const id = `prod-${Date.now()}`;

  const bundleComponents: BundleComponent[] | undefined =
    input.productType === "bundle"
      ? (input.bundleComponents ?? []).map((bc, i) => {
          const comp = state.products.find((p) => p.id === bc.componentProductId);
          if (!comp) throw new InventoryDomainError("Composant de pack introuvable.");
          return {
            id: `bc-${Date.now()}-${i}`,
            bundleProductId: id,
            componentProductId: comp.id,
            componentSku: comp.sku,
            componentName: comp.name,
            componentFormatVolume: comp.formatVolume,
            quantity: bc.quantity,
          };
        })
      : undefined;

  const created: Product = {
    id,
    sku: input.sku.toUpperCase(),
    name: input.name,
    slug: `${slugify(input.name)}-${Date.now().toString().slice(-4)}`,
    categoryId: category.id,
    categoryName: category.name,
    formatVolume: input.formatVolume,
    productType: input.productType,
    description: input.description,
    sellingPriceMad: input.sellingPriceMad,
    costPriceMad: input.costPriceMad ?? null,
    status: input.status,
    imageUrl: input.imageUrl || "/products/default-product.svg",
    isReferenced: false,
    createdAt: nowIso,
    updatedAt: nowIso,
    bundleComponents,
  };

  state.products.unshift(created);
  // Initialise une ligne à 0 au Dépôt principal pour suivi immédiat
  const mainWh = state.warehouses.find((w) => w.type === "main");
  if (mainWh) {
    const { level } = getOrCreateLevel(state, created, mainWh);
    state.alerts = reconcileAlertsForLevel(state.alerts, level, nowIso);
  }
  return created;
}

export async function demoUpdateProduct(
  user: SessionUser,
  input: {
    id: string;
    name?: string;
    categoryId?: string;
    formatVolume?: string;
    description?: string;
    sellingPriceMad?: number;
    costPriceMad?: number | null;
    status?: "active" | "draft" | "archived";
    imageUrl?: string;
  }
): Promise<Product> {
  if (user.role !== "admin") {
    throw new InventoryDomainError("Seul un administrateur peut modifier une fiche produit.");
  }
  const state = getDemoStore();
  const idx = state.products.findIndex((p) => p.id === input.id);
  if (idx < 0) throw new InventoryDomainError("Produit introuvable.");

  const current = state.products[idx];
  const category = input.categoryId
    ? state.categories.find((c) => c.id === input.categoryId)
    : undefined;

  const updated: Product = {
    ...current,
    name: input.name ?? current.name,
    categoryId: category ? category.id : current.categoryId,
    categoryName: category ? category.name : current.categoryName,
    formatVolume: input.formatVolume ?? current.formatVolume,
    description: input.description ?? current.description,
    sellingPriceMad: input.sellingPriceMad ?? current.sellingPriceMad,
    costPriceMad:
      input.costPriceMad !== undefined ? input.costPriceMad : current.costPriceMad,
    status: input.status ?? current.status,
    imageUrl: input.imageUrl ?? current.imageUrl,
    updatedAt: new Date().toISOString(),
  };

  state.products[idx] = updated;
  state.stockLevels = state.stockLevels.map((lvl) =>
    lvl.productId === updated.id
      ? {
          ...lvl,
          productName: updated.name,
          categoryId: updated.categoryId,
          categoryName: updated.categoryName,
          formatVolume: updated.formatVolume,
          productStatus: updated.status,
          imageUrl: updated.imageUrl,
        }
      : lvl
  );
  return updated;
}

export async function demoArchiveProduct(user: SessionUser, productId: string): Promise<Product> {
  return demoUpdateProduct(user, { id: productId, status: "archived" });
}

export async function demoPerformStockEntry(
  user: SessionUser,
  input: {
    productId: string;
    warehouseId: string;
    quantity: number;
    reason: string;
    isDamagedQuarantine: boolean;
    referenceCode?: string;
    notes?: string;
  }
): Promise<StockMovement> {
  if (user.role !== "admin" && user.role !== "warehouse") {
    throw new InventoryDomainError("Seul un administrateur ou gestionnaire d'entrepôt peut enregistrer une entrée.");
  }
  if (!canUserAccessWarehouse(user, input.warehouseId)) {
    throw new InventoryDomainError("Accès refusé à l'entrepôt de destination.");
  }
  const state = getDemoStore();
  return state.mutex.runExclusive([`stock:${input.productId}:${input.warehouseId}`], () => {
    const product = state.products.find((p) => p.id === input.productId);
    const warehouse = state.warehouses.find((w) => w.id === input.warehouseId);
    if (!product || !warehouse) throw new InventoryDomainError("Produit ou entrepôt introuvable.");
    if (product.status === "archived" && !input.isDamagedQuarantine) {
      throw new InventoryDomainError("Un produit archivé ne peut pas recevoir de stock vendable.");
    }

    const { level, index } = getOrCreateLevel(state, product, warehouse);
    const nextSnap = applyStockEntry(toMutableSnapshot(level), input.quantity, {
      isDamagedQuarantine: input.isDamagedQuarantine,
    });
    const nowIso = new Date().toISOString();
    const updatedLevel = applySnapshotToLevel(level, nextSnap, nowIso);
    state.stockLevels[index] = updatedLevel;
    state.alerts = reconcileAlertsForLevel(state.alerts, updatedLevel, nowIso);

    let movementType: StockMovementType = "entry";
    if (input.isDamagedQuarantine) {
      movementType = "return_quarantine";
    } else if (input.reason.toLowerCase().includes("retour")) {
      movementType = "return_sellable";
    } else if (input.reason.toLowerCase().includes("ajustement")) {
      movementType = "adjustment";
    }

    const movement: StockMovement = {
      id: `mvt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      movementNumber: nextMovementNumber(state),
      productId: product.id,
      productSku: product.sku,
      productName: product.name,
      movementType,
      sourceWarehouseId: null,
      sourceWarehouseName: null,
      destinationWarehouseId: warehouse.id,
      destinationWarehouseName: warehouse.name,
      quantity: input.quantity,
      stockBucket: input.isDamagedQuarantine ? "quarantine" : "sellable",
      reason: input.isDamagedQuarantine
        ? `${input.reason} — Placé en quarantaine (non vendable)`
        : input.reason,
      referenceType: "manual_entry",
      referenceId: null,
      referenceCode: input.referenceCode?.trim() || null,
      reversedMovementId: null,
      isReversed: false,
      notes: input.notes?.trim() || null,
      performedBy: user.id,
      performedByName: user.fullName,
      createdAt: nowIso,
    };

    state.movements.unshift(movement);
    product.isReferenced = true;
    return movement;
  });
}

export async function demoPerformStockExit(
  user: SessionUser,
  input: {
    productId: string;
    warehouseId: string;
    quantity: number;
    reason: string;
    referenceCode?: string;
    notes?: string;
  }
): Promise<StockMovement> {
  if (user.role !== "admin" && user.role !== "warehouse") {
    throw new InventoryDomainError("Seul un administrateur ou gestionnaire d'entrepôt peut enregistrer une sortie manuelle.");
  }
  if (!canUserAccessWarehouse(user, input.warehouseId)) {
    throw new InventoryDomainError("Accès refusé à l'entrepôt source.");
  }

  const state = getDemoStore();
  return state.mutex.runExclusive([`stock:${input.productId}:${input.warehouseId}`], () => {
    const product = state.products.find((p) => p.id === input.productId);
    const warehouse = state.warehouses.find((w) => w.id === input.warehouseId);
    if (!product || !warehouse) throw new InventoryDomainError("Produit ou entrepôt introuvable.");

    const { level, index } = getOrCreateLevel(state, product, warehouse);
    const nextSnap = applyStockExit(toMutableSnapshot(level), input.quantity, input.reason);
    const nowIso = new Date().toISOString();
    const updatedLevel = applySnapshotToLevel(level, nextSnap, nowIso);
    state.stockLevels[index] = updatedLevel;
    state.alerts = reconcileAlertsForLevel(state.alerts, updatedLevel, nowIso);

    const movement: StockMovement = {
      id: `mvt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      movementNumber: nextMovementNumber(state),
      productId: product.id,
      productSku: product.sku,
      productName: product.name,
      movementType: "exit",
      sourceWarehouseId: warehouse.id,
      sourceWarehouseName: warehouse.name,
      destinationWarehouseId: null,
      destinationWarehouseName: null,
      quantity: input.quantity,
      stockBucket: "sellable",
      reason: input.reason,
      referenceType: "manual_exit",
      referenceId: null,
      referenceCode: input.referenceCode?.trim() || null,
      reversedMovementId: null,
      isReversed: false,
      notes: input.notes?.trim() || null,
      performedBy: user.id,
      performedByName: user.fullName,
      createdAt: nowIso,
    };

    state.movements.unshift(movement);
    product.isReferenced = true;
    return movement;
  });
}

export async function demoReverseMovement(
  user: SessionUser,
  input: { movementId: string; reason: string; notes?: string }
): Promise<StockMovement> {
  if (user.role !== "admin") {
    throw new InventoryDomainError("Seul un administrateur peut contre-passer un mouvement confirmé.");
  }
  const state = getDemoStore();
  const orig = state.movements.find((m) => m.id === input.movementId);
  if (!orig) throw new InventoryDomainError("Mouvement introuvable.");
  if (orig.isReversed) {
    throw new InventoryDomainError("Ce mouvement a déjà fait l'objet d'une contre-passation.");
  }

  const targetWhId = orig.destinationWarehouseId ?? orig.sourceWarehouseId;
  if (!targetWhId) throw new InventoryDomainError("Entrepôt introuvable pour ce mouvement.");

  return state.mutex.runExclusive([`stock:${orig.productId}:${targetWhId}`], () => {
    const product = state.products.find((p) => p.id === orig.productId);
    const warehouse = state.warehouses.find((w) => w.id === targetWhId);
    if (!product || !warehouse) throw new InventoryDomainError("Produit ou entrepôt introuvable.");

    const { level, index } = getOrCreateLevel(state, product, warehouse);
    const { next, delta } = applyMovementReversal(toMutableSnapshot(level), orig);
    const nowIso = new Date().toISOString();
    const updatedLevel = applySnapshotToLevel(level, next, nowIso);
    state.stockLevels[index] = updatedLevel;
    state.alerts = reconcileAlertsForLevel(state.alerts, updatedLevel, nowIso);

    orig.isReversed = true;

    const reversal: StockMovement = {
      id: `mvt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      movementNumber: nextMovementNumber(state),
      productId: orig.productId,
      productSku: orig.productSku,
      productName: orig.productName,
      movementType: "reversal",
      sourceWarehouseId: delta < 0 ? targetWhId : null,
      sourceWarehouseName: delta < 0 ? warehouse.name : null,
      destinationWarehouseId: delta > 0 ? targetWhId : null,
      destinationWarehouseName: delta > 0 ? warehouse.name : null,
      quantity: orig.quantity,
      stockBucket: orig.stockBucket,
      reason: `Contre-passation ${orig.movementNumber} : ${input.reason}`,
      referenceType: "reversal",
      referenceId: orig.id,
      referenceCode: orig.movementNumber,
      reversedMovementId: orig.id,
      isReversed: false,
      notes: input.notes?.trim() || null,
      performedBy: user.id,
      performedByName: user.fullName,
      createdAt: nowIso,
    };

    state.movements.unshift(reversal);
    return reversal;
  });
}

export async function demoAssembleBundle(
  user: SessionUser,
  input: {
    bundleProductId: string;
    warehouseId: string;
    quantity: number;
    referenceCode?: string;
    notes?: string;
  }
): Promise<StockMovement> {
  if (user.role !== "admin" && user.role !== "warehouse") {
    throw new InventoryDomainError("Accès refusé pour assembler des packs.");
  }
  if (!canUserAccessWarehouse(user, input.warehouseId)) {
    throw new InventoryDomainError("Accès refusé à cet entrepôt.");
  }

  const state = getDemoStore();
  const bundle = state.products.find((p) => p.id === input.bundleProductId);
  const warehouse = state.warehouses.find((w) => w.id === input.warehouseId);
  if (!bundle || bundle.productType !== "bundle" || !warehouse) {
    throw new InventoryDomainError("Pack bundle ou entrepôt introuvable.");
  }
  const components = bundle.bundleComponents ?? [];
  const lockKeys = [
    `stock:${bundle.id}:${warehouse.id}`,
    ...components.map((c) => `stock:${c.componentProductId}:${warehouse.id}`),
  ];

  return state.mutex.runExclusive(lockKeys, () => {
    const compSnapshots = new Map<string, MutableStockSnapshot>();
    const compRefs = new Map<string, { product: Product; index: number; level: StockLevel }>();

    for (const c of components) {
      const compProd = state.products.find((p) => p.id === c.componentProductId);
      if (!compProd) throw new InventoryDomainError(`Composant ${c.componentSku} introuvable.`);
      const found = getOrCreateLevel(state, compProd, warehouse);
      compSnapshots.set(c.componentProductId, toMutableSnapshot(found.level));
      compRefs.set(c.componentProductId, { product: compProd, ...found });
    }

    const bundleEntry = getOrCreateLevel(state, bundle, warehouse);
    const result = applyBundleAssembly(
      compSnapshots,
      components.map((c) => ({
        componentProductId: c.componentProductId,
        componentName: c.componentName,
        componentSku: c.componentSku,
        quantityPerBundle: c.quantity,
      })),
      toMutableSnapshot(bundleEntry.level),
      input.quantity
    );

    const nowIso = new Date().toISOString();
    const refCode = input.referenceCode?.trim() || `ASM-${bundle.sku}`;

    for (const { componentProductId, consumedQty } of result.consumedDetails) {
      const ref = compRefs.get(componentProductId)!;
      const updatedCompLvl = applySnapshotToLevel(
        ref.level,
        result.updatedComponents.get(componentProductId)!,
        nowIso
      );
      state.stockLevels[ref.index] = updatedCompLvl;
      state.alerts = reconcileAlertsForLevel(state.alerts, updatedCompLvl, nowIso);
      ref.product.isReferenced = true;

      state.movements.unshift({
        id: `mvt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        movementNumber: nextMovementNumber(state),
        productId: ref.product.id,
        productSku: ref.product.sku,
        productName: ref.product.name,
        movementType: "bundle_assembly_out",
        sourceWarehouseId: warehouse.id,
        sourceWarehouseName: warehouse.name,
        destinationWarehouseId: null,
        destinationWarehouseName: null,
        quantity: consumedQty,
        stockBucket: "sellable",
        reason: `Consommation assemblage ${bundle.sku}`,
        referenceType: "bundle_assembly",
        referenceId: bundle.id,
        referenceCode: refCode,
        reversedMovementId: null,
        isReversed: false,
        notes: input.notes?.trim() || null,
        performedBy: user.id,
        performedByName: user.fullName,
        createdAt: nowIso,
      });
    }

    const updatedBundleLvl = applySnapshotToLevel(bundleEntry.level, result.updatedBundle, nowIso);
    state.stockLevels[bundleEntry.index] = updatedBundleLvl;
    state.alerts = reconcileAlertsForLevel(state.alerts, updatedBundleLvl, nowIso);
    bundle.isReferenced = true;

    const inMovement: StockMovement = {
      id: `mvt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      movementNumber: nextMovementNumber(state),
      productId: bundle.id,
      productSku: bundle.sku,
      productName: bundle.name,
      movementType: "bundle_assembly_in",
      sourceWarehouseId: null,
      sourceWarehouseName: null,
      destinationWarehouseId: warehouse.id,
      destinationWarehouseName: warehouse.name,
      quantity: input.quantity,
      stockBucket: "sellable",
      reason: `Assemblage pack terminé (${input.quantity}x)`,
      referenceType: "bundle_assembly",
      referenceId: bundle.id,
      referenceCode: refCode,
      reversedMovementId: null,
      isReversed: false,
      notes: input.notes?.trim() || null,
      performedBy: user.id,
      performedByName: user.fullName,
      createdAt: nowIso,
    };
    state.movements.unshift(inMovement);
    return inMovement;
  });
}

export async function demoUpdateThreshold(
  user: SessionUser,
  input: { productId: string; warehouseId: string; threshold: number }
): Promise<StockLevel> {
  if (user.role !== "admin" && user.role !== "warehouse") {
    throw new InventoryDomainError("Accès refusé pour modifier le seuil d'alerte.");
  }
  if (!canUserAccessWarehouse(user, input.warehouseId)) {
    throw new InventoryDomainError("Accès refusé à cet entrepôt.");
  }

  const state = getDemoStore();
  return state.mutex.runExclusive([`stock:${input.productId}:${input.warehouseId}`], () => {
    const product = state.products.find((p) => p.id === input.productId);
    const warehouse = state.warehouses.find((w) => w.id === input.warehouseId);
    if (!product || !warehouse) throw new InventoryDomainError("Produit ou entrepôt introuvable.");

    const { level, index } = getOrCreateLevel(state, product, warehouse);
    const nowIso = new Date().toISOString();
    const updated = applySnapshotToLevel(
      level,
      { ...toMutableSnapshot(level), lowStockThreshold: input.threshold },
      nowIso
    );
    state.stockLevels[index] = updated;
    state.alerts = reconcileAlertsForLevel(state.alerts, updated, nowIso);
    return updated;
  });
}

export async function demoAcknowledgeAlert(
  user: SessionUser,
  alertId: string
): Promise<StockAlert> {
  const state = getDemoStore();
  const idx = state.alerts.findIndex((a) => a.id === alertId);
  if (idx < 0) throw new InventoryDomainError("Alerte introuvable.");
  const alert = state.alerts[idx];
  if (!canUserAccessWarehouse(user, alert.warehouseId)) {
    throw new InventoryDomainError("Accès refusé à cette alerte.");
  }
  if (alert.status !== "active") return alert;

  const updated: StockAlert = {
    ...alert,
    status: "acknowledged",
    acknowledgedByName: user.fullName,
    acknowledgedAt: new Date().toISOString(),
  };
  state.alerts[idx] = updated;
  return updated;
}

export async function demoCreateTransfer(
  user: SessionUser,
  input: {
    sourceWarehouseId: string;
    destinationWarehouseId: string;
    items: Array<{ productId: string; quantity: number }>;
    notes?: string;
  }
): Promise<StockTransfer> {
  if (input.sourceWarehouseId === input.destinationWarehouseId) {
    throw new InventoryDomainError("L'entrepôt source et l'entrepôt destination doivent être différents.");
  }
  if (
    user.role !== "admin" &&
    !canUserAccessWarehouse(user, input.destinationWarehouseId) &&
    !canUserAccessWarehouse(user, input.sourceWarehouseId)
  ) {
    throw new InventoryDomainError("Accès refusé pour créer cette demande de transfert.");
  }

  const state = getDemoStore();
  const src = state.warehouses.find((w) => w.id === input.sourceWarehouseId);
  const dst = state.warehouses.find((w) => w.id === input.destinationWarehouseId);
  if (!src || !dst) throw new InventoryDomainError("Entrepôt introuvable.");

  const nowIso = new Date().toISOString();
  const transferId = `trf-${Date.now()}`;
  const transferNumber = `TRF-2026-${String(state.transferSeq++).padStart(4, "0")}`;

  const transfer: StockTransfer = {
    id: transferId,
    transferNumber,
    sourceWarehouseId: src.id,
    sourceWarehouseName: src.name,
    destinationWarehouseId: dst.id,
    destinationWarehouseName: dst.name,
    status: "requested",
    requestedByName: user.fullName,
    approvedByName: null,
    dispatchedByName: null,
    receivedByName: null,
    requestedAt: nowIso,
    approvedAt: null,
    preparingAt: null,
    dispatchedAt: null,
    receivedAt: null,
    notes: input.notes?.trim() || null,
    hasDiscrepancy: false,
    discrepancyNotes: null,
    items: input.items.map((item, idx) => {
      const product = state.products.find((p) => p.id === item.productId);
      if (!product) throw new InventoryDomainError("Produit introuvable dans la demande de transfert.");
      return {
        id: `trfi-${Date.now()}-${idx}`,
        transferId,
        productId: product.id,
        productSku: product.sku,
        productName: product.name,
        requestedQty: item.quantity,
        approvedQty: item.quantity,
        dispatchedQty: 0,
        receivedQty: 0,
        discrepancyQty: 0,
        discrepancyReason: null,
      };
    }),
  };

  state.transfers.unshift(transfer);
  return transfer;
}

export async function demoTransitionTransfer(
  user: SessionUser,
  input: {
    transferId: string;
    nextStatus: "approved" | "preparing" | "dispatched" | "received" | "cancelled";
    items?: Array<{ productId: string; quantity: number; discrepancyReason?: string }>;
    discrepancyNotes?: string;
  }
): Promise<StockTransfer> {
  const state = getDemoStore();
  const idx = state.transfers.findIndex((t) => t.id === input.transferId);
  if (idx < 0) throw new InventoryDomainError("Transfert introuvable.");
  const transfer = state.transfers[idx];

  const lockKeys = [
    `transfer:${transfer.id}`,
    ...transfer.items.flatMap((it) => [
      `stock:${it.productId}:${transfer.sourceWarehouseId}`,
      `stock:${it.productId}:${transfer.destinationWarehouseId}`,
    ]),
  ];

  return state.mutex.runExclusive(lockKeys, () => {
    const nowIso = new Date().toISOString();

    if (input.nextStatus === "approved") {
      if (transfer.status !== "requested") {
        throw new InventoryDomainError("Seul un transfert demandé peut être approuvé.");
      }
      if (user.role !== "admin") {
        throw new InventoryDomainError("Seul un administrateur peut approuver un transfert.");
      }
      transfer.status = "approved";
      transfer.approvedByName = user.fullName;
      transfer.approvedAt = nowIso;
      return transfer;
    }

    if (input.nextStatus === "preparing") {
      if (transfer.status !== "approved") {
        throw new InventoryDomainError("Le transfert doit être approuvé avant mise en préparation.");
      }
      if (user.role !== "admin" && !canUserAccessWarehouse(user, transfer.sourceWarehouseId)) {
        throw new InventoryDomainError("Accès refusé pour préparer depuis cet entrepôt.");
      }
      transfer.status = "preparing";
      transfer.preparingAt = nowIso;
      return transfer;
    }

    if (input.nextStatus === "dispatched") {
      if (transfer.status !== "approved" && transfer.status !== "preparing") {
        throw new InventoryDomainError("Le transfert doit être approuvé ou en préparation pour être expédié.");
      }
      if (user.role !== "admin" && !canUserAccessWarehouse(user, transfer.sourceWarehouseId)) {
        throw new InventoryDomainError("Accès refusé pour expédier ce transfert.");
      }

      const srcWh = state.warehouses.find((w) => w.id === transfer.sourceWarehouseId)!;
      const dstWh = state.warehouses.find((w) => w.id === transfer.destinationWarehouseId)!;

      for (const item of transfer.items) {
        const override = input.items?.find((p) => p.productId === item.productId);
        const qtyToShip = override ? override.quantity : item.approvedQty;
        const product = state.products.find((p) => p.id === item.productId)!;
        const srcEntry = getOrCreateLevel(state, product, srcWh);
        const dstEntry = getOrCreateLevel(state, product, dstWh);

        const { nextSource, nextDest } = applyTransferDispatch(
          toMutableSnapshot(srcEntry.level),
          toMutableSnapshot(dstEntry.level),
          qtyToShip
        );

        const updatedSrc = applySnapshotToLevel(srcEntry.level, nextSource, nowIso);
        const updatedDst = applySnapshotToLevel(dstEntry.level, nextDest, nowIso);
        state.stockLevels[srcEntry.index] = updatedSrc;
        state.stockLevels[dstEntry.index] = updatedDst;
        state.alerts = reconcileAlertsForLevel(state.alerts, updatedSrc, nowIso);

        item.dispatchedQty = qtyToShip;
        product.isReferenced = true;

        state.movements.unshift({
          id: `mvt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          movementNumber: nextMovementNumber(state),
          productId: product.id,
          productSku: product.sku,
          productName: product.name,
          movementType: "transfer_out",
          sourceWarehouseId: srcWh.id,
          sourceWarehouseName: srcWh.name,
          destinationWarehouseId: dstWh.id,
          destinationWarehouseName: dstWh.name,
          quantity: qtyToShip,
          stockBucket: "in_transit",
          reason: "Expédition transfert inter-entrepôts",
          referenceType: "transfer",
          referenceId: transfer.id,
          referenceCode: transfer.transferNumber,
          reversedMovementId: null,
          isReversed: false,
          notes: `En transit vers ${dstWh.name}`,
          performedBy: user.id,
          performedByName: user.fullName,
          createdAt: nowIso,
        });
      }

      transfer.status = "dispatched";
      transfer.dispatchedByName = user.fullName;
      transfer.dispatchedAt = nowIso;
      return transfer;
    }

    if (input.nextStatus === "received") {
      if (transfer.status !== "dispatched") {
        throw new InventoryDomainError("Seul un transfert expédié peut être réceptionné.");
      }
      if (user.role !== "admin" && !canUserAccessWarehouse(user, transfer.destinationWarehouseId)) {
        throw new InventoryDomainError(
          "Seul le commercial ou responsable de l'entrepôt destination peut confirmer la réception."
        );
      }

      const srcWh = state.warehouses.find((w) => w.id === transfer.sourceWarehouseId)!;
      const dstWh = state.warehouses.find((w) => w.id === transfer.destinationWarehouseId)!;
      let anyDiscrepancy = false;

      for (const item of transfer.items) {
        const override = input.items?.find((p) => p.productId === item.productId);
        const receivedQty = override ? override.quantity : item.dispatchedQty;
        const reason = override?.discrepancyReason ?? input.discrepancyNotes ?? null;
        const product = state.products.find((p) => p.id === item.productId)!;
        const dstEntry = getOrCreateLevel(state, product, dstWh);

        const { nextDest, discrepancyQty, hasDiscrepancy } = applyTransferReceipt(
          toMutableSnapshot(dstEntry.level),
          item.dispatchedQty,
          receivedQty,
          reason
        );

        if (hasDiscrepancy) anyDiscrepancy = true;

        const updatedDst = applySnapshotToLevel(dstEntry.level, nextDest, nowIso);
        state.stockLevels[dstEntry.index] = updatedDst;
        state.alerts = reconcileAlertsForLevel(state.alerts, updatedDst, nowIso);

        item.receivedQty = receivedQty;
        item.discrepancyQty = discrepancyQty;
        item.discrepancyReason = hasDiscrepancy ? reason : null;

        if (receivedQty > 0) {
          state.movements.unshift({
            id: `mvt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            movementNumber: nextMovementNumber(state),
            productId: product.id,
            productSku: product.sku,
            productName: product.name,
            movementType: "transfer_in",
            sourceWarehouseId: srcWh.id,
            sourceWarehouseName: srcWh.name,
            destinationWarehouseId: dstWh.id,
            destinationWarehouseName: dstWh.name,
            quantity: receivedQty,
            stockBucket: "sellable",
            reason: hasDiscrepancy
              ? `Réception transfert avec écart (${discrepancyQty} manquant)`
              : "Réception transfert confirmée",
            referenceType: "transfer",
            referenceId: transfer.id,
            referenceCode: transfer.transferNumber,
            reversedMovementId: null,
            isReversed: false,
            notes: hasDiscrepancy ? reason : null,
            performedBy: user.id,
            performedByName: user.fullName,
            createdAt: nowIso,
          });
        }
      }

      transfer.status = "received";
      transfer.receivedByName = user.fullName;
      transfer.receivedAt = nowIso;
      transfer.hasDiscrepancy = anyDiscrepancy;
      transfer.discrepancyNotes = anyDiscrepancy
        ? input.discrepancyNotes?.trim() || "Écart signalé à la réception"
        : null;
      return transfer;
    }

    if (input.nextStatus === "cancelled") {
      if (transfer.status === "dispatched" || transfer.status === "received") {
        throw new InventoryDomainError("Impossible d'annuler un transfert déjà expédié ou reçu.");
      }
      transfer.status = "cancelled";
      return transfer;
    }

    throw new InventoryDomainError("Transition invalide.");
  });
}

export async function demoCreateAndConfirmOrder(
  user: SessionUser,
  input: {
    warehouseId: string;
    customerName: string;
    customerPhone?: string;
    items: Array<{ productId: string; quantity: number }>;
    notes?: string;
  }
): Promise<Order> {
  const state = getDemoStore();
  const warehouse = state.warehouses.find((w) => w.id === input.warehouseId);
  if (!warehouse) throw new InventoryDomainError("Entrepôt introuvable.");

  // Règle métier #2 & #3 : Un commercial vend exclusivement depuis son propre entrepôt
  if (user.role === "commercial" && !user.assignedWarehouseIds.includes(warehouse.id)) {
    throw new InventoryDomainError(
      "Un commercial ne peut vendre et réserver du stock que depuis son propre entrepôt, jamais depuis le Dépôt principal."
    );
  }
  if (user.role === "warehouse" && !canUserAccessWarehouse(user, warehouse.id)) {
    throw new InventoryDomainError("Accès refusé à cet entrepôt.");
  }

  const lockKeys = input.items.map((i) => `stock:${i.productId}:${warehouse.id}`);
  return state.mutex.runExclusive(lockKeys, () => {
    const nowIso = new Date().toISOString();
    const orderId = `ord-${Date.now()}`;
    const orderNumber = `CMD-2026-${String(state.orderSeq++).padStart(4, "0")}`;

    const pendingUpdates: Array<{ index: number; updated: StockLevel; product: Product; qty: number }> = [];
    const orderItems = input.items.map((item, idx) => {
      const product = state.products.find((p) => p.id === item.productId);
      if (!product || product.status !== "active") {
        throw new InventoryDomainError("Produit inactif ou introuvable.");
      }
      const { level, index } = getOrCreateLevel(state, product, warehouse);
      const nextSnap = applyOrderReservation(toMutableSnapshot(level), item.quantity);
      const updated = applySnapshotToLevel(level, nextSnap, nowIso);
      pendingUpdates.push({ index, updated, product, qty: item.quantity });

      // Règle métier #12 : Prix unitaire figé au moment de la commande
      return {
        id: `oi-${Date.now()}-${idx}`,
        orderId,
        productId: product.id,
        productSku: product.sku,
        productName: product.name,
        quantity: item.quantity,
        unitPriceMad: product.sellingPriceMad,
        lineTotalMad: item.quantity * product.sellingPriceMad,
      };
    });

    for (const u of pendingUpdates) {
      state.stockLevels[u.index] = u.updated;
      state.alerts = reconcileAlertsForLevel(state.alerts, u.updated, nowIso);
      u.product.isReferenced = true;
      state.movements.unshift({
        id: `mvt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        movementNumber: nextMovementNumber(state),
        productId: u.product.id,
        productSku: u.product.sku,
        productName: u.product.name,
        movementType: "reservation",
        sourceWarehouseId: warehouse.id,
        sourceWarehouseName: warehouse.name,
        destinationWarehouseId: null,
        destinationWarehouseName: null,
        quantity: u.qty,
        stockBucket: "reserved",
        reason: `Réservation commande ${orderNumber}`,
        referenceType: "order",
        referenceId: orderId,
        referenceCode: orderNumber,
        reversedMovementId: null,
        isReversed: false,
        notes: input.notes?.trim() || null,
        performedBy: user.id,
        performedByName: user.fullName,
        createdAt: nowIso,
      });
    }

    const totalAmountMad = orderItems.reduce((sum, it) => sum + it.lineTotalMad, 0);
    const order: Order = {
      id: orderId,
      orderNumber,
      warehouseId: warehouse.id,
      warehouseName: warehouse.name,
      commercialUserId: user.id,
      commercialUserName: user.fullName,
      customerName: input.customerName.trim(),
      customerPhone: input.customerPhone?.trim() || null,
      status: "confirmed",
      totalAmountMad,
      confirmedAt: nowIso,
      deliveredAt: null,
      cancelledAt: null,
      notes: input.notes?.trim() || null,
      createdAt: nowIso,
      items: orderItems,
    };
    state.orders.unshift(order);
    return order;
  });
}

export async function demoOrderLifecycle(
  user: SessionUser,
  orderId: string,
  action: "deliver" | "cancel"
): Promise<Order> {
  const state = getDemoStore();
  const order = state.orders.find((o) => o.id === orderId);
  if (!order) throw new InventoryDomainError("Commande introuvable.");
  if (!canUserAccessWarehouse(user, order.warehouseId)) {
    throw new InventoryDomainError("Accès refusé à cette commande.");
  }
  if (order.status !== "confirmed") {
    throw new InventoryDomainError("Seule une commande confirmée (réservée) peut être livrée ou annulée.");
  }

  const lockKeys = order.items.map((it) => `stock:${it.productId}:${order.warehouseId}`);
  return state.mutex.runExclusive(lockKeys, () => {
    const nowIso = new Date().toISOString();
    const warehouse = state.warehouses.find((w) => w.id === order.warehouseId)!;

    for (const item of order.items) {
      const product = state.products.find((p) => p.id === item.productId)!;
      const { level, index } = getOrCreateLevel(state, product, warehouse);
      const nextSnap =
        action === "deliver"
          ? applyOrderDelivery(toMutableSnapshot(level), item.quantity)
          : applyOrderCancellation(toMutableSnapshot(level), item.quantity);

      const updated = applySnapshotToLevel(level, nextSnap, nowIso);
      state.stockLevels[index] = updated;
      state.alerts = reconcileAlertsForLevel(state.alerts, updated, nowIso);

      state.movements.unshift({
        id: `mvt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        movementNumber: nextMovementNumber(state),
        productId: product.id,
        productSku: product.sku,
        productName: product.name,
        movementType: action === "deliver" ? "sale_deduction" : "reservation_release",
        sourceWarehouseId: action === "deliver" ? warehouse.id : null,
        sourceWarehouseName: action === "deliver" ? warehouse.name : null,
        destinationWarehouseId: action === "cancel" ? warehouse.id : null,
        destinationWarehouseName: action === "cancel" ? warehouse.name : null,
        quantity: item.quantity,
        stockBucket: action === "deliver" ? "sellable" : "reserved",
        reason:
          action === "deliver"
            ? `Livraison commande ${order.orderNumber}`
            : `Annulation commande ${order.orderNumber}`,
        referenceType: "order",
        referenceId: order.id,
        referenceCode: order.orderNumber,
        reversedMovementId: null,
        isReversed: false,
        notes: null,
        performedBy: user.id,
        performedByName: user.fullName,
        createdAt: nowIso,
      });
    }

    if (action === "deliver") {
      order.status = "delivered";
      order.deliveredAt = nowIso;
    } else {
      order.status = "cancelled";
      order.cancelledAt = nowIso;
    }
    return order;
  });
}

export async function demoProcessOrderReturn(
  user: SessionUser,
  input: {
    orderId: string;
    productId: string;
    quantity: number;
    condition: "intact" | "damaged" | "opened";
    notes?: string;
  }
): Promise<StockMovement> {
  const state = getDemoStore();
  const order = state.orders.find((o) => o.id === input.orderId);
  if (!order || (order.status !== "delivered" && order.status !== "returned")) {
    throw new InventoryDomainError("Un retour doit être rattaché à une commande livrée.");
  }
  if (!canUserAccessWarehouse(user, order.warehouseId)) {
    throw new InventoryDomainError("Accès refusé à cette commande.");
  }

  const orderItem = order.items.find((i) => i.productId === input.productId);
  if (!orderItem) {
    throw new InventoryDomainError("Ce produit ne figure pas sur la commande d'origine.");
  }

  return state.mutex.runExclusive([`stock:${input.productId}:${order.warehouseId}`], () => {
    const nowIso = new Date().toISOString();
    const product = state.products.find((p) => p.id === input.productId)!;
    const warehouse = state.warehouses.find((w) => w.id === order.warehouseId)!;
    const { level, index } = getOrCreateLevel(state, product, warehouse);

    const { next, bucket } = applyOrderReturn(
      toMutableSnapshot(level),
      orderItem,
      input.quantity,
      input.condition
    );
    const updated = applySnapshotToLevel(level, next, nowIso);
    state.stockLevels[index] = updated;
    state.alerts = reconcileAlertsForLevel(state.alerts, updated, nowIso);

    order.status = "returned";

    const movement: StockMovement = {
      id: `mvt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      movementNumber: nextMovementNumber(state),
      productId: product.id,
      productSku: product.sku,
      productName: product.name,
      movementType: bucket === "sellable" ? "return_sellable" : "return_quarantine",
      sourceWarehouseId: null,
      sourceWarehouseName: null,
      destinationWarehouseId: warehouse.id,
      destinationWarehouseName: warehouse.name,
      quantity: input.quantity,
      stockBucket: bucket,
      reason:
        bucket === "sellable"
          ? `Retour client intact (${order.orderNumber})`
          : `Retour client ${input.condition === "opened" ? "ouvert" : "endommagé"} -> Quarantaine (${order.orderNumber})`,
      referenceType: "order",
      referenceId: order.id,
      referenceCode: order.orderNumber,
      reversedMovementId: null,
      isReversed: false,
      notes: input.notes?.trim() || null,
      performedBy: user.id,
      performedByName: user.fullName,
      createdAt: nowIso,
    };

    state.movements.unshift(movement);
    return movement;
  });
}
