import type {
  BundleComponent,
  Order,
  Product,
  ProductCategory,
  SessionUser,
  StockAlert,
  StockLevel,
  StockMovement,
  StockTransfer,
  Warehouse,
} from "@/types/inventory";
import { computeAvailableStock, computeStockStatus, reconcileAlertsForLevel } from "@/lib/inventory/rules";
import { slugify } from "@/lib/utils";

export const DEMO_USERS: Record<string, SessionUser> = {
  admin: {
    id: "00000000-0000-4000-8000-000000000001",
    email: "admin@kativa-demo.ma",
    fullName: "Salma Benali (Admin)",
    role: "admin",
    assignedWarehouseIds: [
      "11111111-1111-4111-8111-111111111101",
      "11111111-1111-4111-8111-111111111102",
      "11111111-1111-4111-8111-111111111103",
    ],
    isDemoMode: true,
  },
  warehouse: {
    id: "00000000-0000-4000-8000-000000000002",
    email: "entrepot@kativa-demo.ma",
    fullName: "Youssef El Amrani (Dépôt principal)",
    role: "warehouse",
    assignedWarehouseIds: ["11111111-1111-4111-8111-111111111101"],
    isDemoMode: true,
  },
  commercialA: {
    id: "00000000-0000-4000-8000-000000000003",
    email: "commercial.a@kativa-demo.ma",
    fullName: "Nadia Chraibi (Commercial A)",
    role: "commercial",
    assignedWarehouseIds: ["11111111-1111-4111-8111-111111111102"],
    isDemoMode: true,
  },
  commercialB: {
    id: "00000000-0000-4000-8000-000000000004",
    email: "commercial.b@kativa-demo.ma",
    fullName: "Karim Tazi (Commercial B)",
    role: "commercial",
    assignedWarehouseIds: ["11111111-1111-4111-8111-111111111103"],
    isDemoMode: true,
  },
};

export const DEMO_WAREHOUSES: Warehouse[] = [
  {
    id: "11111111-1111-4111-8111-111111111101",
    code: "DEP-MAIN",
    name: "Dépôt principal",
    type: "main",
    city: "Casablanca",
    address: "Zone Industrielle Sidi Bernoussi, Lot 18 (Données fictives)",
    isActive: true,
  },
  {
    id: "11111111-1111-4111-8111-111111111102",
    code: "COM-A",
    name: "Commercial A",
    type: "commercial",
    city: "Rabat",
    address: "Agdal, Avenue Fal Ould Oumeir — Zone Nord (Données fictives)",
    isActive: true,
  },
  {
    id: "11111111-1111-4111-8111-111111111103",
    code: "COM-B",
    name: "Commercial B",
    type: "commercial",
    city: "Marrakech",
    address: "Guéliz, Rue de la Liberté — Zone Sud (Données fictives)",
    isActive: true,
  },
];

export const CAT_IDS = {
  macadamia: "22222222-2222-4222-8222-222222222201",
  argan: "22222222-2222-4222-8222-222222222202",
  keratina: "22222222-2222-4222-8222-222222222203",
  hyaluronic: "22222222-2222-4222-8222-222222222204",
  packs: "22222222-2222-4222-8222-222222222205",
  coconut: "22222222-2222-4222-8222-222222222206",
  colageno: "22222222-2222-4222-8222-222222222207",
  postAlisado: "22222222-2222-4222-8222-222222222208",
  lissage: "22222222-2222-4222-8222-222222222209",
  happyAnne: "22222222-2222-4222-8222-222222222210",
  colorTherapy: "22222222-2222-4222-8222-222222222211",
} as const;

export const DEMO_CATEGORIES: ProductCategory[] = [
  { id: CAT_IDS.macadamia, name: "Macadamia", slug: "macadamia", description: "Gamme Macadamia (Shampoo, Conditioner, Deep Traitement, Oil)", sortOrder: 1 },
  { id: CAT_IDS.argan, name: "Argan Oil", slug: "argan-oil", description: "Gamme Argan Oil (Shampoo, Conditioner, Deep Traitement, Oil)", sortOrder: 2 },
  { id: CAT_IDS.keratina, name: "Keratina", slug: "keratina", description: "Gamme Keratina (Shampoo, Conditioner, Deep Traitement, Oil)", sortOrder: 3 },
  { id: CAT_IDS.coconut, name: "Coconut", slug: "coconut", description: "Gamme Coconut (Shampoo, Conditioner, Deep Traitement, Oil, Serum-Cream)", sortOrder: 4 },
  { id: CAT_IDS.colageno, name: "Colageno", slug: "colageno", description: "Gamme Colageno (Shampoo, Conditioner, Deep Traitement, Oil)", sortOrder: 5 },
  { id: CAT_IDS.hyaluronic, name: "Hyaluronic", slug: "hyaluronic", description: "Gamme Hyaluronic (Shampoo, Conditioner, Deep Traitement)", sortOrder: 6 },
  { id: CAT_IDS.postAlisado, name: "Post Alisado", slug: "post-alisado", description: "Gamme Post Alisado 250 ml", sortOrder: 7 },
  { id: CAT_IDS.lissage, name: "Lissage", slug: "lissage", description: "Kits de lissage brésilien & express", sortOrder: 8 },
  { id: CAT_IDS.happyAnne, name: "Happy Anne", slug: "happy-anne", description: "Gammes Happy Anne (SUPER, EXTRA, LISO, DETOX, BLUE PLEX)", sortOrder: 9 },
  { id: CAT_IDS.colorTherapy, name: "Color Therapy", slug: "color-therapy", description: "Gamme Color Therapy 250 ml", sortOrder: 10 },
  { id: CAT_IDS.packs, name: "Packs & Coffrets", slug: "packs-coffrets", description: "Bundles pré-assemblés en stock autonome", sortOrder: 11 },
];

const daysAgoIso = (days: number, hours = 0): string =>
  new Date(Date.now() - (days * 24 + hours) * 3600 * 1000).toISOString();

const DEFAULT_PRICE_BY_VOLUME: Record<string, number> = {
  "60 ml": 120,
  "200 ml": 95,
  "250 ml": 65,
  "300 ml": 110,
  "340 ml": 75,
  "355 ml": 80,
  "500 ml": 110,
  "550 ml": 120,
  "1000 ml": 175,
  "Kit lissage": 180,
  "Kit express": 150,
};

function makeProductSpec(
  id: string,
  sku: string,
  name: string,
  categoryId: string,
  categoryName: string,
  formatVolume: string,
  imageUrl: string,
  options?: {
    sellingPriceMad?: number;
    costPriceMad?: number;
    productType?: "individual" | "bundle";
    description?: string;
    bundleComponents?: BundleComponent[];
    isReferenced?: boolean;
  }
): Product {
  const selling = options?.sellingPriceMad ?? DEFAULT_PRICE_BY_VOLUME[formatVolume] ?? 80;
  const cost = options?.costPriceMad ?? Math.round(selling * 0.54);
  return {
    id,
    sku,
    name,
    slug: slugify(`${name}-${formatVolume}`),
    categoryId,
    categoryName,
    formatVolume,
    productType: options?.productType ?? "individual",
    description:
      options?.description ??
      `${name} (${formatVolume}) — Gamme ${categoryName}. Prix indicatif modifiable dans la fiche produit.`,
    sellingPriceMad: selling,
    costPriceMad: cost,
    status: "active",
    imageUrl,
    isReferenced: options?.isReferenced ?? false,
    createdAt: daysAgoIso(90),
    updatedAt: daysAgoIso(1),
    bundleComponents: options?.bundleComponents,
  };
}

function buildDuoSeries(
  prefixSku: string,
  rangeName: string,
  categoryId: string,
  imageUrl: string,
  volumes: string[],
  startIdx: number,
  overrides?: Record<string, { id: string; name?: string; price?: number; img?: string; ref?: boolean }>
): { products: Product[]; nextIdx: number } {
  const products: Product[] = [];
  let idx = startIdx;

  for (const kind of ["Shampoo", "Conditioner"] as const) {
    const kindCode = kind === "Shampoo" ? "SH" : "CO";
    for (const vol of volumes) {
      const volNum = vol.replace(/\s*ml/i, "");
      const sku = `KAT-${prefixSku}-${kindCode}-${volNum}`;
      const ov = overrides?.[sku];
      const id =
        ov?.id ?? `33333333-3333-4333-8333-33333333${String(idx++).padStart(4, "0")}`;
      const displayName = ov?.name ?? `${kind} ${rangeName}`;
      products.push(
        makeProductSpec(id, sku, displayName, categoryId, rangeName, vol, ov?.img ?? imageUrl, {
          sellingPriceMad: ov?.price,
          isReferenced: ov?.ref ?? false,
        })
      );
    }
  }

  return { products, nextIdx: idx };
}

export function createInitialDemoProducts(): Product[] {
  const bundleComponents: BundleComponent[] = [
    {
      id: "bc-01",
      bundleProductId: "33333333-3333-4333-8333-333333333305",
      componentProductId: "33333333-3333-4333-8333-333333333307",
      componentSku: "KAT-HYA-SH-355",
      componentName: "Shampoo Hyaluronic",
      componentFormatVolume: "355 ml",
      quantity: 1,
    },
    {
      id: "bc-02",
      bundleProductId: "33333333-3333-4333-8333-333333333305",
      componentProductId: "33333333-3333-4333-8333-333333333309",
      componentSku: "KAT-HYA-CO-355",
      componentName: "Conditioner Hyaluronic",
      componentFormatVolume: "355 ml",
      quantity: 1,
    },
    {
      id: "bc-03",
      bundleProductId: "33333333-3333-4333-8333-333333333305",
      componentProductId: "33333333-3333-4333-8333-333333333308",
      componentSku: "KAT-HYA-DE-300",
      componentName: "Deep Traitement Hyaluronic",
      componentFormatVolume: "300 ml",
      quantity: 1,
    },
  ];

  const list: Product[] = [];
  let seq = 100;
  const nextId = () => `33333333-3333-4333-8333-33333333${String(seq++).padStart(4, "0")}`;

  // 1. MACADAMIA
  list.push(
    makeProductSpec(
      "33333333-3333-4333-8333-333333333303",
      "KAT-MAC-DE-300",
      "Deep Hydration Treatment",
      CAT_IDS.macadamia,
      "Macadamia",
      "300 ml",
      "/products/deep-hydration.svg",
      { sellingPriceMad: 110, costPriceMad: 58, isReferenced: true }
    ),
    makeProductSpec(
      nextId(),
      "KAT-MAC-OI-60",
      "OIL Macadamia",
      CAT_IDS.macadamia,
      "Macadamia",
      "60 ml",
      "/products/cat-macadamia.svg"
    )
  );
  const mac = buildDuoSeries("MAC", "Macadamia", CAT_IDS.macadamia, "/products/cat-macadamia.svg", ["355 ml", "500 ml", "1000 ml"], seq, {
    "KAT-MAC-SH-355": {
      id: "33333333-3333-4333-8333-333333333301",
      name: "Shampooing Macadamia",
      price: 80,
      img: "/products/macadamia-shampoo.svg",
      ref: true,
    },
    "KAT-MAC-CO-355": {
      id: "33333333-3333-4333-8333-333333333302",
      name: "Après-shampooing Macadamia",
      price: 80,
      img: "/products/macadamia-conditioner.svg",
      ref: true,
    },
  });
  list.push(...mac.products);
  seq = mac.nextIdx;

  // 2. ARGAN OIL
  list.push(
    makeProductSpec(
      nextId(),
      "KAT-ARG-DE-300",
      "Deep Traitement Argan Oil",
      CAT_IDS.argan,
      "Argan Oil",
      "300 ml",
      "/products/cat-argan.svg"
    ),
    makeProductSpec(
      "33333333-3333-4333-8333-333333333304",
      "KAT-ARG-OI-60",
      "Huile Argan Oil",
      CAT_IDS.argan,
      "Argan Oil",
      "60 ml",
      "/products/argan-oil.svg",
      { sellingPriceMad: 120, costPriceMad: 64, isReferenced: true }
    )
  );
  const arg = buildDuoSeries(
    "ARG",
    "Argan Oil",
    CAT_IDS.argan,
    "/products/cat-argan.svg",
    ["250 ml", "355 ml", "500 ml", "550 ml", "1000 ml"],
    seq
  );
  list.push(...arg.products);
  seq = arg.nextIdx;

  // 3. KERATINA
  list.push(
    makeProductSpec(
      nextId(),
      "KAT-KER-DE-300",
      "Deep Traitement Keratina",
      CAT_IDS.keratina,
      "Keratina",
      "300 ml",
      "/products/cat-keratina.svg"
    ),
    makeProductSpec(
      nextId(),
      "KAT-KER-OI-60",
      "OIL Keratina",
      CAT_IDS.keratina,
      "Keratina",
      "60 ml",
      "/products/cat-keratina.svg"
    )
  );
  const ker = buildDuoSeries(
    "KER",
    "Keratina",
    CAT_IDS.keratina,
    "/products/cat-keratina.svg",
    ["250 ml", "355 ml", "500 ml", "550 ml", "1000 ml"],
    seq,
    {
      "KAT-KER-SH-355": {
        id: "33333333-3333-4333-8333-333333333306",
        name: "Shampooing Keratina",
        price: 80,
        img: "/products/keratina-shampoo.svg",
        ref: true,
      },
    }
  );
  list.push(...ker.products);
  seq = ker.nextIdx;

  // 4. COCONUT
  list.push(
    makeProductSpec(
      nextId(),
      "KAT-COC-DE-300",
      "Deep Traitement Coconut",
      CAT_IDS.coconut,
      "Coconut",
      "300 ml",
      "/products/cat-coconut.svg"
    ),
    makeProductSpec(
      nextId(),
      "KAT-COC-OI-60",
      "OIL Coconut",
      CAT_IDS.coconut,
      "Coconut",
      "60 ml",
      "/products/cat-coconut.svg"
    ),
    makeProductSpec(
      nextId(),
      "KAT-COC-SC-200",
      "Serum-Cream Coconut",
      CAT_IDS.coconut,
      "Coconut",
      "200 ml",
      "/products/cat-coconut.svg"
    )
  );
  const coc = buildDuoSeries(
    "COC",
    "Coconut",
    CAT_IDS.coconut,
    "/products/cat-coconut.svg",
    ["250 ml", "355 ml", "500 ml", "550 ml", "1000 ml"],
    seq
  );
  list.push(...coc.products);
  seq = coc.nextIdx;

  // 5. COLAGENO
  list.push(
    makeProductSpec(
      nextId(),
      "KAT-COL-DE-300",
      "Deep Traitement Colageno",
      CAT_IDS.colageno,
      "Colageno",
      "300 ml",
      "/products/cat-colageno.svg"
    ),
    makeProductSpec(
      nextId(),
      "KAT-COL-OI-60",
      "OIL Colageno",
      CAT_IDS.colageno,
      "Colageno",
      "60 ml",
      "/products/cat-colageno.svg"
    )
  );
  const col = buildDuoSeries(
    "COL",
    "Colageno",
    CAT_IDS.colageno,
    "/products/cat-colageno.svg",
    ["250 ml", "355 ml", "500 ml", "550 ml", "1000 ml"],
    seq
  );
  list.push(...col.products);
  seq = col.nextIdx;

  // 6. HYALURONIC + PACK HYALURONIC COMPLET (BUNDLE)
  list.push(
    makeProductSpec(
      "33333333-3333-4333-8333-333333333308",
      "KAT-HYA-DE-300",
      "Deep Traitement Hyaluronic",
      CAT_IDS.hyaluronic,
      "Hyaluronic",
      "300 ml",
      "/products/hyaluronic-mask.svg",
      { sellingPriceMad: 135, costPriceMad: 72, isReferenced: true }
    ),
    makeProductSpec(
      "33333333-3333-4333-8333-333333333307",
      "KAT-HYA-SH-355",
      "Shampoo Hyaluronic",
      CAT_IDS.hyaluronic,
      "Hyaluronic",
      "355 ml",
      "/products/hyaluronic-shampoo.svg",
      { sellingPriceMad: 95, costPriceMad: 51, isReferenced: true }
    ),
    makeProductSpec(
      "33333333-3333-4333-8333-333333333309",
      "KAT-HYA-CO-355",
      "Conditioner Hyaluronic",
      CAT_IDS.hyaluronic,
      "Hyaluronic",
      "355 ml",
      "/products/cat-hyaluronic.svg",
      { sellingPriceMad: 95, costPriceMad: 51, isReferenced: true }
    ),
    makeProductSpec(
      "33333333-3333-4333-8333-333333333305",
      "KAT-HYA-PK",
      "Pack Hyaluronic Complet",
      CAT_IDS.packs,
      "Packs & Coffrets",
      "Bundle (3 soins)",
      "/products/pack-hyaluronic.svg",
      {
        sellingPriceMad: 349,
        costPriceMad: 195,
        productType: "bundle",
        description:
          "Coffret pré-assemblé SKU indépendant (Shampoo 355ml + Conditioner 355ml + Deep Traitement 300ml Hyaluronic).",
        bundleComponents,
        isReferenced: true,
      }
    )
  );

  // 7. POST ALISADO
  list.push(
    makeProductSpec(
      nextId(),
      "KAT-PAL-DE-250",
      "Deep Traitement Post Alisado",
      CAT_IDS.postAlisado,
      "Post Alisado",
      "250 ml",
      "/products/cat-post-alisado.svg"
    ),
    makeProductSpec(
      nextId(),
      "KAT-PAL-SH-250",
      "Shampoo Post Alisado",
      CAT_IDS.postAlisado,
      "Post Alisado",
      "250 ml",
      "/products/cat-post-alisado.svg"
    ),
    makeProductSpec(
      nextId(),
      "KAT-PAL-CO-250",
      "Conditioner Post Alisado",
      CAT_IDS.postAlisado,
      "Post Alisado",
      "250 ml",
      "/products/cat-post-alisado.svg"
    )
  );

  // 8. LISSAGE
  list.push(
    makeProductSpec(
      nextId(),
      "KAT-LIS-PRO",
      "Professional Alisado Brésilieno",
      CAT_IDS.lissage,
      "Lissage",
      "Kit lissage",
      "/products/cat-lissage.svg"
    ),
    makeProductSpec(
      nextId(),
      "KAT-LIS-EXP",
      "Keratin Alisado Brésilien Express",
      CAT_IDS.lissage,
      "Lissage",
      "Kit express",
      "/products/cat-lissage.svg"
    ),
    makeProductSpec(
      nextId(),
      "KAT-LIS-HAP",
      "Super Alisado Happy Anne",
      CAT_IDS.lissage,
      "Lissage",
      "Kit lissage",
      "/products/cat-lissage.svg"
    )
  );

  // 9. HAPPY ANNE
  const happyVariants = [
    { code: "SUP", label: "SUPER" },
    { code: "EXT", label: "EXTRA" },
    { code: "LIS", label: "LISO" },
    { code: "DET", label: "DETOX" },
    { code: "BLU", label: "BLUE PLEX" },
  ];
  for (const v of happyVariants) {
    list.push(
      makeProductSpec(
        nextId(),
        `KAT-HAN-${v.code}-SH-340`,
        `Happy Anne ${v.label} — Shampoo`,
        CAT_IDS.happyAnne,
        "Happy Anne",
        "340 ml",
        "/products/cat-happy-anne.svg"
      ),
      makeProductSpec(
        nextId(),
        `KAT-HAN-${v.code}-CO-340`,
        `Happy Anne ${v.label} — Conditioner`,
        CAT_IDS.happyAnne,
        "Happy Anne",
        "340 ml",
        "/products/cat-happy-anne.svg"
      )
    );
  }

  // 10. COLOR THERAPY
  list.push(
    makeProductSpec(
      nextId(),
      "KAT-COLT-SH-250",
      "Color Therapy — Shampoo",
      CAT_IDS.colorTherapy,
      "Color Therapy",
      "250 ml",
      "/products/cat-color-therapy.svg"
    ),
    makeProductSpec(
      nextId(),
      "KAT-COLT-CO-250",
      "Color Therapy — Conditioner",
      CAT_IDS.colorTherapy,
      "Color Therapy",
      "250 ml",
      "/products/cat-color-therapy.svg"
    )
  );

  return list;
}

function buildLevel(
  id: string,
  product: Product,
  warehouse: Warehouse,
  physicalQty: number,
  reservedQty: number,
  inTransitQty: number,
  damagedQuarantineQty: number,
  lowStockThreshold: number
): StockLevel {
  const availableQty = computeAvailableStock(physicalQty, reservedQty);
  return {
    id,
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
    physicalQty,
    reservedQty,
    availableQty,
    inTransitQty,
    damagedQuarantineQty,
    lowStockThreshold,
    stockStatus: computeStockStatus(availableQty, lowStockThreshold),
    updatedAt: daysAgoIso(0, 2),
  };
}

export function createInitialDemoStockLevels(products: Product[]): StockLevel[] {
  const pMap = new Map(products.map((p) => [p.sku, p]));
  const [main, comA, comB] = DEMO_WAREHOUSES;

  const specs: Array<[string, Warehouse, number, number, number, number, number]> = [
    // Dépôt principal (produits actifs suivis + composants Pack Hyaluronic)
    ["KAT-MAC-SH-355", main, 240, 20, 0, 3, 40],
    ["KAT-MAC-CO-355", main, 185, 12, 0, 1, 35],
    ["KAT-MAC-DE-300", main, 96, 8, 0, 0, 25],
    ["KAT-ARG-OI-60", main, 28, 6, 0, 2, 30],
    ["KAT-HYA-PK", main, 54, 4, 0, 0, 15],
    ["KAT-KER-SH-355", main, 160, 15, 0, 0, 30],
    ["KAT-HYA-SH-355", main, 90, 0, 0, 0, 20],
    ["KAT-HYA-DE-300", main, 84, 0, 0, 0, 20],
    ["KAT-HYA-CO-355", main, 76, 0, 0, 0, 20],

    // Commercial A
    ["KAT-MAC-SH-355", comA, 42, 6, 15, 0, 15],
    ["KAT-MAC-CO-355", comA, 14, 4, 0, 1, 15],
    ["KAT-MAC-DE-300", comA, 22, 2, 0, 0, 10],
    ["KAT-ARG-OI-60", comA, 5, 3, 12, 0, 10],
    ["KAT-HYA-PK", comA, 11, 2, 5, 0, 6],
    ["KAT-KER-SH-355", comA, 36, 4, 0, 0, 12],

    // Commercial B
    ["KAT-MAC-SH-355", comB, 31, 5, 0, 0, 12],
    ["KAT-MAC-CO-355", comB, 28, 3, 0, 0, 12],
    ["KAT-MAC-DE-300", comB, 4, 4, 10, 0, 10],
    ["KAT-ARG-OI-60", comB, 19, 1, 0, 0, 8],
    ["KAT-HYA-PK", comB, 6, 1, 0, 0, 6],
    ["KAT-KER-SH-355", comB, 25, 2, 0, 0, 10],
  ];

  return specs.map(([sku, wh, phys, res, tr, quar, th], idx) => {
    const product = pMap.get(sku)!;
    return buildLevel(`lvl-${idx + 1}`, product, wh, phys, res, tr, quar, th);
  });
}

export function createInitialDemoAlerts(levels: StockLevel[]): StockAlert[] {
  let alerts: StockAlert[] = [];
  const nowIso = daysAgoIso(0, 4);
  for (const lvl of levels) {
    alerts = reconcileAlertsForLevel(alerts, lvl, nowIso);
  }
  return alerts;
}

export function createInitialDemoMovements(): StockMovement[] {
  return [
    {
      id: "mvt-1001",
      movementNumber: "MVT-2026-01001",
      productId: "33333333-3333-4333-8333-333333333301",
      productSku: "KAT-MAC-SH-355",
      productName: "Shampooing Macadamia",
      movementType: "entry",
      sourceWarehouseId: null,
      sourceWarehouseName: null,
      destinationWarehouseId: "11111111-1111-4111-8111-111111111101",
      destinationWarehouseName: "Dépôt principal",
      quantity: 120,
      stockBucket: "sellable",
      reason: "Réception fournisseur",
      referenceType: "purchase_order",
      referenceId: null,
      referenceCode: "BL-IMP-2026-084",
      reversedMovementId: null,
      isReversed: false,
      notes: "Arrivage conteneur port de Casablanca [Fictif]",
      performedBy: DEMO_USERS.admin.id,
      performedByName: DEMO_USERS.admin.fullName,
      createdAt: daysAgoIso(2, 3),
    },
    {
      id: "mvt-1002",
      movementNumber: "MVT-2026-01002",
      productId: "33333333-3333-4333-8333-333333333305",
      productSku: "KAT-HYA-PK",
      productName: "Pack Hyaluronic Complet",
      movementType: "bundle_assembly_in",
      sourceWarehouseId: null,
      sourceWarehouseName: null,
      destinationWarehouseId: "11111111-1111-4111-8111-111111111101",
      destinationWarehouseName: "Dépôt principal",
      quantity: 20,
      stockBucket: "sellable",
      reason: "Assemblage pack terminé",
      referenceType: "bundle_assembly",
      referenceId: "33333333-3333-4333-8333-333333333305",
      referenceCode: "ASM-2026-019",
      reversedMovementId: null,
      isReversed: false,
      notes: "Pré-assemblage de 20 packs Hyaluronic [Fictif]",
      performedBy: DEMO_USERS.warehouse.id,
      performedByName: DEMO_USERS.warehouse.fullName,
      createdAt: daysAgoIso(1, 5),
    },
    {
      id: "mvt-1003",
      movementNumber: "MVT-2026-01003",
      productId: "33333333-3333-4333-8333-333333333304",
      productSku: "KAT-ARG-OI-60",
      productName: "Huile Argan Oil",
      movementType: "transfer_out",
      sourceWarehouseId: "11111111-1111-4111-8111-111111111101",
      sourceWarehouseName: "Dépôt principal",
      destinationWarehouseId: "11111111-1111-4111-8111-111111111102",
      destinationWarehouseName: "Commercial A",
      quantity: 12,
      stockBucket: "in_transit",
      reason: "Expédition transfert inter-entrepôts",
      referenceType: "transfer",
      referenceId: "trf-102",
      referenceCode: "TRF-2026-0102",
      reversedMovementId: null,
      isReversed: false,
      notes: "Lot expédié vers Rabat, attente confirmation réception [Fictif]",
      performedBy: DEMO_USERS.warehouse.id,
      performedByName: DEMO_USERS.warehouse.fullName,
      createdAt: daysAgoIso(0, 6),
    },
    {
      id: "mvt-1004",
      movementNumber: "MVT-2026-01004",
      productId: "33333333-3333-4333-8333-333333333302",
      productSku: "KAT-MAC-CO-355",
      productName: "Après-shampooing Macadamia",
      movementType: "return_quarantine",
      sourceWarehouseId: null,
      sourceWarehouseName: null,
      destinationWarehouseId: "11111111-1111-4111-8111-111111111102",
      destinationWarehouseName: "Commercial A",
      quantity: 1,
      stockBucket: "quarantine",
      reason: "Retour client endommagé / ouvert (quarantaine)",
      referenceType: "order",
      referenceId: "ord-1988",
      referenceCode: "CMD-2026-1988",
      reversedMovementId: null,
      isReversed: false,
      notes: "Flacon descellé lors de la livraison — isolé hors stock vendable [Fictif]",
      performedBy: DEMO_USERS.commercialA.id,
      performedByName: DEMO_USERS.commercialA.fullName,
      createdAt: daysAgoIso(0, 3),
    },
    {
      id: "mvt-1005",
      movementNumber: "MVT-2026-01005",
      productId: "33333333-3333-4333-8333-333333333303",
      productSku: "KAT-MAC-DE-300",
      productName: "Deep Hydration Treatment",
      movementType: "transfer_out",
      sourceWarehouseId: "11111111-1111-4111-8111-111111111101",
      sourceWarehouseName: "Dépôt principal",
      destinationWarehouseId: "11111111-1111-4111-8111-111111111103",
      destinationWarehouseName: "Commercial B",
      quantity: 10,
      stockBucket: "in_transit",
      reason: "Expédition transfert inter-entrepôts",
      referenceType: "transfer",
      referenceId: "trf-103",
      referenceCode: "TRF-2026-0103",
      reversedMovementId: null,
      isReversed: false,
      notes: "Réapprovisionnement urgence Marrakech [Fictif]",
      performedBy: DEMO_USERS.warehouse.id,
      performedByName: DEMO_USERS.warehouse.fullName,
      createdAt: daysAgoIso(0, 8),
    },
    {
      id: "mvt-1006",
      movementNumber: "MVT-2026-01006",
      productId: "33333333-3333-4333-8333-333333333306",
      productSku: "KAT-KER-SH-355",
      productName: "Shampooing Keratina",
      movementType: "sale_deduction",
      sourceWarehouseId: "11111111-1111-4111-8111-111111111102",
      sourceWarehouseName: "Commercial A",
      destinationWarehouseId: null,
      destinationWarehouseName: null,
      quantity: 8,
      stockBucket: "sellable",
      reason: "Livraison commande CMD-2026-1988",
      referenceType: "order",
      referenceId: "ord-1988",
      referenceCode: "CMD-2026-1988",
      reversedMovementId: null,
      isReversed: false,
      notes: "Déduction sur entrepôt Commercial A après livraison [Fictif]",
      performedBy: DEMO_USERS.commercialA.id,
      performedByName: DEMO_USERS.commercialA.fullName,
      createdAt: daysAgoIso(12, 0),
    },
    {
      id: "mvt-1007",
      movementNumber: "MVT-2026-01007",
      productId: "33333333-3333-4333-8333-333333333301",
      productSku: "KAT-MAC-SH-355",
      productName: "Shampooing Macadamia",
      movementType: "exit",
      sourceWarehouseId: "11111111-1111-4111-8111-111111111101",
      sourceWarehouseName: "Dépôt principal",
      destinationWarehouseId: null,
      destinationWarehouseName: null,
      quantity: 6,
      stockBucket: "sellable",
      reason: "Marchandise endommagée",
      referenceType: "manual_exit",
      referenceId: null,
      referenceCode: "PV-CAS-041",
      reversedMovementId: null,
      isReversed: false,
      notes: "Carton abîmé lors du stockage rayon B2 [Fictif]",
      performedBy: DEMO_USERS.warehouse.id,
      performedByName: DEMO_USERS.warehouse.fullName,
      createdAt: daysAgoIso(45, 0),
    },
  ];
}

export function createInitialDemoTransfers(): StockTransfer[] {
  return [
    {
      id: "trf-102",
      transferNumber: "TRF-2026-0102",
      sourceWarehouseId: "11111111-1111-4111-8111-111111111101",
      sourceWarehouseName: "Dépôt principal",
      destinationWarehouseId: "11111111-1111-4111-8111-111111111102",
      destinationWarehouseName: "Commercial A",
      status: "dispatched",
      requestedByName: DEMO_USERS.commercialA.fullName,
      approvedByName: DEMO_USERS.admin.fullName,
      dispatchedByName: DEMO_USERS.warehouse.fullName,
      receivedByName: null,
      requestedAt: daysAgoIso(1, 6),
      approvedAt: daysAgoIso(1, 2),
      preparingAt: daysAgoIso(0, 12),
      dispatchedAt: daysAgoIso(0, 6),
      receivedAt: null,
      notes: "Réassort hebdomadaire zone Nord (Rabat) [Fictif]",
      hasDiscrepancy: false,
      discrepancyNotes: null,
      items: [
        {
          id: "trfi-1",
          transferId: "trf-102",
          productId: "33333333-3333-4333-8333-333333333301",
          productSku: "KAT-MAC-SH-355",
          productName: "Shampooing Macadamia",
          requestedQty: 15,
          approvedQty: 15,
          dispatchedQty: 15,
          receivedQty: 0,
          discrepancyQty: 0,
          discrepancyReason: null,
        },
        {
          id: "trfi-2",
          transferId: "trf-102",
          productId: "33333333-3333-4333-8333-333333333304",
          productSku: "KAT-ARG-OI-60",
          productName: "Huile Argan Oil",
          requestedQty: 12,
          approvedQty: 12,
          dispatchedQty: 12,
          receivedQty: 0,
          discrepancyQty: 0,
          discrepancyReason: null,
        },
        {
          id: "trfi-3",
          transferId: "trf-102",
          productId: "33333333-3333-4333-8333-333333333305",
          productSku: "KAT-HYA-PK",
          productName: "Pack Hyaluronic Complet",
          requestedQty: 5,
          approvedQty: 5,
          dispatchedQty: 5,
          receivedQty: 0,
          discrepancyQty: 0,
          discrepancyReason: null,
        },
      ],
    },
    {
      id: "trf-103",
      transferNumber: "TRF-2026-0103",
      sourceWarehouseId: "11111111-1111-4111-8111-111111111101",
      sourceWarehouseName: "Dépôt principal",
      destinationWarehouseId: "11111111-1111-4111-8111-111111111103",
      destinationWarehouseName: "Commercial B",
      status: "dispatched",
      requestedByName: DEMO_USERS.commercialB.fullName,
      approvedByName: DEMO_USERS.admin.fullName,
      dispatchedByName: DEMO_USERS.warehouse.fullName,
      receivedByName: null,
      requestedAt: daysAgoIso(1, 0),
      approvedAt: daysAgoIso(0, 18),
      preparingAt: daysAgoIso(0, 12),
      dispatchedAt: daysAgoIso(0, 8),
      receivedAt: null,
      notes: "Urgence rupture Deep Hydration Marrakech [Fictif]",
      hasDiscrepancy: false,
      discrepancyNotes: null,
      items: [
        {
          id: "trfi-4",
          transferId: "trf-103",
          productId: "33333333-3333-4333-8333-333333333303",
          productSku: "KAT-MAC-DE-300",
          productName: "Deep Hydration Treatment",
          requestedQty: 10,
          approvedQty: 10,
          dispatchedQty: 10,
          receivedQty: 0,
          discrepancyQty: 0,
          discrepancyReason: null,
        },
      ],
    },
    {
      id: "trf-104",
      transferNumber: "TRF-2026-0104",
      sourceWarehouseId: "11111111-1111-4111-8111-111111111101",
      sourceWarehouseName: "Dépôt principal",
      destinationWarehouseId: "11111111-1111-4111-8111-111111111102",
      destinationWarehouseName: "Commercial A",
      status: "requested",
      requestedByName: DEMO_USERS.commercialA.fullName,
      approvedByName: null,
      dispatchedByName: null,
      receivedByName: null,
      requestedAt: daysAgoIso(0, 2),
      approvedAt: null,
      preparingAt: null,
      dispatchedAt: null,
      receivedAt: null,
      notes: "Demande suite à alerte seuil bas Après-shampooing [Fictif]",
      hasDiscrepancy: false,
      discrepancyNotes: null,
      items: [
        {
          id: "trfi-5",
          transferId: "trf-104",
          productId: "33333333-3333-4333-8333-333333333302",
          productSku: "KAT-MAC-CO-355",
          productName: "Après-shampooing Macadamia",
          requestedQty: 20,
          approvedQty: 20,
          dispatchedQty: 0,
          receivedQty: 0,
          discrepancyQty: 0,
          discrepancyReason: null,
        },
      ],
    },
  ];
}

export function createInitialDemoOrders(): Order[] {
  return [
    {
      id: "ord-2001",
      orderNumber: "CMD-2026-2001",
      warehouseId: "11111111-1111-4111-8111-111111111102",
      warehouseName: "Commercial A",
      commercialUserId: DEMO_USERS.commercialA.id,
      commercialUserName: DEMO_USERS.commercialA.fullName,
      customerName: "Salon Émeraude Rabat [Fictif]",
      customerPhone: "+212 6 00 11 22 33",
      status: "confirmed",
      totalAmountMad: 1858,
      confirmedAt: daysAgoIso(0, 5),
      deliveredAt: null,
      cancelledAt: null,
      notes: "Stock réservé sur l'entrepôt Commercial A uniquement [Fictif]",
      createdAt: daysAgoIso(0, 6),
      items: [
        {
          id: "oi-1",
          orderId: "ord-2001",
          productId: "33333333-3333-4333-8333-333333333301",
          productSku: "KAT-MAC-SH-355",
          productName: "Shampooing Macadamia",
          quantity: 6,
          unitPriceMad: 80,
          lineTotalMad: 480,
        },
        {
          id: "oi-2",
          orderId: "ord-2001",
          productId: "33333333-3333-4333-8333-333333333302",
          productSku: "KAT-MAC-CO-355",
          productName: "Après-shampooing Macadamia",
          quantity: 4,
          unitPriceMad: 80,
          lineTotalMad: 320,
        },
        {
          id: "oi-3",
          orderId: "ord-2001",
          productId: "33333333-3333-4333-8333-333333333304",
          productSku: "KAT-ARG-OI-60",
          productName: "Huile Argan Oil",
          quantity: 3,
          unitPriceMad: 120,
          lineTotalMad: 360,
        },
        {
          id: "oi-4",
          orderId: "ord-2001",
          productId: "33333333-3333-4333-8333-333333333305",
          productSku: "KAT-HYA-PK",
          productName: "Pack Hyaluronic Complet",
          quantity: 2,
          unitPriceMad: 349,
          lineTotalMad: 698,
        },
      ],
    },
    {
      id: "ord-2002",
      orderNumber: "CMD-2026-2002",
      warehouseId: "11111111-1111-4111-8111-111111111103",
      warehouseName: "Commercial B",
      commercialUserId: DEMO_USERS.commercialB.id,
      commercialUserName: DEMO_USERS.commercialB.fullName,
      customerName: "Parapharmacie Atlas Marrakech [Fictif]",
      customerPhone: "+212 6 00 44 55 66",
      status: "confirmed",
      totalAmountMad: 840,
      confirmedAt: daysAgoIso(0, 7),
      deliveredAt: null,
      cancelledAt: null,
      notes: "Commande confirmée en attente de livraison [Fictif]",
      createdAt: daysAgoIso(0, 8),
      items: [
        {
          id: "oi-5",
          orderId: "ord-2002",
          productId: "33333333-3333-4333-8333-333333333301",
          productSku: "KAT-MAC-SH-355",
          productName: "Shampooing Macadamia",
          quantity: 5,
          unitPriceMad: 80,
          lineTotalMad: 400,
        },
        {
          id: "oi-6",
          orderId: "ord-2002",
          productId: "33333333-3333-4333-8333-333333333303",
          productSku: "KAT-MAC-DE-300",
          productName: "Deep Hydration Treatment",
          quantity: 4,
          unitPriceMad: 110,
          lineTotalMad: 440,
        },
      ],
    },
    {
      id: "ord-1988",
      orderNumber: "CMD-2026-1988",
      warehouseId: "11111111-1111-4111-8111-111111111102",
      warehouseName: "Commercial A",
      commercialUserId: DEMO_USERS.commercialA.id,
      commercialUserName: DEMO_USERS.commercialA.fullName,
      customerName: "Institut Noor Kénitra [Fictif]",
      customerPhone: "+212 6 00 77 88 99",
      status: "delivered",
      totalAmountMad: 640,
      confirmedAt: daysAgoIso(13),
      deliveredAt: daysAgoIso(12),
      cancelledAt: null,
      notes: "Prix unitaires figés à la commande (80 DH) [Fictif]",
      createdAt: daysAgoIso(14),
      items: [
        {
          id: "oi-7",
          orderId: "ord-1988",
          productId: "33333333-3333-4333-8333-333333333306",
          productSku: "KAT-KER-SH-355",
          productName: "Shampooing Keratina",
          quantity: 8,
          unitPriceMad: 80,
          lineTotalMad: 640,
        },
      ],
    },
  ];
}
