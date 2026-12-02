import { Suspense } from "react";
import { connection } from "next/server";
import {
  getAllProductsRaw,
  getCategories,
  getProductsCatalogue,
  getSessionUser,
  getWarehouses,
} from "@/lib/data/repository";
import type { ProductStatus, ProductType } from "@/types/inventory";
import { CatalogueClient } from "@/components/products/catalogue-client";
import { PageSkeleton } from "@/components/ui/page-skeleton";

async function CatalogueContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{
    q?: string;
    category?: string;
    type?: string;
    status?: string;
    warehouse?: string;
    page?: string;
    new?: string;
  }>;
}) {
  await connection();
  const sp = await searchParamsPromise;
  const search = sp.q ?? "";
  const categoryId = sp.category ?? "all";
  const productType = (sp.type as ProductType | "all") ?? "all";
  const status = (sp.status as ProductStatus | "all") ?? "all";
  const warehouseId = sp.warehouse ?? "all";
  const page = Math.max(1, Number(sp.page) || 1);

  const [catalogue, allProducts, categories, warehouses, user] = await Promise.all([
    getProductsCatalogue({
      search,
      categoryId,
      productType,
      status,
      warehouseId,
      page,
      pageSize: 12,
    }),
    getAllProductsRaw(),
    getCategories(),
    getWarehouses(),
    getSessionUser(),
  ]);

  return (
    <CatalogueClient
      items={catalogue.items}
      allProductsForBundle={allProducts.map((p) => ({
        id: p.id,
        sku: p.sku,
        name: p.name,
        productType: p.productType,
      }))}
      totalCount={catalogue.totalCount}
      page={catalogue.page}
      pageSize={catalogue.pageSize}
      categories={categories}
      warehouses={warehouses}
      isAdmin={user.role === "admin"}
      initialFilters={{
        search,
        categoryId,
        productType,
        status,
        warehouseId,
      }}
      openNewOnMount={sp.new === "1"}
    />
  );
}

export default function CataloguePage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    category?: string;
    type?: string;
    status?: string;
    warehouse?: string;
    page?: string;
    new?: string;
  }>;
}) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <CatalogueContent searchParamsPromise={searchParams} />
    </Suspense>
  );
}
