import { describe, expect, it } from "vitest";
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
  reconcileAlertsForLevel,
  type MutableStockSnapshot,
} from "../rules";
import type { StockLevel } from "@/types/inventory";

function makeSnapshot(overrides: Partial<MutableStockSnapshot> = {}): MutableStockSnapshot {
  return {
    physicalQty: 50,
    reservedQty: 10,
    inTransitQty: 0,
    damagedQuarantineQty: 0,
    lowStockThreshold: 15,
    ...overrides,
  };
}

describe("Règles métier d'inventaire KATIVA OS", () => {
  it("calcule Disponible = Physique - Réservé et refuse les incohérences", () => {
    expect(computeAvailableStock(50, 12)).toBe(38);
    expect(computeAvailableStock(10, 10)).toBe(0);
    expect(() => computeAvailableStock(10, 11)).toThrow(InventoryDomainError);
    expect(() => computeAvailableStock(-1, 0)).toThrow(InventoryDomainError);
  });

  it("détermine correctement les statuts optimal, attention et critique", () => {
    expect(computeStockStatus(20, 15)).toBe("optimal");
    expect(computeStockStatus(15, 15)).toBe("warning");
    expect(computeStockStatus(4, 15)).toBe("critical");
    expect(computeStockStatus(0, 15)).toBe("critical");
  });

  it("route les entrées saines en stock vendable et les retours endommagés en quarantaine", () => {
    const base = makeSnapshot({ physicalQty: 20, damagedQuarantineQty: 1 });
    const sellable = applyStockEntry(base, 15, { isDamagedQuarantine: false });
    expect(sellable.physicalQty).toBe(35);
    expect(sellable.damagedQuarantineQty).toBe(1);

    const quarantined = applyStockEntry(base, 3, { isDamagedQuarantine: true });
    expect(quarantined.physicalQty).toBe(20);
    expect(quarantined.damagedQuarantineQty).toBe(4);
  });

  it("empêche toute sortie dépassant le stock disponible et protège le stock réservé", () => {
    // Physique = 20, Réservé = 15 => Disponible = 5
    const snap = makeSnapshot({ physicalQty: 20, reservedQty: 15 });
    expect(() => applyStockExit(snap, 6, "Marchandise endommagée")).toThrow(
      InventoryDomainError
    );
    expect(() => applyStockExit(snap, 3, "Expédition transfert")).toThrow(
      InventoryDomainError
    );

    const after = applyStockExit(snap, 5, "Marchandise endommagée");
    expect(after.physicalQty).toBe(15);
    expect(after.reservedQty).toBe(15);
    expect(computeAvailableStock(after.physicalQty, after.reservedQty)).toBe(0);
  });

  it("gère la contre-passation (reversal) sans rendre le stock disponible négatif", () => {
    const snap = makeSnapshot({ physicalQty: 20, reservedQty: 10 }); // dispo = 10
    const revEntryTooLarge = () =>
      applyMovementReversal(snap, {
        movementType: "entry",
        quantity: 12,
        stockBucket: "sellable",
        destinationWarehouseId: "wh-1",
        sourceWarehouseId: null,
      });
    expect(revEntryTooLarge).toThrow(InventoryDomainError);

    const revOk = applyMovementReversal(snap, {
      movementType: "exit",
      quantity: 4,
      stockBucket: "sellable",
      destinationWarehouseId: null,
      sourceWarehouseId: "wh-1",
    });
    expect(revOk.delta).toBe(4);
    expect(revOk.next.physicalQty).toBe(24);
  });

  it("assemble les packs en consommant les composants uniquement à l'assemblage", () => {
    const compSnapshots = new Map<string, MutableStockSnapshot>([
      ["c1", makeSnapshot({ physicalQty: 12, reservedQty: 2 })], // 10 dispo
      ["c2", makeSnapshot({ physicalQty: 6, reservedQty: 1 })], // 5 dispo
    ]);
    const reqs = [
      {
        componentProductId: "c1",
        componentName: "Shampooing",
        componentSku: "SKU-1",
        quantityPerBundle: 1,
      },
      {
        componentProductId: "c2",
        componentName: "Masque",
        componentSku: "SKU-2",
        quantityPerBundle: 1,
      },
    ];
    const bundleSnap = makeSnapshot({ physicalQty: 3, reservedQty: 0 });

    // Demande de 6 packs échoue car c2 n'a que 5 dispo
    expect(() => applyBundleAssembly(compSnapshots, reqs, bundleSnap, 6)).toThrow(
      InventoryDomainError
    );

    const res = applyBundleAssembly(compSnapshots, reqs, bundleSnap, 4);
    expect(res.updatedComponents.get("c1")?.physicalQty).toBe(8);
    expect(res.updatedComponents.get("c2")?.physicalQty).toBe(2);
    expect(res.updatedBundle.physicalQty).toBe(7);
  });

  it("exécute le transfert avec En transit séparé et enregistre les écarts sans ajustement silencieux", () => {
    const src = makeSnapshot({ physicalQty: 50, reservedQty: 10 }); // 40 dispo
    const dst = makeSnapshot({ physicalQty: 5, reservedQty: 2, inTransitQty: 0 });

    const dispatched = applyTransferDispatch(src, dst, 15);
    expect(dispatched.nextSource.physicalQty).toBe(35);
    expect(dispatched.nextDest.physicalQty).toBe(5); // Toujours 5 avant réception
    expect(dispatched.nextDest.inTransitQty).toBe(15);

    // Réception partielle (13 reçus sur 15) sans motif -> refusée
    expect(() => applyTransferReceipt(dispatched.nextDest, 15, 13, "")).toThrow(
      InventoryDomainError
    );

    // Réception avec motif explicite -> augmente uniquement de 13 et trace l'écart de 2
    const received = applyTransferReceipt(
      dispatched.nextDest,
      15,
      13,
      "2 flacons manquants au déchargement"
    );
    expect(received.nextDest.inTransitQty).toBe(0);
    expect(received.nextDest.physicalQty).toBe(18); // 5 + 13
    expect(received.discrepancyQty).toBe(2);
    expect(received.hasDiscrepancy).toBe(true);
  });

  it("gère réservation, livraison, annulation et retour quarantaine sur commande", () => {
    const start = makeSnapshot({ physicalQty: 20, reservedQty: 0 });
    const reserved = applyOrderReservation(start, 6);
    expect(reserved.reservedQty).toBe(6);
    expect(computeAvailableStock(reserved.physicalQty, reserved.reservedQty)).toBe(14);

    // Annulation libère la réservation
    const cancelled = applyOrderCancellation(reserved, 6);
    expect(cancelled.reservedQty).toBe(0);
    expect(cancelled.physicalQty).toBe(20);

    // Livraison déduit le physique et libère la réservation
    const delivered = applyOrderDelivery(reserved, 6);
    expect(delivered.physicalQty).toBe(14);
    expect(delivered.reservedQty).toBe(0);

    // Retour endommagé va en quarantaine, jamais en stock vendable
    const retDamaged = applyOrderReturn(
      delivered,
      { productId: "p1", quantity: 6 },
      2,
      "damaged"
    );
    expect(retDamaged.bucket).toBe("quarantine");
    expect(retDamaged.next.physicalQty).toBe(14);
    expect(retDamaged.next.damagedQuarantineQty).toBe(2);
  });

  it("évite les doublons d'alerte active pour un même produit/entrepôt et résout automatiquement", () => {
    const level: StockLevel = {
      id: "lvl-1",
      productId: "p1",
      productSku: "KAT-MAC-SH-355",
      productName: "Shampooing Macadamia",
      categoryId: "c1",
      categoryName: "Macadamia",
      formatVolume: "355 ml",
      productType: "individual",
      productStatus: "active",
      imageUrl: "/products/macadamia-shampoo.svg",
      warehouseId: "w1",
      warehouseCode: "COM-A",
      warehouseName: "Commercial A",
      warehouseType: "commercial",
      physicalQty: 8,
      reservedQty: 2,
      availableQty: 6,
      inTransitQty: 0,
      damagedQuarantineQty: 0,
      lowStockThreshold: 10,
      stockStatus: "warning",
      updatedAt: new Date().toISOString(),
    };

    const first = reconcileAlertsForLevel([], level, "2026-12-01T10:00:00Z");
    expect(first).toHaveLength(1);
    expect(first[0].status).toBe("active");

    // Deuxième déclenchement : mise à jour sans doublon
    const second = reconcileAlertsForLevel(
      first,
      { ...level, physicalQty: 3, availableQty: 1 },
      "2026-12-01T11:00:00Z"
    );
    expect(second).toHaveLength(1);
    expect(second[0].alertLevel).toBe("critical");

    // Réapprovisionnement au-dessus du seuil -> résolution
    const resolved = reconcileAlertsForLevel(
      second,
      { ...level, physicalQty: 25, availableQty: 23 },
      "2026-12-01T12:00:00Z"
    );
    expect(resolved[0].status).toBe("resolved");
  });
});
