import { Badge } from "@/components/ui/badge";
import {
  ALERT_LEVEL_LABELS,
  ALERT_STATUS_LABELS,
  MOVEMENT_TYPE_LABELS,
  ORDER_STATUS_LABELS,
  PRODUCT_STATUS_LABELS,
  PRODUCT_TYPE_LABELS,
  STOCK_STATUS_LABELS,
  TRANSFER_STATUS_LABELS,
} from "@/lib/utils";
import type {
  AlertLevel,
  AlertStatus,
  OrderStatus,
  ProductStatus,
  ProductType,
  StockMovementType,
  StockStatus,
  TransferStatus,
} from "@/types/inventory";

export function ProductStatusBadge({ status }: { status: ProductStatus }) {
  const variant =
    status === "active" ? "emerald" : status === "draft" ? "warning" : "neutral";
  return <Badge variant={variant}>{PRODUCT_STATUS_LABELS[status]}</Badge>;
}

export function ProductTypeBadge({ type }: { type: ProductType }) {
  return (
    <Badge variant={type === "bundle" ? "purple" : "neutral"}>
      {PRODUCT_TYPE_LABELS[type]}
    </Badge>
  );
}

export function StockStatusBadge({ status }: { status: StockStatus }) {
  const variant =
    status === "optimal" ? "emerald" : status === "warning" ? "warning" : "critical";
  return <Badge variant={variant}>{STOCK_STATUS_LABELS[status]}</Badge>;
}

export function MovementTypeBadge({ type }: { type: StockMovementType }) {
  const variant =
    type === "entry" || type === "transfer_in" || type === "bundle_assembly_in" || type === "return_sellable"
      ? "emerald"
      : type === "return_quarantine" || type === "reversal"
      ? "warning"
      : type === "transfer_out" || type === "reservation"
      ? "info"
      : type === "exit" || type === "sale_deduction" || type === "bundle_assembly_out"
      ? "critical"
      : "neutral";
  return <Badge variant={variant}>{MOVEMENT_TYPE_LABELS[type]}</Badge>;
}

export function TransferStatusBadge({ status }: { status: TransferStatus }) {
  const variant =
    status === "received"
      ? "emerald"
      : status === "dispatched"
      ? "info"
      : status === "preparing" || status === "approved"
      ? "warning"
      : status === "cancelled"
      ? "critical"
      : "neutral";
  return <Badge variant={variant}>{TRANSFER_STATUS_LABELS[status]}</Badge>;
}

export function AlertLevelBadge({ level }: { level: AlertLevel }) {
  return (
    <Badge variant={level === "critical" ? "critical" : "warning"}>
      {ALERT_LEVEL_LABELS[level]}
    </Badge>
  );
}

export function AlertStatusBadge({ status }: { status: AlertStatus }) {
  const variant =
    status === "resolved" ? "emerald" : status === "acknowledged" ? "info" : "critical";
  return <Badge variant={variant}>{ALERT_STATUS_LABELS[status]}</Badge>;
}

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const variant =
    status === "delivered"
      ? "emerald"
      : status === "confirmed"
      ? "info"
      : status === "returned"
      ? "warning"
      : status === "cancelled"
      ? "critical"
      : "neutral";
  return <Badge variant={variant}>{ORDER_STATUS_LABELS[status]}</Badge>;
}
