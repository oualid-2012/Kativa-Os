import { z } from "zod";

export type UserRole = "admin" | "warehouse" | "commercial";

export type ProductType = "individual" | "bundle";
export type ProductStatus = "active" | "draft" | "archived";
export type WarehouseType = "main" | "commercial" | "quarantine";
export type StockStatus = "optimal" | "warning" | "critical";

export type StockMovementType =
  | "entry"
  | "exit"
  | "transfer_out"
  | "transfer_in"
  | "reservation"
  | "reservation_release"
  | "sale_deduction"
  | "return_sellable"
  | "return_quarantine"
  | "bundle_assembly_in"
  | "bundle_assembly_out"
  | "reversal"
  | "adjustment";

export type StockBucket = "sellable" | "reserved" | "in_transit" | "quarantine";

export type TransferStatus =
  | "requested"
  | "approved"
  | "preparing"
  | "dispatched"
  | "received"
  | "cancelled";

export type AlertLevel = "warning" | "critical";
export type AlertStatus = "active" | "acknowledged" | "resolved";

export type OrderStatus =
  | "draft"
  | "confirmed"
  | "delivered"
  | "cancelled"
  | "returned";

export type DateRangeDays = 7 | 30 | 90;

export interface SessionUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  assignedWarehouseIds: string[];
  isDemoMode: boolean;
}

export interface ProductCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  sortOrder: number;
}

export interface Warehouse {
  id: string;
  code: string;
  name: string;
  type: WarehouseType;
  city: string | null;
  address: string | null;
  isActive: boolean;
}

export interface BundleComponent {
  id: string;
  bundleProductId: string;
  componentProductId: string;
  componentSku: string;
  componentName: string;
  componentFormatVolume: string;
  quantity: number;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  slug: string;
  categoryId: string;
  categoryName: string;
  formatVolume: string;
  productType: ProductType;
  description: string;
  sellingPriceMad: number;
  costPriceMad: number | null; // Strictly null for non-admin roles
  status: ProductStatus;
  imageUrl: string;
  isReferenced: boolean;
  createdAt: string;
  updatedAt: string;
  bundleComponents?: BundleComponent[];
}

export interface ProductWithStockSummary extends Product {
  totalPhysical: number;
  totalReserved: number;
  totalAvailable: number;
  totalInTransit: number;
  totalQuarantine: number;
  hasLowStockAlert: boolean;
  worstStockStatus: StockStatus;
}

export interface StockLevel {
  id: string;
  productId: string;
  productSku: string;
  productName: string;
  categoryId: string;
  categoryName: string;
  formatVolume: string;
  productType: ProductType;
  productStatus: ProductStatus;
  imageUrl: string;
  warehouseId: string;
  warehouseCode: string;
  warehouseName: string;
  warehouseType: WarehouseType;
  physicalQty: number;
  reservedQty: number;
  availableQty: number;
  inTransitQty: number;
  damagedQuarantineQty: number;
  lowStockThreshold: number;
  stockStatus: StockStatus;
  updatedAt: string;
}

export interface StockMovement {
  id: string;
  movementNumber: string;
  productId: string;
  productSku: string;
  productName: string;
  movementType: StockMovementType;
  sourceWarehouseId: string | null;
  sourceWarehouseName: string | null;
  destinationWarehouseId: string | null;
  destinationWarehouseName: string | null;
  quantity: number;
  stockBucket: StockBucket;
  reason: string;
  referenceType: string | null;
  referenceId: string | null;
  referenceCode: string | null;
  reversedMovementId: string | null;
  isReversed: boolean;
  notes: string | null;
  performedBy: string | null;
  performedByName: string;
  createdAt: string;
}

export interface StockAlert {
  id: string;
  productId: string;
  productSku: string;
  productName: string;
  categoryName: string;
  warehouseId: string;
  warehouseName: string;
  warehouseType: WarehouseType;
  alertLevel: AlertLevel;
  status: AlertStatus;
  physicalQty: number;
  reservedQty: number;
  availableQty: number;
  inTransitQty: number;
  threshold: number;
  triggeredAt: string;
  acknowledgedByName: string | null;
  acknowledgedAt: string | null;
  resolvedAt: string | null;
  notes: string | null;
}

export interface StockTransferItem {
  id: string;
  transferId: string;
  productId: string;
  productSku: string;
  productName: string;
  requestedQty: number;
  approvedQty: number;
  dispatchedQty: number;
  receivedQty: number;
  discrepancyQty: number;
  discrepancyReason: string | null;
}

export interface StockTransfer {
  id: string;
  transferNumber: string;
  sourceWarehouseId: string;
  sourceWarehouseName: string;
  destinationWarehouseId: string;
  destinationWarehouseName: string;
  status: TransferStatus;
  requestedByName: string;
  approvedByName: string | null;
  dispatchedByName: string | null;
  receivedByName: string | null;
  requestedAt: string;
  approvedAt: string | null;
  preparingAt: string | null;
  dispatchedAt: string | null;
  receivedAt: string | null;
  notes: string | null;
  hasDiscrepancy: boolean;
  discrepancyNotes: string | null;
  items: StockTransferItem[];
}

export interface OrderItem {
  id: string;
  orderId: string;
  productId: string;
  productSku: string;
  productName: string;
  quantity: number;
  unitPriceMad: number;
  lineTotalMad: number;
}

export interface Order {
  id: string;
  orderNumber: string;
  warehouseId: string;
  warehouseName: string;
  commercialUserId: string;
  commercialUserName: string;
  customerName: string;
  customerPhone: string | null;
  status: OrderStatus;
  totalAmountMad: number;
  confirmedAt: string | null;
  deliveredAt: string | null;
  cancelledAt: string | null;
  notes: string | null;
  createdAt: string;
  items: OrderItem[];
}

export interface WarehouseStockDistribution {
  warehouseId: string;
  warehouseName: string;
  warehouseCode: string;
  warehouseType: WarehouseType;
  physicalQty: number;
  reservedQty: number;
  availableQty: number;
  inTransitQty: number;
  quarantineQty: number;
  lowStockCount: number;
}

export interface DashboardOverview {
  dateRangeDays: DateRangeDays;
  totalPhysical: number;
  totalReserved: number;
  totalAvailable: number;
  totalInTransit: number;
  totalQuarantine: number;
  activeProductsCount: number;
  activeAlertsCount: number;
  criticalAlertsCount: number;
  movementsInPeriodCount: number;
  warehouseDistribution: WarehouseStockDistribution[];
  recentMovements: StockMovement[];
  replenishmentItems: StockAlert[];
}

export interface MutationResult<T = unknown> {
  ok: boolean;
  message: string;
  data?: T;
}

// -----------------------------------------------------------------------------
// Zod Validation Schemas (Server-side enforcement)
// -----------------------------------------------------------------------------
export const createProductSchema = z.object({
  sku: z
    .string()
    .trim()
    .min(3, "Le SKU doit contenir au moins 3 caractères.")
    .max(60, "SKU trop long.")
    .regex(/^[A-Z0-9-]+$/, "Le SKU ne peut contenir que des majuscules, chiffres et tirets."),
  name: z.string().trim().min(2, "Le nom du produit est requis.").max(140),
  categoryId: z.string().min(1, "Veuillez choisir une catégorie."),
  formatVolume: z.string().trim().min(1, "Le format / volume est requis.").max(60),
  productType: z.enum(["individual", "bundle"]),
  description: z.string().trim().max(2000).default(""),
  sellingPriceMad: z.coerce.number().min(0, "Le prix de vente doit être positif ou nul."),
  costPriceMad: z.coerce.number().min(0, "Le coût doit être positif ou nul.").nullable().optional(),
  status: z.enum(["active", "draft", "archived"]).default("active"),
  imageUrl: z.string().trim().optional(),
  bundleComponents: z
    .array(
      z.object({
        componentProductId: z.string().min(1),
        quantity: z.coerce.number().int().positive(),
      })
    )
    .optional(),
});

export const updateProductSchema = createProductSchema.partial().extend({
  id: z.string().min(1),
});

export const stockEntrySchema = z.object({
  productId: z.string().min(1, "Sélectionnez un produit."),
  warehouseId: z.string().min(1, "Sélectionnez un entrepôt de destination."),
  quantity: z.coerce.number().int("La quantité doit être entière.").positive("La quantité doit être supérieure à 0."),
  reason: z.enum([
    "Réception fournisseur",
    "Retour client (après contrôle)",
    "Ajustement d'inventaire",
    "Autre",
  ]),
  isDamagedQuarantine: z.boolean().default(false),
  referenceCode: z.string().trim().max(80).optional(),
  notes: z.string().trim().max(600).optional(),
});

export const stockExitSchema = z.object({
  productId: z.string().min(1, "Sélectionnez un produit."),
  warehouseId: z.string().min(1, "Sélectionnez un entrepôt source."),
  quantity: z.coerce.number().int("La quantité doit être entière.").positive("La quantité doit être supérieure à 0."),
  reason: z.enum([
    "Commande client",
    "Expédition transfert",
    "Marchandise endommagée",
    "Ajustement d'inventaire",
    "Autre",
  ]),
  referenceCode: z.string().trim().max(80).optional(),
  notes: z.string().trim().max(600).optional(),
});

export const reverseMovementSchema = z.object({
  movementId: z.string().min(1),
  reason: z.string().trim().min(5, "Motif de contre-passation obligatoire (min. 5 caractères).").max(200),
  notes: z.string().trim().max(600).optional(),
});

export const assembleBundleSchema = z.object({
  bundleProductId: z.string().min(1),
  warehouseId: z.string().min(1),
  quantity: z.coerce.number().int().positive("Quantité de packs invalide."),
  referenceCode: z.string().trim().max(80).optional(),
  notes: z.string().trim().max(500).optional(),
});

export const updateThresholdSchema = z.object({
  productId: z.string().min(1),
  warehouseId: z.string().min(1),
  threshold: z.coerce.number().int().min(0, "Le seuil doit être positif ou nul."),
});

export const createTransferSchema = z.object({
  sourceWarehouseId: z.string().min(1, "Entrepôt source requis."),
  destinationWarehouseId: z.string().min(1, "Entrepôt destination requis."),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        quantity: z.coerce.number().int().positive(),
      })
    )
    .min(1, "Ajoutez au moins un produit au transfert."),
  notes: z.string().trim().max(500).optional(),
});

export const transitionTransferSchema = z.object({
  transferId: z.string().min(1),
  nextStatus: z.enum(["approved", "preparing", "dispatched", "received", "cancelled"]),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        quantity: z.coerce.number().int().min(0),
        discrepancyReason: z.string().trim().max(300).optional(),
      })
    )
    .optional(),
  discrepancyNotes: z.string().trim().max(600).optional(),
});

export const createOrderSchema = z.object({
  warehouseId: z.string().min(1),
  customerName: z.string().trim().min(2, "Nom du client requis."),
  customerPhone: z.string().trim().max(30).optional(),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        quantity: z.coerce.number().int().positive(),
      })
    )
    .min(1),
  notes: z.string().trim().max(500).optional(),
});

export const processReturnSchema = z.object({
  orderId: z.string().min(1, "Commande d'origine requise."),
  productId: z.string().min(1, "Produit requis."),
  quantity: z.coerce.number().int().positive(),
  condition: z.enum(["intact", "damaged", "opened"]),
  notes: z.string().trim().max(500).optional(),
});
