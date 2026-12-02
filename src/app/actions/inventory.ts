"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import {
  assembleBundleSchema,
  createOrderSchema,
  createProductSchema,
  createTransferSchema,
  processReturnSchema,
  reverseMovementSchema,
  stockEntrySchema,
  stockExitSchema,
  transitionTransferSchema,
  updateProductSchema,
  updateThresholdSchema,
  type MutationResult,
} from "@/types/inventory";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { InventoryDomainError } from "@/lib/inventory/rules";
import { slugify } from "@/lib/utils";
import { DEMO_USERS } from "@/lib/data/demo-data";
import {
  DEMO_ROLE_COOKIE,
  demoAcknowledgeAlert,
  demoArchiveProduct,
  demoAssembleBundle,
  demoCreateAndConfirmOrder,
  demoCreateProduct,
  demoCreateTransfer,
  demoOrderLifecycle,
  demoPerformStockEntry,
  demoPerformStockExit,
  demoProcessOrderReturn,
  demoReverseMovement,
  demoTransitionTransfer,
  demoUpdateProduct,
  demoUpdateThreshold,
  getDemoSessionUser,
  resetDemoStore,
} from "@/lib/data/demo-store";

function revalidateInventoryPaths(productId?: string) {
  revalidatePath("/");
  revalidatePath("/produits");
  if (productId) revalidatePath(`/produits/${productId}`);
  revalidatePath("/entrepots");
  revalidatePath("/entrees");
  revalidatePath("/sorties");
  revalidatePath("/mouvements");
  revalidatePath("/alertes");
  revalidatePath("/transferts");
}

function errorResult(error: unknown): MutationResult<never> {
  if (error instanceof InventoryDomainError) {
    return { ok: false, message: error.message };
  }
  if (error instanceof Error) {
    return { ok: false, message: error.message };
  }
  return { ok: false, message: "Une erreur serveur inattendue est survenue." };
}

export async function switchDemoPersonaAction(personaKey: string): Promise<MutationResult> {
  if (isSupabaseConfigured()) {
    return { ok: false, message: "Indisponible lorsque Supabase Auth est actif." };
  }
  if (!(personaKey in DEMO_USERS)) {
    return { ok: false, message: "Profil de démonstration invalide." };
  }
  const cookieStore = await cookies();
  cookieStore.set(DEMO_ROLE_COOKIE, personaKey, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
  });
  revalidateInventoryPaths();
  return { ok: true, message: `Profil actif : ${DEMO_USERS[personaKey].fullName}` };
}

export async function resetDemoDataAction(): Promise<MutationResult> {
  if (isSupabaseConfigured()) {
    return { ok: false, message: "Réinitialisation uniquement disponible en mode démo." };
  }
  resetDemoStore();
  revalidateInventoryPaths();
  return { ok: true, message: "Données fictives de démonstration réinitialisées." };
}

export async function createProductAction(rawInput: unknown): Promise<MutationResult<{ id: string }>> {
  const parsed = createProductSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Données produit invalides." };
  }

  try {
    if (isSupabaseConfigured()) {
      const supabase = await createSupabaseServerClient();
      if (!supabase) throw new Error("Client Supabase indisponible.");
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Authentification requise.");

      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();
      if (profile?.role !== "admin") {
        throw new InventoryDomainError("Seul un administrateur peut créer un produit.");
      }

      const { data: created, error } = await supabase
        .from("products")
        .insert({
          sku: parsed.data.sku.toUpperCase(),
          name: parsed.data.name,
          slug: `${slugify(parsed.data.name)}-${Date.now().toString().slice(-4)}`,
          category_id: parsed.data.categoryId,
          format_volume: parsed.data.formatVolume,
          product_type: parsed.data.productType,
          description: parsed.data.description,
          selling_price_mad: parsed.data.sellingPriceMad,
          status: parsed.data.status,
          image_url: parsed.data.imageUrl || "/products/default-product.svg",
        })
        .select("id")
        .single();

      if (error) throw new Error(error.message);

      if (parsed.data.costPriceMad !== null && parsed.data.costPriceMad !== undefined) {
        await supabase.from("product_costs").upsert({
          product_id: created.id,
          cost_price_mad: parsed.data.costPriceMad,
          updated_by: user.id,
        });
      }

      if (parsed.data.productType === "bundle" && parsed.data.bundleComponents?.length) {
        await supabase.from("bundle_components").insert(
          parsed.data.bundleComponents.map((c) => ({
            bundle_product_id: created.id,
            component_product_id: c.componentProductId,
            quantity: c.quantity,
          }))
        );
      }

      revalidateInventoryPaths(created.id);
      return { ok: true, message: "Produit créé avec succès.", data: { id: created.id } };
    }

    const user = await getDemoSessionUser();
    const created = await demoCreateProduct(user, parsed.data);
    revalidateInventoryPaths(created.id);
    return { ok: true, message: `Produit ${created.sku} créé avec succès.`, data: { id: created.id } };
  } catch (err) {
    return errorResult(err);
  }
}

export async function updateProductAction(rawInput: unknown): Promise<MutationResult> {
  const parsed = updateProductSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Données invalides." };
  }

  try {
    if (isSupabaseConfigured()) {
      const supabase = await createSupabaseServerClient();
      if (!supabase) throw new Error("Client Supabase indisponible.");
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Authentification requise.");

      const updates: Record<string, unknown> = {};
      if (parsed.data.name !== undefined) updates.name = parsed.data.name;
      if (parsed.data.categoryId !== undefined) updates.category_id = parsed.data.categoryId;
      if (parsed.data.formatVolume !== undefined) updates.format_volume = parsed.data.formatVolume;
      if (parsed.data.description !== undefined) updates.description = parsed.data.description;
      if (parsed.data.sellingPriceMad !== undefined) {
        updates.selling_price_mad = parsed.data.sellingPriceMad;
      }
      if (parsed.data.status !== undefined) updates.status = parsed.data.status;
      if (parsed.data.imageUrl !== undefined) updates.image_url = parsed.data.imageUrl;

      const { error } = await supabase.from("products").update(updates).eq("id", parsed.data.id);
      if (error) throw new Error(error.message);

      if (parsed.data.costPriceMad !== undefined && parsed.data.costPriceMad !== null) {
        await supabase.from("product_costs").upsert({
          product_id: parsed.data.id,
          cost_price_mad: parsed.data.costPriceMad,
          updated_by: user.id,
        });
      }

      revalidateInventoryPaths(parsed.data.id);
      return { ok: true, message: "Fiche produit mise à jour." };
    }

    const user = await getDemoSessionUser();
    await demoUpdateProduct(user, parsed.data);
    revalidateInventoryPaths(parsed.data.id);
    return { ok: true, message: "Fiche produit mise à jour." };
  } catch (err) {
    return errorResult(err);
  }
}

export async function archiveProductAction(productId: string): Promise<MutationResult> {
  try {
    if (isSupabaseConfigured()) {
      const supabase = await createSupabaseServerClient();
      if (!supabase) throw new Error("Client Supabase indisponible.");
      const { error } = await supabase
        .from("products")
        .update({ status: "archived" })
        .eq("id", productId);
      if (error) throw new Error(error.message);
      revalidateInventoryPaths(productId);
      return {
        ok: true,
        message: "Produit archivé (l'historique et les commandes liées sont conservés).",
      };
    }

    const user = await getDemoSessionUser();
    const archived = await demoArchiveProduct(user, productId);
    revalidateInventoryPaths(productId);
    return {
      ok: true,
      message: `${archived.name} archivé. Aucune donnée historique n'a été supprimée.`,
    };
  } catch (err) {
    return errorResult(err);
  }
}

export async function stockEntryAction(
  rawInput: unknown
): Promise<MutationResult<{ movementNumber?: string }>> {
  const parsed = stockEntrySchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Formulaire invalide." };
  }

  try {
    if (isSupabaseConfigured()) {
      const supabase = await createSupabaseServerClient();
      if (!supabase) throw new Error("Client Supabase indisponible.");
      const { error } = await supabase.rpc("rpc_stock_entry", {
        p_product_id: parsed.data.productId,
        p_warehouse_id: parsed.data.warehouseId,
        p_quantity: parsed.data.quantity,
        p_reason: parsed.data.reason,
        p_reference_code: parsed.data.referenceCode ?? null,
        p_notes: parsed.data.notes ?? null,
        p_is_damaged_quarantine: parsed.data.isDamagedQuarantine,
      });
      if (error) throw new Error(error.message);
      revalidateInventoryPaths(parsed.data.productId);
      return {
        ok: true,
        message: parsed.data.isDamagedQuarantine
          ? "Entrée enregistrée en quarantaine (stock non vendable)."
          : "Entrée de stock validée et journalisée.",
      };
    }

    const user = await getDemoSessionUser();
    const mvt = await demoPerformStockEntry(user, parsed.data);
    revalidateInventoryPaths(parsed.data.productId);
    return {
      ok: true,
      message: parsed.data.isDamagedQuarantine
        ? `Mouvement ${mvt.movementNumber} enregistré en quarantaine (hors stock vendable).`
        : `Entrée ${mvt.movementNumber} confirmée (+${mvt.quantity} unités).`,
      data: { movementNumber: mvt.movementNumber },
    };
  } catch (err) {
    return errorResult(err);
  }
}

export async function stockExitAction(
  rawInput: unknown
): Promise<MutationResult<{ movementNumber?: string }>> {
  const parsed = stockExitSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Formulaire invalide." };
  }

  try {
    if (isSupabaseConfigured()) {
      const supabase = await createSupabaseServerClient();
      if (!supabase) throw new Error("Client Supabase indisponible.");
      const { error } = await supabase.rpc("rpc_stock_exit", {
        p_product_id: parsed.data.productId,
        p_warehouse_id: parsed.data.warehouseId,
        p_quantity: parsed.data.quantity,
        p_reason: parsed.data.reason,
        p_reference_code: parsed.data.referenceCode ?? null,
        p_notes: parsed.data.notes ?? null,
      });
      if (error) throw new Error(error.message);
      revalidateInventoryPaths(parsed.data.productId);
      return { ok: true, message: "Sortie de stock confirmée et journalisée." };
    }

    const user = await getDemoSessionUser();
    const mvt = await demoPerformStockExit(user, parsed.data);
    revalidateInventoryPaths(parsed.data.productId);
    return {
      ok: true,
      message: `Sortie ${mvt.movementNumber} confirmée (-${mvt.quantity} unités).`,
      data: { movementNumber: mvt.movementNumber },
    };
  } catch (err) {
    return errorResult(err);
  }
}

export async function reverseMovementAction(rawInput: unknown): Promise<MutationResult> {
  const parsed = reverseMovementSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Motif requis." };
  }

  try {
    if (isSupabaseConfigured()) {
      const supabase = await createSupabaseServerClient();
      if (!supabase) throw new Error("Client Supabase indisponible.");
      const { error } = await supabase.rpc("rpc_reverse_movement", {
        p_movement_id: parsed.data.movementId,
        p_reason: parsed.data.reason,
        p_notes: parsed.data.notes ?? null,
      });
      if (error) throw new Error(error.message);
      revalidateInventoryPaths();
      return { ok: true, message: "Contre-passation enregistrée dans le journal immuable." };
    }

    const user = await getDemoSessionUser();
    const mvt = await demoReverseMovement(user, parsed.data);
    revalidateInventoryPaths(mvt.productId);
    return {
      ok: true,
      message: `Contre-passation ${mvt.movementNumber} enregistrée.`,
    };
  } catch (err) {
    return errorResult(err);
  }
}

export async function assembleBundleAction(rawInput: unknown): Promise<MutationResult> {
  const parsed = assembleBundleSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Paramètres d'assemblage invalides." };
  }

  try {
    if (isSupabaseConfigured()) {
      const supabase = await createSupabaseServerClient();
      if (!supabase) throw new Error("Client Supabase indisponible.");
      const { error } = await supabase.rpc("rpc_assemble_bundle", {
        p_bundle_product_id: parsed.data.bundleProductId,
        p_warehouse_id: parsed.data.warehouseId,
        p_quantity: parsed.data.quantity,
        p_reference_code: parsed.data.referenceCode ?? null,
        p_notes: parsed.data.notes ?? null,
      });
      if (error) throw new Error(error.message);
      revalidateInventoryPaths(parsed.data.bundleProductId);
      return { ok: true, message: "Assemblage du pack effectué et composants déduits." };
    }

    const user = await getDemoSessionUser();
    const mvt = await demoAssembleBundle(user, parsed.data);
    revalidateInventoryPaths(parsed.data.bundleProductId);
    return {
      ok: true,
      message: `${parsed.data.quantity} pack(s) assemblé(s) (${mvt.movementNumber}). Les composants ont été consommés.`,
    };
  } catch (err) {
    return errorResult(err);
  }
}

export async function updateThresholdAction(rawInput: unknown): Promise<MutationResult> {
  const parsed = updateThresholdSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Seuil invalide." };
  }

  try {
    if (isSupabaseConfigured()) {
      const supabase = await createSupabaseServerClient();
      if (!supabase) throw new Error("Client Supabase indisponible.");
      const { error } = await supabase.rpc("rpc_update_stock_threshold", {
        p_product_id: parsed.data.productId,
        p_warehouse_id: parsed.data.warehouseId,
        p_threshold: parsed.data.threshold,
      });
      if (error) throw new Error(error.message);
      revalidateInventoryPaths(parsed.data.productId);
      return { ok: true, message: "Seuil d'alerte mis à jour." };
    }

    const user = await getDemoSessionUser();
    await demoUpdateThreshold(user, parsed.data);
    revalidateInventoryPaths(parsed.data.productId);
    return { ok: true, message: `Seuil d'alerte mis à jour (${parsed.data.threshold} unités).` };
  } catch (err) {
    return errorResult(err);
  }
}

export async function acknowledgeAlertAction(alertId: string): Promise<MutationResult> {
  try {
    if (isSupabaseConfigured()) {
      const supabase = await createSupabaseServerClient();
      if (!supabase) throw new Error("Client Supabase indisponible.");
      const { error } = await supabase.rpc("rpc_acknowledge_alert", {
        p_alert_id: alertId,
      });
      if (error) throw new Error(error.message);
      revalidateInventoryPaths();
      return { ok: true, message: "Alerte acquittée." };
    }

    const user = await getDemoSessionUser();
    await demoAcknowledgeAlert(user, alertId);
    revalidateInventoryPaths();
    return { ok: true, message: "Alerte acquittée par l'équipe." };
  } catch (err) {
    return errorResult(err);
  }
}

export async function createTransferAction(rawInput: unknown): Promise<MutationResult> {
  const parsed = createTransferSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Demande de transfert invalide." };
  }

  try {
    if (isSupabaseConfigured()) {
      const supabase = await createSupabaseServerClient();
      if (!supabase) throw new Error("Client Supabase indisponible.");
      const { error } = await supabase.rpc("rpc_create_transfer_request", {
        p_source_warehouse_id: parsed.data.sourceWarehouseId,
        p_destination_warehouse_id: parsed.data.destinationWarehouseId,
        p_items: parsed.data.items.map((it) => ({
          product_id: it.productId,
          quantity: it.quantity,
        })),
        p_notes: parsed.data.notes ?? null,
      });
      if (error) throw new Error(error.message);
      revalidateInventoryPaths();
      return { ok: true, message: "Demande de transfert créée." };
    }

    const user = await getDemoSessionUser();
    const trf = await demoCreateTransfer(user, parsed.data);
    revalidateInventoryPaths();
    return {
      ok: true,
      message: `Demande de transfert ${trf.transferNumber} enregistrée (statut : Demandé).`,
    };
  } catch (err) {
    return errorResult(err);
  }
}

export async function transitionTransferAction(rawInput: unknown): Promise<MutationResult> {
  const parsed = transitionTransferSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Transition invalide." };
  }

  try {
    if (isSupabaseConfigured()) {
      const supabase = await createSupabaseServerClient();
      if (!supabase) throw new Error("Client Supabase indisponible.");
      const { error } = await supabase.rpc("rpc_transition_transfer", {
        p_transfer_id: parsed.data.transferId,
        p_next_status: parsed.data.nextStatus,
        p_items: parsed.data.items
          ? parsed.data.items.map((i) => ({
              product_id: i.productId,
              quantity: i.quantity,
              discrepancy_reason: i.discrepancyReason ?? null,
            }))
          : null,
        p_discrepancy_notes: parsed.data.discrepancyNotes ?? null,
      });
      if (error) throw new Error(error.message);
      revalidateInventoryPaths();
      return { ok: true, message: "Statut du transfert mis à jour." };
    }

    const user = await getDemoSessionUser();
    const trf = await demoTransitionTransfer(user, parsed.data);
    revalidateInventoryPaths();
    return {
      ok: true,
      message: `Transfert ${trf.transferNumber} mis à jour (${trf.status}).`,
    };
  } catch (err) {
    return errorResult(err);
  }
}

export async function createAndConfirmOrderAction(rawInput: unknown): Promise<MutationResult> {
  const parsed = createOrderSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Commande invalide." };
  }

  try {
    if (isSupabaseConfigured()) {
      const supabase = await createSupabaseServerClient();
      if (!supabase) throw new Error("Client Supabase indisponible.");
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Authentification requise.");

      const { data: prods } = await supabase
        .from("products")
        .select("id, selling_price_mad")
        .in(
          "id",
          parsed.data.items.map((i) => i.productId)
        );
      const priceMap = new Map((prods ?? []).map((p) => [p.id as string, Number(p.selling_price_mad)]));
      const total = parsed.data.items.reduce(
        (s, it) => s + (priceMap.get(it.productId) ?? 0) * it.quantity,
        0
      );

      const { data: order, error } = await supabase
        .from("orders")
        .insert({
          warehouse_id: parsed.data.warehouseId,
          commercial_user_id: user.id,
          customer_name: parsed.data.customerName,
          customer_phone: parsed.data.customerPhone ?? null,
          status: "draft",
          total_amount_mad: total,
          notes: parsed.data.notes ?? null,
        })
        .select("id")
        .single();
      if (error) throw new Error(error.message);

      await supabase.from("order_items").insert(
        parsed.data.items.map((it) => ({
          order_id: order.id,
          product_id: it.productId,
          quantity: it.quantity,
          unit_price_mad: priceMap.get(it.productId) ?? 0,
        }))
      );

      const { error: confirmError } = await supabase.rpc("rpc_confirm_order", {
        p_order_id: order.id,
      });
      if (confirmError) throw new Error(confirmError.message);
      revalidateInventoryPaths();
      return { ok: true, message: "Commande confirmée et stock réservé." };
    }

    const user = await getDemoSessionUser();
    const order = await demoCreateAndConfirmOrder(user, parsed.data);
    revalidateInventoryPaths();
    return {
      ok: true,
      message: `Commande ${order.orderNumber} confirmée : stock réservé sur ${order.warehouseName}.`,
    };
  } catch (err) {
    return errorResult(err);
  }
}

export async function orderLifecycleAction(
  orderId: string,
  action: "deliver" | "cancel"
): Promise<MutationResult> {
  try {
    if (isSupabaseConfigured()) {
      const supabase = await createSupabaseServerClient();
      if (!supabase) throw new Error("Client Supabase indisponible.");
      const rpcName = action === "deliver" ? "rpc_deliver_order" : "rpc_cancel_order";
      const { error } = await supabase.rpc(rpcName, { p_order_id: orderId });
      if (error) throw new Error(error.message);
      revalidateInventoryPaths();
      return {
        ok: true,
        message:
          action === "deliver"
            ? "Commande livrée : stock physique déduit et réservation libérée."
            : "Commande annulée : réservation libérée.",
      };
    }

    const user = await getDemoSessionUser();
    const order = await demoOrderLifecycle(user, orderId, action);
    revalidateInventoryPaths();
    return {
      ok: true,
      message:
        action === "deliver"
          ? `Commande ${order.orderNumber} livrée (stock physique déduit).`
          : `Commande ${order.orderNumber} annulée (réservation libérée).`,
    };
  } catch (err) {
    return errorResult(err);
  }
}

export async function processOrderReturnAction(rawInput: unknown): Promise<MutationResult> {
  const parsed = processReturnSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Retour invalide." };
  }

  try {
    if (isSupabaseConfigured()) {
      const supabase = await createSupabaseServerClient();
      if (!supabase) throw new Error("Client Supabase indisponible.");
      const { error } = await supabase.rpc("rpc_process_order_return", {
        p_order_id: parsed.data.orderId,
        p_product_id: parsed.data.productId,
        p_quantity: parsed.data.quantity,
        p_condition: parsed.data.condition,
        p_notes: parsed.data.notes ?? null,
      });
      if (error) throw new Error(error.message);
      revalidateInventoryPaths(parsed.data.productId);
      return {
        ok: true,
        message:
          parsed.data.condition === "intact"
            ? "Retour client contrôlé intact réintégré au stock vendable."
            : "Produit endommagé / ouvert isolé en quarantaine (non vendable).",
      };
    }

    const user = await getDemoSessionUser();
    const mvt = await demoProcessOrderReturn(user, parsed.data);
    revalidateInventoryPaths(parsed.data.productId);
    return {
      ok: true,
      message:
        parsed.data.condition === "intact"
          ? `Retour ${mvt.movementNumber} réintégré en stock vendable.`
          : `Retour ${mvt.movementNumber} isolé en quarantaine (non vendable).`,
    };
  } catch (err) {
    return errorResult(err);
  }
}
