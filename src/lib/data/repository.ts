import "server-only";

import type {
  DashboardOverview,
  DateRangeDays,
  Order,
  Product,
  ProductCategory,
  ProductStatus,
  ProductType,
  ProductWithStockSummary,
  SessionUser,
  StockAlert,
  StockLevel,
  StockMovement,
  StockMovementType,
  StockStatus,
  StockTransfer,
  Warehouse,
} from "@/types/inventory";
import { computeAvailableStock, computeStockStatus } from "@/lib/inventory/rules";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { slugify } from "@/lib/utils";
import { canUserAccessWarehouse, getDemoSessionUser, getDemoStore } from "./demo-store";

async function getSupabaseContext(): Promise<{
  supabase: NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>;
  user: SessionUser;
} | null> {
  if (!isSupabaseConfigured()) return null;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;

  // Vérifie si le schéma SQL (0001/0002) est bien déployé sur Supabase ; sinon bascule en Mode Démo sans crash
  const { error: schemaError } = await supabase.from("warehouses").select("id").limit(1);
  if (schemaError) {
    console.warn("KATIVA OS: Supabase configuré mais schéma non prêt, bascule en Mode Démo:", schemaError.message);
    return null;
  }

  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();
  if (!authUser) {
    return {
      supabase,
      user: {
        id: "anonymous",
        email: "",
        fullName: "Visiteur non connecté",
        role: "commercial",
        assignedWarehouseIds: [],
        isDemoMode: false,
      },
    };
  }

  const [{ data: profile }, { data: memberships }] = await Promise.all([
    supabase.from("profiles").select("id, email, full_name, role, is_active").eq("id", authUser.id).maybeSingle(),
    supabase.from("warehouse_members").select("warehouse_id").eq("user_id", authUser.id),
  ]);

  return {
    supabase,
    user: {
      id: authUser.id,
      email: profile?.email ?? authUser.email ?? "",
      fullName: profile?.full_name ?? authUser.email ?? "Utilisateur",
      role: (profile?.role as SessionUser["role"]) ?? "commercial",
      assignedWarehouseIds: (memberships ?? []).map((m) => m.warehouse_id as string),
      isDemoMode: false,
    },
  };
}

export async function getSessionUser(): Promise<SessionUser> {
  const ctx = await getSupabaseContext();
  if (ctx) return ctx.user;
  return getDemoSessionUser();
}

export async function getWarehouses(): Promise<Warehouse[]> {
  const ctx = await getSupabaseContext();
  if (ctx) {
    const { data, error } = await ctx.supabase
      .from("warehouses")
      .select("id, code, name, type, city, address, is_active")
      .eq("is_active", true)
      .order("type", { ascending: true })
      .order("name", { ascending: true });
    if (error) throw new Error(error.message);
    return (data ?? []).map((w) => ({
      id: w.id,
      code: w.code,
      name: w.name,
      type: w.type,
      city: w.city,
      address: w.address,
      isActive: w.is_active,
    }));
  }

  const user = await getDemoSessionUser();
  const state = getDemoStore();
  if (user.role === "admin") return state.warehouses;
  return state.warehouses.filter((w) => canUserAccessWarehouse(user, w.id));
}

export async function getCategories(): Promise<ProductCategory[]> {
  const ctx = await getSupabaseContext();
  if (ctx) {
    const { data, error } = await ctx.supabase
      .from("product_categories")
      .select("id, name, slug, description, sort_order")
      .order("sort_order", { ascending: true });
    if (error) throw new Error(error.message);
    return (data ?? []).map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      description: c.description,
      sortOrder: c.sort_order,
    }));
  }
  return getDemoStore().categories;
}

export interface ProductCatalogueFilter {
  search?: string;
  categoryId?: string;
  productType?: ProductType | "all";
  status?: ProductStatus | "all";
  warehouseId?: string;
  page?: number;
  pageSize?: number;
}

export async function getProductsCatalogue(filter: ProductCatalogueFilter = {}): Promise<{
  items: ProductWithStockSummary[];
  totalCount: number;
  page: number;
  pageSize: number;
}> {
  const page = Math.max(1, filter.page ?? 1);
  const pageSize = Math.max(1, Math.min(50, filter.pageSize ?? 12));

  const [products, levels] = await Promise.all([getAllProductsRaw(), getWarehouseInventory()]);

  const levelsByProduct = new Map<string, StockLevel[]>();
  for (const lvl of levels) {
    if (filter.warehouseId && filter.warehouseId !== "all" && lvl.warehouseId !== filter.warehouseId) {
      continue;
    }
    const arr = levelsByProduct.get(lvl.productId) ?? [];
    arr.push(lvl);
    levelsByProduct.set(lvl.productId, arr);
  }

  const searchLower = filter.search?.trim().toLowerCase() ?? "";

  const filtered = products.filter((p) => {
    if (filter.categoryId && filter.categoryId !== "all" && p.categoryId !== filter.categoryId) {
      return false;
    }
    if (filter.productType && filter.productType !== "all" && p.productType !== filter.productType) {
      return false;
    }
    if (filter.status && filter.status !== "all" && p.status !== filter.status) {
      return false;
    }
    if (searchLower) {
      const matches =
        p.name.toLowerCase().includes(searchLower) ||
        p.sku.toLowerCase().includes(searchLower) ||
        p.categoryName.toLowerCase().includes(searchLower) ||
        p.formatVolume.toLowerCase().includes(searchLower);
      if (!matches) return false;
    }
    return true;
  });

  const enriched: ProductWithStockSummary[] = filtered.map((p) => {
    const pLevels = levelsByProduct.get(p.id) ?? [];
    const totalPhysical = pLevels.reduce((s, l) => s + l.physicalQty, 0);
    const totalReserved = pLevels.reduce((s, l) => s + l.reservedQty, 0);
    const totalAvailable = pLevels.reduce((s, l) => s + l.availableQty, 0);
    const totalInTransit = pLevels.reduce((s, l) => s + l.inTransitQty, 0);
    const totalQuarantine = pLevels.reduce((s, l) => s + l.damagedQuarantineQty, 0);
    const hasCritical = pLevels.some((l) => l.stockStatus === "critical");
    const hasWarning = pLevels.some((l) => l.stockStatus === "warning");

    return {
      ...p,
      totalPhysical,
      totalReserved,
      totalAvailable,
      totalInTransit,
      totalQuarantine,
      hasLowStockAlert: hasCritical || hasWarning,
      worstStockStatus: hasCritical ? "critical" : hasWarning ? "warning" : "optimal",
    };
  });

  const start = (page - 1) * pageSize;
  return {
    items: enriched.slice(start, start + pageSize),
    totalCount: enriched.length,
    page,
    pageSize,
  };
}

export async function getAllProductsRaw(): Promise<Product[]> {
  const ctx = await getSupabaseContext();
  if (ctx) {
    const [{ data: prods, error }, { data: cats }, { data: bundles }, { data: costs }] =
      await Promise.all([
        ctx.supabase
          .from("products")
          .select(
            "id, sku, name, slug, category_id, format_volume, product_type, description, selling_price_mad, status, image_url, created_at, updated_at"
          )
          .order("created_at", { ascending: false }),
        ctx.supabase.from("product_categories").select("id, name"),
        ctx.supabase
          .from("bundle_components")
          .select("id, bundle_product_id, component_product_id, quantity"),
        ctx.user.role === "admin"
          ? ctx.supabase.from("product_costs").select("product_id, cost_price_mad")
          : Promise.resolve({ data: [] as Array<{ product_id: string; cost_price_mad: number }> }),
      ]);

    if (error) throw new Error(error.message);
    const catMap = new Map((cats ?? []).map((c) => [c.id as string, c.name as string]));
    const costMap = new Map(
      (costs ?? []).map((c) => [c.product_id as string, Number(c.cost_price_mad)])
    );
    const rawMap = new Map((prods ?? []).map((p) => [p.id as string, p]));

    return (prods ?? []).map((p) => {
      const comps = (bundles ?? [])
        .filter((b) => b.bundle_product_id === p.id)
        .map((b) => {
          const comp = rawMap.get(b.component_product_id as string);
          return {
            id: b.id as string,
            bundleProductId: b.bundle_product_id as string,
            componentProductId: b.component_product_id as string,
            componentSku: (comp?.sku as string) ?? "",
            componentName: (comp?.name as string) ?? "",
            componentFormatVolume: (comp?.format_volume as string) ?? "",
            quantity: Number(b.quantity),
          };
        });

      return {
        id: p.id,
        sku: p.sku,
        name: p.name,
        slug: p.slug,
        categoryId: p.category_id,
        categoryName: catMap.get(p.category_id) ?? "Sans catégorie",
        formatVolume: p.format_volume,
        productType: p.product_type,
        description: p.description ?? "",
        sellingPriceMad: Number(p.selling_price_mad),
        costPriceMad: ctx.user.role === "admin" ? (costMap.get(p.id) ?? null) : null,
        status: p.status,
        imageUrl: p.image_url || "/products/default-product.svg",
        isReferenced: true,
        createdAt: p.created_at,
        updatedAt: p.updated_at,
        bundleComponents: p.product_type === "bundle" ? comps : undefined,
      };
    });
  }

  const user = await getDemoSessionUser();
  const state = getDemoStore();
  return state.products.map((p) => ({
    ...p,
    // Règle sécurité : prix d'achat masqué pour non-admin
    costPriceMad: user.role === "admin" ? p.costPriceMad : null,
  }));
}

export async function getProductDetail(idOrSlug: string): Promise<{
  product: Product | null;
  levels: StockLevel[];
  movements: StockMovement[];
  componentLevels: StockLevel[];
}> {
  const [products, allLevels, allMovements] = await Promise.all([
    getAllProductsRaw(),
    getWarehouseInventory(),
    getMovements(),
  ]);

  const product =
    products.find((p) => p.id === idOrSlug || p.slug === idOrSlug || p.sku === idOrSlug) ?? null;

  if (!product) {
    return { product: null, levels: [], movements: [], componentLevels: [] };
  }

  const levels = allLevels.filter((l) => l.productId === product.id);
  const movements = allMovements.filter((m) => m.productId === product.id).slice(0, 40);
  const componentIds = new Set((product.bundleComponents ?? []).map((c) => c.componentProductId));
  const componentLevels =
    componentIds.size > 0 ? allLevels.filter((l) => componentIds.has(l.productId)) : [];

  return { product, levels, movements, componentLevels };
}

export interface InventoryFilter {
  warehouseId?: string;
  categoryId?: string;
  search?: string;
  status?: StockStatus | "all";
  sortBy?: "product" | "available" | "physical" | "status";
  sortDir?: "asc" | "desc";
}

export async function getWarehouseInventory(filter: InventoryFilter = {}): Promise<StockLevel[]> {
  const ctx = await getSupabaseContext();
  let rows: StockLevel[] = [];

  if (ctx) {
    const [{ data: levels, error }, { data: prods }, { data: cats }, { data: whs }] =
      await Promise.all([
        ctx.supabase
          .from("stock_levels")
          .select(
            "id, product_id, warehouse_id, physical_qty, reserved_qty, available_qty, in_transit_qty, damaged_quarantine_qty, low_stock_threshold, updated_at"
          ),
        ctx.supabase
          .from("products")
          .select("id, sku, name, category_id, format_volume, product_type, status, image_url"),
        ctx.supabase.from("product_categories").select("id, name"),
        ctx.supabase.from("warehouses").select("id, code, name, type"),
      ]);

    if (error) throw new Error(error.message);
    const prodMap = new Map((prods ?? []).map((p) => [p.id as string, p]));
    const catMap = new Map((cats ?? []).map((c) => [c.id as string, c.name as string]));
    const whMap = new Map((whs ?? []).map((w) => [w.id as string, w]));

    rows = (levels ?? [])
      .map((l) => {
        const prod = prodMap.get(l.product_id);
        const wh = whMap.get(l.warehouse_id);
        if (!prod || !wh) return null;
        const availableQty =
          typeof l.available_qty === "number"
            ? l.available_qty
            : computeAvailableStock(l.physical_qty, l.reserved_qty);
        return {
          id: l.id,
          productId: l.product_id,
          productSku: prod.sku,
          productName: prod.name,
          categoryId: prod.category_id,
          categoryName: catMap.get(prod.category_id) ?? "",
          formatVolume: prod.format_volume,
          productType: prod.product_type,
          productStatus: prod.status,
          imageUrl: prod.image_url || "/products/default-product.svg",
          warehouseId: l.warehouse_id,
          warehouseCode: wh.code,
          warehouseName: wh.name,
          warehouseType: wh.type,
          physicalQty: l.physical_qty,
          reservedQty: l.reserved_qty,
          availableQty,
          inTransitQty: l.in_transit_qty,
          damagedQuarantineQty: l.damaged_quarantine_qty,
          lowStockThreshold: l.low_stock_threshold,
          stockStatus: computeStockStatus(availableQty, l.low_stock_threshold),
          updatedAt: l.updated_at,
        } satisfies StockLevel;
      })
      .filter((x): x is StockLevel => x !== null);
  } else {
    const user = await getDemoSessionUser();
    const state = getDemoStore();
    rows = state.stockLevels.filter((l) => canUserAccessWarehouse(user, l.warehouseId));
  }

  const searchLower = filter.search?.trim().toLowerCase() ?? "";
  const filtered = rows.filter((r) => {
    if (filter.warehouseId && filter.warehouseId !== "all" && r.warehouseId !== filter.warehouseId) {
      return false;
    }
    if (filter.categoryId && filter.categoryId !== "all" && r.categoryId !== filter.categoryId) {
      return false;
    }
    if (filter.status && filter.status !== "all" && r.stockStatus !== filter.status) {
      return false;
    }
    if (searchLower) {
      const ok =
        r.productName.toLowerCase().includes(searchLower) ||
        r.productSku.toLowerCase().includes(searchLower) ||
        r.warehouseName.toLowerCase().includes(searchLower);
      if (!ok) return false;
    }
    return true;
  });

  const dir = filter.sortDir === "desc" ? -1 : 1;
  const sortBy = filter.sortBy ?? "product";
  const statusWeight: Record<StockStatus, number> = { critical: 0, warning: 1, optimal: 2 };

  return [...filtered].sort((a, b) => {
    if (sortBy === "available") return (a.availableQty - b.availableQty) * dir;
    if (sortBy === "physical") return (a.physicalQty - b.physicalQty) * dir;
    if (sortBy === "status") return (statusWeight[a.stockStatus] - statusWeight[b.stockStatus]) * dir;
    return a.productName.localeCompare(b.productName, "fr") * dir;
  });
}

export interface MovementFilter {
  search?: string;
  productId?: string;
  warehouseId?: string;
  movementType?: StockMovementType | "all";
  userQuery?: string;
  dateFrom?: string;
  dateTo?: string;
}

export async function getMovements(filter: MovementFilter = {}): Promise<StockMovement[]> {
  const ctx = await getSupabaseContext();
  let list: StockMovement[] = [];

  if (ctx) {
    const [{ data: mvts, error }, { data: prods }, { data: whs }] = await Promise.all([
      ctx.supabase
        .from("stock_movements")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(300),
      ctx.supabase.from("products").select("id, sku, name"),
      ctx.supabase.from("warehouses").select("id, name"),
    ]);
    if (error) throw new Error(error.message);

    const prodMap = new Map((prods ?? []).map((p) => [p.id as string, p]));
    const whMap = new Map((whs ?? []).map((w) => [w.id as string, w.name as string]));
    const reversedSet = new Set(
      (mvts ?? []).map((m) => m.reversed_movement_id as string | null).filter(Boolean)
    );

    list = (mvts ?? []).map((m) => {
      const p = prodMap.get(m.product_id);
      return {
        id: m.id,
        movementNumber: m.movement_number,
        productId: m.product_id,
        productSku: p?.sku ?? "",
        productName: p?.name ?? "",
        movementType: m.movement_type,
        sourceWarehouseId: m.source_warehouse_id,
        sourceWarehouseName: m.source_warehouse_id ? (whMap.get(m.source_warehouse_id) ?? null) : null,
        destinationWarehouseId: m.destination_warehouse_id,
        destinationWarehouseName: m.destination_warehouse_id
          ? (whMap.get(m.destination_warehouse_id) ?? null)
          : null,
        quantity: m.quantity,
        stockBucket: m.stock_bucket,
        reason: m.reason,
        referenceType: m.reference_type,
        referenceId: m.reference_id,
        referenceCode: m.reference_code,
        reversedMovementId: m.reversed_movement_id,
        isReversed: reversedSet.has(m.id),
        notes: m.notes,
        performedBy: m.performed_by,
        performedByName: m.performed_by_name,
        createdAt: m.created_at,
      };
    });
  } else {
    const user = await getDemoSessionUser();
    const state = getDemoStore();
    list = state.movements.filter(
      (m) =>
        user.role === "admin" ||
        (m.sourceWarehouseId && canUserAccessWarehouse(user, m.sourceWarehouseId)) ||
        (m.destinationWarehouseId && canUserAccessWarehouse(user, m.destinationWarehouseId))
    );
  }

  const searchLower = filter.search?.trim().toLowerCase() ?? "";
  const userLower = filter.userQuery?.trim().toLowerCase() ?? "";
  const fromTs = filter.dateFrom ? new Date(filter.dateFrom).getTime() : null;
  const toTs = filter.dateTo ? new Date(filter.dateTo).getTime() + 86400000 - 1 : null;

  return list.filter((m) => {
    if (filter.productId && filter.productId !== "all" && m.productId !== filter.productId) {
      return false;
    }
    if (
      filter.warehouseId &&
      filter.warehouseId !== "all" &&
      m.sourceWarehouseId !== filter.warehouseId &&
      m.destinationWarehouseId !== filter.warehouseId
    ) {
      return false;
    }
    if (filter.movementType && filter.movementType !== "all" && m.movementType !== filter.movementType) {
      return false;
    }
    if (userLower && !m.performedByName.toLowerCase().includes(userLower)) {
      return false;
    }
    if (fromTs && new Date(m.createdAt).getTime() < fromTs) return false;
    if (toTs && new Date(m.createdAt).getTime() > toTs) return false;
    if (searchLower) {
      const ok =
        m.movementNumber.toLowerCase().includes(searchLower) ||
        m.productName.toLowerCase().includes(searchLower) ||
        m.productSku.toLowerCase().includes(searchLower) ||
        m.reason.toLowerCase().includes(searchLower) ||
        (m.referenceCode ?? "").toLowerCase().includes(searchLower);
      if (!ok) return false;
    }
    return true;
  });
}

export async function getStockAlerts(): Promise<StockAlert[]> {
  const ctx = await getSupabaseContext();
  if (ctx) {
    const [{ data: alerts, error }, levels] = await Promise.all([
      ctx.supabase.from("stock_alerts").select("*").order("triggered_at", { ascending: false }),
      getWarehouseInventory(),
    ]);
    if (error) throw new Error(error.message);
    const lvlMap = new Map(levels.map((l) => [`${l.productId}:${l.warehouseId}`, l]));

    return (alerts ?? []).map((a) => {
      const lvl = lvlMap.get(`${a.product_id}:${a.warehouse_id}`);
      return {
        id: a.id,
        productId: a.product_id,
        productSku: lvl?.productSku ?? "",
        productName: lvl?.productName ?? "",
        categoryName: lvl?.categoryName ?? "",
        warehouseId: a.warehouse_id,
        warehouseName: lvl?.warehouseName ?? "",
        warehouseType: lvl?.warehouseType ?? "commercial",
        alertLevel: a.alert_level,
        status: a.status,
        physicalQty: lvl?.physicalQty ?? a.available_qty_snapshot,
        reservedQty: lvl?.reservedQty ?? 0,
        availableQty: lvl?.availableQty ?? a.available_qty_snapshot,
        inTransitQty: lvl?.inTransitQty ?? 0,
        threshold: lvl?.lowStockThreshold ?? a.threshold_snapshot,
        triggeredAt: a.triggered_at,
        acknowledgedByName: a.acknowledged_by ? "Équipe" : null,
        acknowledgedAt: a.acknowledged_at,
        resolvedAt: a.resolved_at,
        notes: a.notes,
      };
    });
  }

  const user = await getDemoSessionUser();
  const state = getDemoStore();
  return state.alerts.filter((a) => canUserAccessWarehouse(user, a.warehouseId));
}

export async function getTransfers(): Promise<StockTransfer[]> {
  const ctx = await getSupabaseContext();
  if (ctx) {
    const [{ data: transfers, error }, { data: items }, { data: prods }, { data: whs }] =
      await Promise.all([
        ctx.supabase.from("stock_transfers").select("*").order("created_at", { ascending: false }),
        ctx.supabase.from("stock_transfer_items").select("*"),
        ctx.supabase.from("products").select("id, sku, name"),
        ctx.supabase.from("warehouses").select("id, name"),
      ]);
    if (error) throw new Error(error.message);

    const prodMap = new Map((prods ?? []).map((p) => [p.id as string, p]));
    const whMap = new Map((whs ?? []).map((w) => [w.id as string, w.name as string]));

    return (transfers ?? []).map((t) => ({
      id: t.id,
      transferNumber: t.transfer_number,
      sourceWarehouseId: t.source_warehouse_id,
      sourceWarehouseName: whMap.get(t.source_warehouse_id) ?? "",
      destinationWarehouseId: t.destination_warehouse_id,
      destinationWarehouseName: whMap.get(t.destination_warehouse_id) ?? "",
      status: t.status,
      requestedByName: "Utilisateur",
      approvedByName: t.approved_by ? "Admin" : null,
      dispatchedByName: t.dispatched_by ? "Entrepôt" : null,
      receivedByName: t.received_by ? "Commercial" : null,
      requestedAt: t.requested_at,
      approvedAt: t.approved_at,
      preparingAt: t.preparing_at,
      dispatchedAt: t.dispatched_at,
      receivedAt: t.received_at,
      notes: t.notes,
      hasDiscrepancy: t.has_discrepancy,
      discrepancyNotes: t.discrepancy_notes,
      items: (items ?? [])
        .filter((it) => it.transfer_id === t.id)
        .map((it) => {
          const p = prodMap.get(it.product_id);
          return {
            id: it.id,
            transferId: it.transfer_id,
            productId: it.product_id,
            productSku: p?.sku ?? "",
            productName: p?.name ?? "",
            requestedQty: it.requested_qty,
            approvedQty: it.approved_qty,
            dispatchedQty: it.dispatched_qty,
            receivedQty: it.received_qty,
            discrepancyQty: it.discrepancy_qty,
            discrepancyReason: it.discrepancy_reason,
          };
        }),
    }));
  }

  const user = await getDemoSessionUser();
  const state = getDemoStore();
  return state.transfers.filter(
    (t) =>
      user.role === "admin" ||
      canUserAccessWarehouse(user, t.sourceWarehouseId) ||
      canUserAccessWarehouse(user, t.destinationWarehouseId)
  );
}

export async function getOrders(): Promise<Order[]> {
  const ctx = await getSupabaseContext();
  if (ctx) {
    const [{ data: orders, error }, { data: items }, { data: prods }, { data: whs }] =
      await Promise.all([
        ctx.supabase.from("orders").select("*").order("created_at", { ascending: false }),
        ctx.supabase.from("order_items").select("*"),
        ctx.supabase.from("products").select("id, sku, name"),
        ctx.supabase.from("warehouses").select("id, name"),
      ]);
    if (error) throw new Error(error.message);
    const prodMap = new Map((prods ?? []).map((p) => [p.id as string, p]));
    const whMap = new Map((whs ?? []).map((w) => [w.id as string, w.name as string]));

    return (orders ?? []).map((o) => ({
      id: o.id,
      orderNumber: o.order_number,
      warehouseId: o.warehouse_id,
      warehouseName: whMap.get(o.warehouse_id) ?? "",
      commercialUserId: o.commercial_user_id,
      commercialUserName: "Commercial",
      customerName: o.customer_name,
      customerPhone: o.customer_phone,
      status: o.status,
      totalAmountMad: Number(o.total_amount_mad),
      confirmedAt: o.confirmed_at,
      deliveredAt: o.delivered_at,
      cancelledAt: o.cancelled_at,
      notes: o.notes,
      createdAt: o.created_at,
      items: (items ?? [])
        .filter((it) => it.order_id === o.id)
        .map((it) => {
          const p = prodMap.get(it.product_id);
          return {
            id: it.id,
            orderId: it.order_id,
            productId: it.product_id,
            productSku: p?.sku ?? "",
            productName: p?.name ?? "",
            quantity: it.quantity,
            unitPriceMad: Number(it.unit_price_mad),
            lineTotalMad: Number(it.line_total_mad),
          };
        }),
    }));
  }

  const user = await getDemoSessionUser();
  const state = getDemoStore();
  return state.orders.filter((o) => canUserAccessWarehouse(user, o.warehouseId));
}

export async function getDashboardOverview(dateRangeDays: DateRangeDays = 30): Promise<DashboardOverview> {
  const [warehouses, products, levels, movements, alerts] = await Promise.all([
    getWarehouses(),
    getAllProductsRaw(),
    getWarehouseInventory(),
    getMovements(),
    getStockAlerts(),
  ]);

  const cutoffMs = Date.now() - dateRangeDays * 24 * 3600 * 1000;
  const movementsInRange = movements.filter((m) => new Date(m.createdAt).getTime() >= cutoffMs);

  const totalPhysical = levels.reduce((s, l) => s + l.physicalQty, 0);
  const totalReserved = levels.reduce((s, l) => s + l.reservedQty, 0);
  const totalAvailable = levels.reduce((s, l) => s + l.availableQty, 0);
  const totalInTransit = levels.reduce((s, l) => s + l.inTransitQty, 0);
  const totalQuarantine = levels.reduce((s, l) => s + l.damagedQuarantineQty, 0);

  const activeProductsCount = products.filter((p) => p.status === "active").length;
  const openAlerts = alerts.filter((a) => a.status === "active" || a.status === "acknowledged");
  const criticalAlertsCount = openAlerts.filter((a) => a.alertLevel === "critical").length;

  const warehouseDistribution = warehouses.map((wh) => {
    const whLevels = levels.filter((l) => l.warehouseId === wh.id);
    const whAlerts = openAlerts.filter((a) => a.warehouseId === wh.id);
    return {
      warehouseId: wh.id,
      warehouseName: wh.name,
      warehouseCode: wh.code,
      warehouseType: wh.type,
      physicalQty: whLevels.reduce((s, l) => s + l.physicalQty, 0),
      reservedQty: whLevels.reduce((s, l) => s + l.reservedQty, 0),
      availableQty: whLevels.reduce((s, l) => s + l.availableQty, 0),
      inTransitQty: whLevels.reduce((s, l) => s + l.inTransitQty, 0),
      quarantineQty: whLevels.reduce((s, l) => s + l.damagedQuarantineQty, 0),
      lowStockCount: whAlerts.length,
    };
  });

  const replenishmentItems = [...openAlerts].sort((a, b) => {
    if (a.alertLevel !== b.alertLevel) return a.alertLevel === "critical" ? -1 : 1;
    return a.availableQty - b.availableQty;
  });

  return {
    dateRangeDays,
    totalPhysical,
    totalReserved,
    totalAvailable,
    totalInTransit,
    totalQuarantine,
    activeProductsCount,
    activeAlertsCount: openAlerts.length,
    criticalAlertsCount,
    movementsInPeriodCount: movementsInRange.length,
    warehouseDistribution,
    recentMovements: movementsInRange.slice(0, 8),
    replenishmentItems: replenishmentItems.slice(0, 8),
  };
}

export async function generateUniqueSlug(name: string): Promise<string> {
  return `${slugify(name)}-${Date.now().toString().slice(-4)}`;
}
