import { beforeEach, describe, expect, it } from "vitest";
import { DEMO_USERS, DEMO_WAREHOUSES } from "../demo-data";
import {
  demoAssembleBundle,
  demoCreateAndConfirmOrder,
  demoCreateProduct,
  demoOrderLifecycle,
  demoPerformStockExit,
  demoTransitionTransfer,
  demoUpdateProduct,
  getDemoStore,
  resetDemoStore,
} from "../demo-store";
import { InventoryDomainError } from "@/lib/inventory/rules";

const MAIN_WH = DEMO_WAREHOUSES[0].id;
const COM_A_WH = DEMO_WAREHOUSES[1].id;
const COM_B_WH = DEMO_WAREHOUSES[2].id;

describe("Concurrence, RBAC et Workflows Commerciaux (Demo Store)", () => {
  beforeEach(() => {
    resetDemoStore();
  });

  it("empêche la survente lors de sorties manuelles concurrentes sur le même stock", async () => {
    const store = getDemoStore();
    // Huile Argan Oil au Dépôt principal : physique = 28, réservé = 6 -> 22 dispo
    const arganId = "33333333-3333-4333-8333-333333333304";
    const results = await Promise.allSettled([
      demoPerformStockExit(DEMO_USERS.admin, {
        productId: arganId,
        warehouseId: MAIN_WH,
        quantity: 15,
        reason: "Ajustement d'inventaire",
      }),
      demoPerformStockExit(DEMO_USERS.admin, {
        productId: arganId,
        warehouseId: MAIN_WH,
        quantity: 15,
        reason: "Marchandise endommagée",
      }),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    const level = store.stockLevels.find(
      (l) => l.productId === arganId && l.warehouseId === MAIN_WH
    )!;
    expect(level.availableQty).toBe(7); // 22 - 15
    expect(level.availableQty).toBeGreaterThanOrEqual(0);
  });

  it("empêche les réservations concurrentes de dépasser le stock disponible d'un commercial", async () => {
    const store = getDemoStore();
    // Commercial A — Deep Hydration : physique 22, réservé 2 -> 20 dispo
    const deepId = "33333333-3333-4333-8333-333333333303";
    const results = await Promise.allSettled([
      demoCreateAndConfirmOrder(DEMO_USERS.commercialA, {
        warehouseId: COM_A_WH,
        customerName: "Client 1",
        items: [{ productId: deepId, quantity: 12 }],
      }),
      demoCreateAndConfirmOrder(DEMO_USERS.commercialA, {
        warehouseId: COM_A_WH,
        customerName: "Client 2",
        items: [{ productId: deepId, quantity: 12 }],
      }),
    ]);

    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);

    const level = store.stockLevels.find(
      (l) => l.productId === deepId && l.warehouseId === COM_A_WH
    )!;
    expect(level.availableQty).toBe(8);
  });

  it("isole strictement le stock des commerciaux : impossible de vendre depuis le Dépôt principal", async () => {
    const shampooId = "33333333-3333-4333-8333-333333333301";
    await expect(
      demoCreateAndConfirmOrder(DEMO_USERS.commercialA, {
        warehouseId: MAIN_WH,
        customerName: "Client interdit",
        items: [{ productId: shampooId, quantity: 1 }],
      })
    ).rejects.toThrow(InventoryDomainError);

    await expect(
      demoCreateAndConfirmOrder(DEMO_USERS.commercialA, {
        warehouseId: COM_B_WH,
        customerName: "Client autre commercial",
        items: [{ productId: shampooId, quantity: 1 }],
      })
    ).rejects.toThrow(InventoryDomainError);
  });

  it("vendre un Pack Hyaluronic Complet déduit uniquement le SKU bundle, jamais les composants", async () => {
    const store = getDemoStore();
    const bundleId = "33333333-3333-4333-8333-333333333305";
    const compBefore = store.stockLevels
      .filter((l) => l.productSku.startsWith("KAT-HYA-") && l.productSku !== "KAT-HYA-PK")
      .map((l) => ({ id: l.id, phys: l.physicalQty }));

    const order = await demoCreateAndConfirmOrder(DEMO_USERS.commercialA, {
      warehouseId: COM_A_WH,
      customerName: "Salon Rabat Pack",
      items: [{ productId: bundleId, quantity: 2 }],
    });
    await demoOrderLifecycle(DEMO_USERS.commercialA, order.id, "deliver");

    const bundleLvl = store.stockLevels.find(
      (l) => l.productId === bundleId && l.warehouseId === COM_A_WH
    )!;
    expect(bundleLvl.physicalQty).toBe(9); // 11 - 2

    for (const prev of compBefore) {
      const now = store.stockLevels.find((l) => l.id === prev.id)!;
      expect(now.physicalQty).toBe(prev.phys);
    }
  });

  it("préserve le prix unitaire historique des commandes après modification du prix catalogue", async () => {
    const store = getDemoStore();
    const shampooId = "33333333-3333-4333-8333-333333333301";
    const order = await demoCreateAndConfirmOrder(DEMO_USERS.commercialA, {
      warehouseId: COM_A_WH,
      customerName: "Salon Prix Figé",
      items: [{ productId: shampooId, quantity: 3 }],
    });
    expect(order.items[0].unitPriceMad).toBe(80);

    await demoUpdateProduct(DEMO_USERS.admin, {
      id: shampooId,
      sellingPriceMad: 105,
    });

    const savedOrder = store.orders.find((o) => o.id === order.id)!;
    expect(savedOrder.items[0].unitPriceMad).toBe(80);
    expect(savedOrder.totalAmountMad).toBe(240);
  });

  it("restreint la création produit aux administrateurs et exécute l'assemblage de pack", async () => {
    await expect(
      demoCreateProduct(DEMO_USERS.commercialA, {
        sku: "KAT-TEST-1",
        name: "Test",
        categoryId: "22222222-2222-4222-8222-222222222201",
        formatVolume: "100 ml",
        productType: "individual",
        description: "",
        sellingPriceMad: 50,
        status: "active",
      })
    ).rejects.toThrow(InventoryDomainError);

    const store = getDemoStore();
    const bundleId = "33333333-3333-4333-8333-333333333305";
    const beforeBundle = store.stockLevels.find(
      (l) => l.productId === bundleId && l.warehouseId === MAIN_WH
    )!.physicalQty;

    await demoAssembleBundle(DEMO_USERS.warehouse, {
      bundleProductId: bundleId,
      warehouseId: MAIN_WH,
      quantity: 3,
    });

    const afterBundle = store.stockLevels.find(
      (l) => l.productId === bundleId && l.warehouseId === MAIN_WH
    )!.physicalQty;
    expect(afterBundle).toBe(beforeBundle + 3);
  });

  it("suit le transfert complet jusqu'à réception par le commercial concerné", async () => {
    const store = getDemoStore();
    // trf-104 est demandé pour Commercial A (20 unités Après-shampooing Macadamia)
    await demoTransitionTransfer(DEMO_USERS.admin, {
      transferId: "trf-104",
      nextStatus: "approved",
    });
    await demoTransitionTransfer(DEMO_USERS.warehouse, {
      transferId: "trf-104",
      nextStatus: "preparing",
    });
    await demoTransitionTransfer(DEMO_USERS.warehouse, {
      transferId: "trf-104",
      nextStatus: "dispatched",
    });

    const comALvlTransit = store.stockLevels.find(
      (l) =>
        l.productId === "33333333-3333-4333-8333-333333333302" &&
        l.warehouseId === COM_A_WH
    )!;
    expect(comALvlTransit.inTransitQty).toBe(20);
    expect(comALvlTransit.physicalQty).toBe(14); // Toujours 14 avant réception

    // Commercial B ne peut pas réceptionner le transfert destiné à Commercial A
    await expect(
      demoTransitionTransfer(DEMO_USERS.commercialB, {
        transferId: "trf-104",
        nextStatus: "received",
      })
    ).rejects.toThrow(InventoryDomainError);

    // Commercial A confirme réception de 19 unités (1 manquant)
    await demoTransitionTransfer(DEMO_USERS.commercialA, {
      transferId: "trf-104",
      nextStatus: "received",
      items: [
        {
          productId: "33333333-3333-4333-8333-333333333302",
          quantity: 19,
          discrepancyReason: "1 flacon abîmé pendant transport",
        },
      ],
    });

    const comALvlAfter = store.stockLevels.find(
      (l) =>
        l.productId === "33333333-3333-4333-8333-333333333302" &&
        l.warehouseId === COM_A_WH
    )!;
    expect(comALvlAfter.inTransitQty).toBe(0);
    expect(comALvlAfter.physicalQty).toBe(33); // 14 + 19
  });

  it("contient les 79 références KATIVA sans doublon d'ID, de SKU ni de slug", () => {
    const store = getDemoStore();
    expect(store.categories).toHaveLength(11);
    expect(store.products).toHaveLength(79);

    const ids = new Set(store.products.map((p) => p.id));
    const skus = new Set(store.products.map((p) => p.sku));
    const slugs = new Set(store.products.map((p) => p.slug));
    const catIds = new Set(store.categories.map((c) => c.id));

    expect(ids.size).toBe(79);
    expect(skus.size).toBe(79);
    expect(slugs.size).toBe(79);
    for (const p of store.products) {
      expect(catIds.has(p.categoryId)).toBe(true);
    }
  });
});
