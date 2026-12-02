import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type {
  AlertLevel,
  AlertStatus,
  OrderStatus,
  ProductStatus,
  ProductType,
  StockMovementType,
  StockStatus,
  TransferStatus,
  UserRole,
} from "@/types/inventory";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatMad(amount: number): string {
  return `${new Intl.NumberFormat("fr-MA", {
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount)} DH`;
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat("fr-MA").format(value);
}

export function formatDateTimeFr(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatDateFr(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function slugify(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: "Administrateur",
  warehouse: "Gestionnaire d'entrepôt",
  commercial: "Commercial",
};

export const PRODUCT_STATUS_LABELS: Record<ProductStatus, string> = {
  active: "Actif",
  draft: "Brouillon",
  archived: "Archivé",
};

export const PRODUCT_TYPE_LABELS: Record<ProductType, string> = {
  individual: "Produit individuel",
  bundle: "Bundle / Pack",
};

export const STOCK_STATUS_LABELS: Record<StockStatus, string> = {
  optimal: "Optimal",
  warning: "Stock bas",
  critical: "Critique",
};

export const MOVEMENT_TYPE_LABELS: Record<StockMovementType, string> = {
  entry: "Entrée de stock",
  exit: "Sortie manuelle",
  transfer_out: "Expédition transfert",
  transfer_in: "Réception transfert",
  reservation: "Réservation commande",
  reservation_release: "Libération réservation",
  sale_deduction: "Déduction vente",
  return_sellable: "Retour sain (vendable)",
  return_quarantine: "Retour endommagé (quarantaine)",
  bundle_assembly_in: "Assemblage pack (+)",
  bundle_assembly_out: "Consommation composant pack (-)",
  reversal: "Contre-passation",
  adjustment: "Ajustement",
};

export const TRANSFER_STATUS_LABELS: Record<TransferStatus, string> = {
  requested: "Demandé",
  approved: "Approuvé",
  preparing: "En préparation",
  dispatched: "Expédié / En transit",
  received: "Reçu",
  cancelled: "Annulé",
};

export const ALERT_LEVEL_LABELS: Record<AlertLevel, string> = {
  warning: "Attention",
  critical: "Critique",
};

export const ALERT_STATUS_LABELS: Record<AlertStatus, string> = {
  active: "Active",
  acknowledged: "Acquittée",
  resolved: "Résolue",
};

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  draft: "Brouillon",
  confirmed: "Confirmée (Réservée)",
  delivered: "Livrée",
  cancelled: "Annulée",
  returned: "Retournée",
};
