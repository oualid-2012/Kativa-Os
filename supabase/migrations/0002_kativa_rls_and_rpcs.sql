-- =============================================================================
-- KATIVA OS — Sécurité RLS & Fonctions RPC transactionnelles atomiques
-- Migration 0002 : Contrôle d'accès par rôle et mutations sécurisées
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Fonctions utilitaires de sécurité (RLS)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS user_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid() AND is_active = true;
$$;

CREATE OR REPLACE FUNCTION public.has_warehouse_access(p_warehouse_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN public.current_user_role() = 'admin' THEN true
    WHEN p_warehouse_id IS NULL THEN false
    ELSE EXISTS (
      SELECT 1
      FROM public.warehouse_members wm
      JOIN public.profiles p ON p.id = wm.user_id
      WHERE wm.warehouse_id = p_warehouse_id
        AND wm.user_id = auth.uid()
        AND p.is_active = true
    )
  END;
$$;

-- -----------------------------------------------------------------------------
-- 2. Activation RLS et politiques par table
-- -----------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_costs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bundle_components ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.warehouses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.warehouse_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_levels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_transfers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_transfer_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_adjustments ENABLE ROW LEVEL SECURITY;

-- Profiles
DROP POLICY IF EXISTS profiles_select ON public.profiles;
CREATE POLICY profiles_select ON public.profiles
FOR SELECT TO authenticated
USING (id = auth.uid() OR public.current_user_role() = 'admin');

DROP POLICY IF EXISTS profiles_admin_write ON public.profiles;
CREATE POLICY profiles_admin_write ON public.profiles
FOR ALL TO authenticated
USING (public.current_user_role() = 'admin')
WITH CHECK (public.current_user_role() = 'admin');

-- Catégories, Produits & Bundles (lecture authentifiée, gestion admin uniquement)
DROP POLICY IF EXISTS categories_select ON public.product_categories;
CREATE POLICY categories_select ON public.product_categories
FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS categories_admin_write ON public.product_categories;
CREATE POLICY categories_admin_write ON public.product_categories
FOR ALL TO authenticated
USING (public.current_user_role() = 'admin')
WITH CHECK (public.current_user_role() = 'admin');

DROP POLICY IF EXISTS products_select ON public.products;
CREATE POLICY products_select ON public.products
FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS products_admin_insert ON public.products;
CREATE POLICY products_admin_insert ON public.products
FOR INSERT TO authenticated
WITH CHECK (public.current_user_role() = 'admin');

DROP POLICY IF EXISTS products_admin_update ON public.products;
CREATE POLICY products_admin_update ON public.products
FOR UPDATE TO authenticated
USING (public.current_user_role() = 'admin')
WITH CHECK (public.current_user_role() = 'admin');

-- Suppression physique réservée aux administrateurs et uniquement si non référencé (trigger bloque sinon)
DROP POLICY IF EXISTS products_admin_delete ON public.products;
CREATE POLICY products_admin_delete ON public.products
FOR DELETE TO authenticated
USING (public.current_user_role() = 'admin');

-- Prix d'achat strictement réservé à l'administrateur
DROP POLICY IF EXISTS product_costs_admin_only ON public.product_costs;
CREATE POLICY product_costs_admin_only ON public.product_costs
FOR ALL TO authenticated
USING (public.current_user_role() = 'admin')
WITH CHECK (public.current_user_role() = 'admin');

DROP POLICY IF EXISTS bundle_components_select ON public.bundle_components;
CREATE POLICY bundle_components_select ON public.bundle_components
FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS bundle_components_admin_write ON public.bundle_components;
CREATE POLICY bundle_components_admin_write ON public.bundle_components
FOR ALL TO authenticated
USING (public.current_user_role() = 'admin')
WITH CHECK (public.current_user_role() = 'admin');

-- Entrepôts & Membres
DROP POLICY IF EXISTS warehouses_select ON public.warehouses;
CREATE POLICY warehouses_select ON public.warehouses
FOR SELECT TO authenticated
USING (
  public.current_user_role() = 'admin'
  OR public.has_warehouse_access(id)
);

DROP POLICY IF EXISTS warehouses_admin_write ON public.warehouses;
CREATE POLICY warehouses_admin_write ON public.warehouses
FOR ALL TO authenticated
USING (public.current_user_role() = 'admin')
WITH CHECK (public.current_user_role() = 'admin');

DROP POLICY IF EXISTS warehouse_members_select ON public.warehouse_members;
CREATE POLICY warehouse_members_select ON public.warehouse_members
FOR SELECT TO authenticated
USING (public.current_user_role() = 'admin' OR user_id = auth.uid());

DROP POLICY IF EXISTS warehouse_members_admin_write ON public.warehouse_members;
CREATE POLICY warehouse_members_admin_write ON public.warehouse_members
FOR ALL TO authenticated
USING (public.current_user_role() = 'admin')
WITH CHECK (public.current_user_role() = 'admin');

-- Stock levels (lecture filtrée par entrepôt ; écriture via RPC SECURITY DEFINER uniquement)
DROP POLICY IF EXISTS stock_levels_select ON public.stock_levels;
CREATE POLICY stock_levels_select ON public.stock_levels
FOR SELECT TO authenticated
USING (public.has_warehouse_access(warehouse_id));

-- Journal des mouvements (lecture filtrée par entrepôt ; écriture via RPC SECURITY DEFINER uniquement)
DROP POLICY IF EXISTS stock_movements_select ON public.stock_movements;
CREATE POLICY stock_movements_select ON public.stock_movements
FOR SELECT TO authenticated
USING (
  public.current_user_role() = 'admin'
  OR public.has_warehouse_access(source_warehouse_id)
  OR public.has_warehouse_access(destination_warehouse_id)
);

-- Transferts (visibles par l'admin et les entrepôts source/destination)
DROP POLICY IF EXISTS stock_transfers_select ON public.stock_transfers;
CREATE POLICY stock_transfers_select ON public.stock_transfers
FOR SELECT TO authenticated
USING (
  public.current_user_role() = 'admin'
  OR public.has_warehouse_access(source_warehouse_id)
  OR public.has_warehouse_access(destination_warehouse_id)
);

DROP POLICY IF EXISTS stock_transfer_items_select ON public.stock_transfer_items;
CREATE POLICY stock_transfer_items_select ON public.stock_transfer_items
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.stock_transfers t
    WHERE t.id = transfer_id
      AND (
        public.current_user_role() = 'admin'
        OR public.has_warehouse_access(t.source_warehouse_id)
        OR public.has_warehouse_access(t.destination_warehouse_id)
      )
  )
);

-- Commandes (commercial voit uniquement ses commandes et son entrepôt)
DROP POLICY IF EXISTS orders_select ON public.orders;
CREATE POLICY orders_select ON public.orders
FOR SELECT TO authenticated
USING (
  public.current_user_role() = 'admin'
  OR (commercial_user_id = auth.uid() AND public.has_warehouse_access(warehouse_id))
);

DROP POLICY IF EXISTS order_items_select ON public.order_items;
CREATE POLICY order_items_select ON public.order_items
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.orders o
    WHERE o.id = order_id
      AND (
        public.current_user_role() = 'admin'
        OR (o.commercial_user_id = auth.uid() AND public.has_warehouse_access(o.warehouse_id))
      )
  )
);

-- Alertes & Ajustements
DROP POLICY IF EXISTS stock_alerts_select ON public.stock_alerts;
CREATE POLICY stock_alerts_select ON public.stock_alerts
FOR SELECT TO authenticated
USING (public.has_warehouse_access(warehouse_id));

DROP POLICY IF EXISTS inventory_adjustments_select ON public.inventory_adjustments;
CREATE POLICY inventory_adjustments_select ON public.inventory_adjustments
FOR SELECT TO authenticated
USING (public.has_warehouse_access(warehouse_id));

-- -----------------------------------------------------------------------------
-- 3. Fonctions RPC transactionnelles et atomiques (anti-concurrence)
-- -----------------------------------------------------------------------------

-- Utilitaire interne : assure l'existence et le verrouillage FOR UPDATE d'une ligne stock_levels
CREATE OR REPLACE FUNCTION public._lock_or_create_stock_level(
  p_product_id UUID,
  p_warehouse_id UUID
)
RETURNS public.stock_levels
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.stock_levels;
BEGIN
  INSERT INTO public.stock_levels (product_id, warehouse_id)
  VALUES (p_product_id, p_warehouse_id)
  ON CONFLICT (product_id, warehouse_id) DO NOTHING;

  SELECT * INTO v_row
  FROM public.stock_levels
  WHERE product_id = p_product_id AND warehouse_id = p_warehouse_id
  FOR UPDATE;

  RETURN v_row;
END;
$$;

-- A. Entrée de stock (Réception fournisseur, Retour client sain ou quarantaine, Ajustement)
CREATE OR REPLACE FUNCTION public.rpc_stock_entry(
  p_product_id UUID,
  p_warehouse_id UUID,
  p_quantity INTEGER,
  p_reason TEXT,
  p_reference_code TEXT DEFAULT NULL,
  p_notes TEXT DEFAULT NULL,
  p_is_damaged_quarantine BOOLEAN DEFAULT false
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_profile public.profiles;
  v_product public.products;
  v_level public.stock_levels;
  v_movement_id UUID;
  v_movement_type stock_movement_type;
  v_bucket stock_bucket;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_user_id AND is_active = true;
  IF NOT FOUND OR v_profile.role NOT IN ('admin', 'warehouse') THEN
    RAISE EXCEPTION 'Accès refusé : rôle administrateur ou gestionnaire d''entrepôt requis.';
  END IF;

  IF NOT public.has_warehouse_access(p_warehouse_id) THEN
    RAISE EXCEPTION 'Accès refusé à l''entrepôt cible.';
  END IF;

  IF p_quantity IS NULL OR p_quantity <= 0 THEN
    RAISE EXCEPTION 'La quantité doit être strictement positive.';
  END IF;

  SELECT * INTO v_product FROM public.products WHERE id = p_product_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Produit introuvable.';
  END IF;

  IF v_product.status = 'archived' AND NOT p_is_damaged_quarantine THEN
    RAISE EXCEPTION 'Impossible d''effectuer une entrée vendable sur un produit archivé (%).', v_product.sku;
  END IF;

  v_level := public._lock_or_create_stock_level(p_product_id, p_warehouse_id);

  IF p_is_damaged_quarantine THEN
    -- Règle métier : produit endommagé / ouvert -> quarantaine uniquement, jamais en stock vendable
    UPDATE public.stock_levels
    SET damaged_quarantine_qty = damaged_quarantine_qty + p_quantity
    WHERE id = v_level.id;

    v_movement_type := 'return_quarantine';
    v_bucket := 'quarantine';
  ELSE
    UPDATE public.stock_levels
    SET physical_qty = physical_qty + p_quantity
    WHERE id = v_level.id;

    v_movement_type := CASE
      WHEN p_reason ILIKE '%retour%' THEN 'return_sellable'::stock_movement_type
      WHEN p_reason ILIKE '%ajustement%' THEN 'adjustment'::stock_movement_type
      ELSE 'entry'::stock_movement_type
    END;
    v_bucket := 'sellable';
  END IF;

  INSERT INTO public.stock_movements (
    product_id,
    movement_type,
    destination_warehouse_id,
    quantity,
    stock_bucket,
    reason,
    reference_type,
    reference_code,
    notes,
    performed_by,
    performed_by_name
  )
  VALUES (
    p_product_id,
    v_movement_type,
    p_warehouse_id,
    p_quantity,
    v_bucket,
    p_reason,
    'manual_entry',
    NULLIF(trim(p_reference_code), ''),
    NULLIF(trim(p_notes), ''),
    v_user_id,
    v_profile.full_name
  )
  RETURNING id INTO v_movement_id;

  IF v_movement_type = 'adjustment' THEN
    INSERT INTO public.inventory_adjustments (
      movement_id, product_id, warehouse_id, delta_qty, reason, created_by
    ) VALUES (
      v_movement_id, p_product_id, p_warehouse_id, p_quantity, p_reason, v_user_id
    );
  END IF;

  RETURN v_movement_id;
END;
$$;

-- B. Sortie manuelle de stock (Validation stricte du stock disponible, jamais de stock réservé ou négatif)
CREATE OR REPLACE FUNCTION public.rpc_stock_exit(
  p_product_id UUID,
  p_warehouse_id UUID,
  p_quantity INTEGER,
  p_reason TEXT,
  p_reference_code TEXT DEFAULT NULL,
  p_notes TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_profile public.profiles;
  v_level public.stock_levels;
  v_available INTEGER;
  v_movement_id UUID;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_user_id AND is_active = true;
  IF NOT FOUND OR v_profile.role NOT IN ('admin', 'warehouse') THEN
    RAISE EXCEPTION 'Accès refusé : rôle administrateur ou entrepôt requis.';
  END IF;

  IF NOT public.has_warehouse_access(p_warehouse_id) THEN
    RAISE EXCEPTION 'Accès refusé à l''entrepôt source.';
  END IF;

  IF p_quantity IS NULL OR p_quantity <= 0 THEN
    RAISE EXCEPTION 'La quantité doit être strictement positive.';
  END IF;

  IF p_reason ILIKE '%transfert%' THEN
    RAISE EXCEPTION 'Les transferts doivent obligatoirement passer par le workflow dédié aux transferts.';
  END IF;

  v_level := public._lock_or_create_stock_level(p_product_id, p_warehouse_id);
  v_available := v_level.physical_qty - v_level.reserved_qty;

  IF v_available < p_quantity THEN
    RAISE EXCEPTION 'Stock disponible insuffisant (disponible : %, demandé : %). Le stock réservé ne peut pas être consommé.',
      v_available, p_quantity;
  END IF;

  UPDATE public.stock_levels
  SET physical_qty = physical_qty - p_quantity
  WHERE id = v_level.id;

  INSERT INTO public.stock_movements (
    product_id,
    movement_type,
    source_warehouse_id,
    quantity,
    stock_bucket,
    reason,
    reference_type,
    reference_code,
    notes,
    performed_by,
    performed_by_name
  )
  VALUES (
    p_product_id,
    'exit',
    p_warehouse_id,
    p_quantity,
    'sellable',
    p_reason,
    'manual_exit',
    NULLIF(trim(p_reference_code), ''),
    NULLIF(trim(p_notes), ''),
    v_user_id,
    v_profile.full_name
  )
  RETURNING id INTO v_movement_id;

  RETURN v_movement_id;
END;
$$;

-- C. Contre-passation (Reversal) d'un mouvement confirmé (Règle métier #14)
CREATE OR REPLACE FUNCTION public.rpc_reverse_movement(
  p_movement_id UUID,
  p_reason TEXT,
  p_notes TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_profile public.profiles;
  v_orig public.stock_movements;
  v_level public.stock_levels;
  v_reversal_id UUID;
  v_target_wh UUID;
  v_delta INTEGER;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_user_id AND is_active = true;
  IF NOT FOUND OR v_profile.role <> 'admin' THEN
    RAISE EXCEPTION 'Seul un administrateur peut contre-passer un mouvement confirmé.';
  END IF;

  SELECT * INTO v_orig FROM public.stock_movements WHERE id = p_movement_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Mouvement introuvable.';
  END IF;

  IF EXISTS (SELECT 1 FROM public.stock_movements WHERE reversed_movement_id = p_movement_id) THEN
    RAISE EXCEPTION 'Ce mouvement (%) a déjà fait l''objet d''une contre-passation.', v_orig.movement_number;
  END IF;

  IF v_orig.movement_type NOT IN ('entry', 'exit', 'adjustment', 'return_sellable', 'return_quarantine') THEN
    RAISE EXCEPTION 'Ce type de mouvement (%) doit être corrigé via son processus métier dédié.', v_orig.movement_type;
  END IF;

  IF v_orig.destination_warehouse_id IS NOT NULL THEN
    v_target_wh := v_orig.destination_warehouse_id;
    v_delta := -v_orig.quantity;
  ELSE
    v_target_wh := v_orig.source_warehouse_id;
    v_delta := v_orig.quantity;
  END IF;

  v_level := public._lock_or_create_stock_level(v_orig.product_id, v_target_wh);

  IF v_orig.stock_bucket = 'quarantine' THEN
    IF v_level.damaged_quarantine_qty + v_delta < 0 THEN
      RAISE EXCEPTION 'Stock quarantaine insuffisant pour contre-passer ce mouvement.';
    END IF;
    UPDATE public.stock_levels
    SET damaged_quarantine_qty = damaged_quarantine_qty + v_delta
    WHERE id = v_level.id;
  ELSE
    IF (v_level.physical_qty - v_level.reserved_qty) + v_delta < 0 THEN
      RAISE EXCEPTION 'Stock disponible insuffisant pour contre-passer ce mouvement sans rendre le stock négatif.';
    END IF;
    UPDATE public.stock_levels
    SET physical_qty = physical_qty + v_delta
    WHERE id = v_level.id;
  END IF;

  INSERT INTO public.stock_movements (
    product_id,
    movement_type,
    source_warehouse_id,
    destination_warehouse_id,
    quantity,
    stock_bucket,
    reason,
    reference_type,
    reference_id,
    reference_code,
    reversed_movement_id,
    notes,
    performed_by,
    performed_by_name
  )
  VALUES (
    v_orig.product_id,
    'reversal',
    CASE WHEN v_delta < 0 THEN v_target_wh ELSE NULL END,
    CASE WHEN v_delta > 0 THEN v_target_wh ELSE NULL END,
    v_orig.quantity,
    v_orig.stock_bucket,
    p_reason,
    'reversal',
    v_orig.id,
    v_orig.movement_number,
    v_orig.id,
    NULLIF(trim(p_notes), ''),
    v_user_id,
    v_profile.full_name
  )
  RETURNING id INTO v_reversal_id;

  INSERT INTO public.inventory_adjustments (
    movement_id, product_id, warehouse_id, delta_qty, reason, is_reversal, created_by
  ) VALUES (
    v_reversal_id, v_orig.product_id, v_target_wh, v_delta, p_reason, true, v_user_id
  );

  RETURN v_reversal_id;
END;
$$;

-- D. Assemblage de pack / bundle (Consomme les composants à l'assemblage, pas à la vente)
CREATE OR REPLACE FUNCTION public.rpc_assemble_bundle(
  p_bundle_product_id UUID,
  p_warehouse_id UUID,
  p_quantity INTEGER,
  p_reference_code TEXT DEFAULT NULL,
  p_notes TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_profile public.profiles;
  v_bundle public.products;
  v_comp RECORD;
  v_comp_level public.stock_levels;
  v_bundle_level public.stock_levels;
  v_required INTEGER;
  v_in_movement_id UUID;
  v_comp_count INTEGER := 0;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_user_id AND is_active = true;
  IF NOT FOUND OR v_profile.role NOT IN ('admin', 'warehouse') THEN
    RAISE EXCEPTION 'Accès refusé.';
  END IF;

  IF NOT public.has_warehouse_access(p_warehouse_id) THEN
    RAISE EXCEPTION 'Accès refusé à cet entrepôt.';
  END IF;

  IF p_quantity IS NULL OR p_quantity <= 0 THEN
    RAISE EXCEPTION 'La quantité de packs à assembler doit être positive.';
  END IF;

  SELECT * INTO v_bundle FROM public.products WHERE id = p_bundle_product_id;
  IF NOT FOUND OR v_bundle.product_type <> 'bundle' THEN
    RAISE EXCEPTION 'Produit bundle introuvable ou type invalide.';
  END IF;

  -- Verrouillage dans un ordre déterministe pour éviter tout deadlock
  FOR v_comp IN
    SELECT bc.*, p.sku, p.name
    FROM public.bundle_components bc
    JOIN public.products p ON p.id = bc.component_product_id
    WHERE bc.bundle_product_id = p_bundle_product_id
    ORDER BY bc.component_product_id ASC
  LOOP
    v_comp_count := v_comp_count + 1;
    v_required := v_comp.quantity * p_quantity;
    v_comp_level := public._lock_or_create_stock_level(v_comp.component_product_id, p_warehouse_id);

    IF (v_comp_level.physical_qty - v_comp_level.reserved_qty) < v_required THEN
      RAISE EXCEPTION 'Stock insuffisant pour le composant % (%) : disponible %, requis %.',
        v_comp.name, v_comp.sku, (v_comp_level.physical_qty - v_comp_level.reserved_qty), v_required;
    END IF;

    UPDATE public.stock_levels
    SET physical_qty = physical_qty - v_required
    WHERE id = v_comp_level.id;

    INSERT INTO public.stock_movements (
      product_id, movement_type, source_warehouse_id, quantity, stock_bucket,
      reason, reference_type, reference_id, reference_code, notes, performed_by, performed_by_name
    ) VALUES (
      v_comp.component_product_id, 'bundle_assembly_out', p_warehouse_id, v_required, 'sellable',
      'Assemblage pack ' || v_bundle.sku, 'bundle_assembly', p_bundle_product_id,
      COALESCE(NULLIF(trim(p_reference_code), ''), v_bundle.sku),
      NULLIF(trim(p_notes), ''), v_user_id, v_profile.full_name
    );
  END LOOP;

  IF v_comp_count = 0 THEN
    RAISE EXCEPTION 'Ce pack n''a aucun composant configuré.';
  END IF;

  v_bundle_level := public._lock_or_create_stock_level(p_bundle_product_id, p_warehouse_id);
  UPDATE public.stock_levels
  SET physical_qty = physical_qty + p_quantity
  WHERE id = v_bundle_level.id;

  INSERT INTO public.stock_movements (
    product_id, movement_type, destination_warehouse_id, quantity, stock_bucket,
    reason, reference_type, reference_id, reference_code, notes, performed_by, performed_by_name
  ) VALUES (
    p_bundle_product_id, 'bundle_assembly_in', p_warehouse_id, p_quantity, 'sellable',
    'Assemblage pack terminé', 'bundle_assembly', p_bundle_product_id,
    COALESCE(NULLIF(trim(p_reference_code), ''), v_bundle.sku),
    NULLIF(trim(p_notes), ''), v_user_id, v_profile.full_name
  )
  RETURNING id INTO v_in_movement_id;

  RETURN v_in_movement_id;
END;
$$;

-- E. Création d'une demande de transfert (point d'intégration pour les alertes et transferts)
CREATE OR REPLACE FUNCTION public.rpc_create_transfer_request(
  p_source_warehouse_id UUID,
  p_destination_warehouse_id UUID,
  p_items JSONB,
  p_notes TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_profile public.profiles;
  v_transfer_id UUID;
  v_item JSONB;
  v_product_id UUID;
  v_qty INTEGER;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_user_id AND is_active = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profil utilisateur inactif ou introuvable.';
  END IF;

  IF p_source_warehouse_id = p_destination_warehouse_id THEN
    RAISE EXCEPTION 'L''entrepôt source et l''entrepôt destination doivent être différents.';
  END IF;

  IF v_profile.role <> 'admin' AND NOT public.has_warehouse_access(p_destination_warehouse_id) AND NOT public.has_warehouse_access(p_source_warehouse_id) THEN
    RAISE EXCEPTION 'Accès refusé pour initier ce transfert.';
  END IF;

  IF p_items IS NULL OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Au moins un produit est requis pour créer une demande de transfert.';
  END IF;

  INSERT INTO public.stock_transfers (
    source_warehouse_id, destination_warehouse_id, status, requested_by, notes
  ) VALUES (
    p_source_warehouse_id, p_destination_warehouse_id, 'requested', v_user_id, NULLIF(trim(p_notes), '')
  ) RETURNING id INTO v_transfer_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_product_id := (v_item->>'product_id')::UUID;
    v_qty := (v_item->>'quantity')::INTEGER;

    IF v_qty IS NULL OR v_qty <= 0 THEN
      RAISE EXCEPTION 'Quantité demandée invalide pour le produit %.', v_product_id;
    END IF;

    INSERT INTO public.stock_transfer_items (
      transfer_id, product_id, requested_qty, approved_qty
    ) VALUES (
      v_transfer_id, v_product_id, v_qty, v_qty
    );
  END LOOP;

  RETURN v_transfer_id;
END;
$$;

-- F. Transition du cycle de transfert :
--    requested -> approved -> preparing -> dispatched -> received
CREATE OR REPLACE FUNCTION public.rpc_transition_transfer(
  p_transfer_id UUID,
  p_next_status transfer_status,
  p_items JSONB DEFAULT NULL,
  p_discrepancy_notes TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_profile public.profiles;
  v_transfer public.stock_transfers;
  v_item RECORD;
  v_payload JSONB;
  v_qty INTEGER;
  v_reason TEXT;
  v_src_level public.stock_levels;
  v_dst_level public.stock_levels;
  v_has_disc BOOLEAN := false;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_user_id AND is_active = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profil introuvable.';
  END IF;

  SELECT * INTO v_transfer FROM public.stock_transfers WHERE id = p_transfer_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Transfert introuvable.';
  END IF;

  IF p_next_status = 'approved' THEN
    IF v_transfer.status <> 'requested' THEN
      RAISE EXCEPTION 'Transition invalide vers approved depuis %.', v_transfer.status;
    END IF;
    IF v_profile.role <> 'admin' THEN
      RAISE EXCEPTION 'Seul un administrateur peut approuver un transfert.';
    END IF;

    UPDATE public.stock_transfers
    SET status = 'approved', approved_by = v_user_id, approved_at = now()
    WHERE id = v_transfer.id;

  ELSIF p_next_status = 'preparing' THEN
    IF v_transfer.status <> 'approved' THEN
      RAISE EXCEPTION 'Transition invalide vers preparing depuis %.', v_transfer.status;
    END IF;
    IF v_profile.role <> 'admin' AND NOT public.has_warehouse_access(v_transfer.source_warehouse_id) THEN
      RAISE EXCEPTION 'Accès refusé pour préparer ce transfert.';
    END IF;

    UPDATE public.stock_transfers
    SET status = 'preparing', preparing_at = now()
    WHERE id = v_transfer.id;

  ELSIF p_next_status = 'dispatched' THEN
    IF v_transfer.status NOT IN ('approved', 'preparing') THEN
      RAISE EXCEPTION 'Le transfert doit être approuvé ou en préparation avant expédition.';
    END IF;
    IF v_profile.role <> 'admin' AND NOT public.has_warehouse_access(v_transfer.source_warehouse_id) THEN
      RAISE EXCEPTION 'Accès refusé pour expédier depuis l''entrepôt source.';
    END IF;

    FOR v_item IN
      SELECT * FROM public.stock_transfer_items
      WHERE transfer_id = v_transfer.id
      ORDER BY product_id ASC
    LOOP
      v_qty := v_item.approved_qty;
      IF p_items IS NOT NULL THEN
        SELECT elem INTO v_payload
        FROM jsonb_array_elements(p_items) elem
        WHERE (elem->>'product_id')::UUID = v_item.product_id
        LIMIT 1;
        IF v_payload IS NOT NULL AND (v_payload->>'quantity') IS NOT NULL THEN
          v_qty := (v_payload->>'quantity')::INTEGER;
        END IF;
      END IF;

      IF v_qty <= 0 THEN
        RAISE EXCEPTION 'Quantité expédiée invalide.';
      END IF;

      v_src_level := public._lock_or_create_stock_level(v_item.product_id, v_transfer.source_warehouse_id);
      IF (v_src_level.physical_qty - v_src_level.reserved_qty) < v_qty THEN
        RAISE EXCEPTION 'Stock disponible insuffisant à la source pour expédier ce transfert.';
      END IF;

      v_dst_level := public._lock_or_create_stock_level(v_item.product_id, v_transfer.destination_warehouse_id);

      -- Retrait de l'entrepôt source et marquage En Transit sur la destination
      UPDATE public.stock_levels SET physical_qty = physical_qty - v_qty WHERE id = v_src_level.id;
      UPDATE public.stock_levels SET in_transit_qty = in_transit_qty + v_qty WHERE id = v_dst_level.id;

      UPDATE public.stock_transfer_items SET dispatched_qty = v_qty WHERE id = v_item.id;

      INSERT INTO public.stock_movements (
        product_id, movement_type, source_warehouse_id, destination_warehouse_id,
        quantity, stock_bucket, reason, reference_type, reference_id, reference_code,
        performed_by, performed_by_name
      ) VALUES (
        v_item.product_id, 'transfer_out', v_transfer.source_warehouse_id, v_transfer.destination_warehouse_id,
        v_qty, 'in_transit', 'Expédition transfert inter-entrepôts', 'transfer', v_transfer.id, v_transfer.transfer_number,
        v_user_id, v_profile.full_name
      );
    END LOOP;

    UPDATE public.stock_transfers
    SET status = 'dispatched', dispatched_by = v_user_id, dispatched_at = now()
    WHERE id = v_transfer.id;

  ELSIF p_next_status = 'received' THEN
    IF v_transfer.status <> 'dispatched' THEN
      RAISE EXCEPTION 'Seul un transfert expédié peut être réceptionné.';
    END IF;
    IF v_profile.role <> 'admin' AND NOT public.has_warehouse_access(v_transfer.destination_warehouse_id) THEN
      RAISE EXCEPTION 'Seul le commercial ou responsable de l''entrepôt destination peut confirmer la réception.';
    END IF;

    FOR v_item IN
      SELECT * FROM public.stock_transfer_items
      WHERE transfer_id = v_transfer.id
      ORDER BY product_id ASC
    LOOP
      v_qty := v_item.dispatched_qty;
      v_reason := NULL;

      IF p_items IS NOT NULL THEN
        SELECT elem INTO v_payload
        FROM jsonb_array_elements(p_items) elem
        WHERE (elem->>'product_id')::UUID = v_item.product_id
        LIMIT 1;
        IF v_payload IS NOT NULL THEN
          IF (v_payload->>'quantity') IS NOT NULL THEN
            v_qty := (v_payload->>'quantity')::INTEGER;
          END IF;
          v_reason := NULLIF(trim(v_payload->>'discrepancy_reason'), '');
        END IF;
      END IF;

      IF v_qty < 0 OR v_qty > v_item.dispatched_qty THEN
        RAISE EXCEPTION 'La quantité reçue (%) doit être comprise entre 0 et la quantité expédiée (%).',
          v_qty, v_item.dispatched_qty;
      END IF;

      IF v_qty <> v_item.dispatched_qty THEN
        v_has_disc := true;
        IF v_reason IS NULL AND NULLIF(trim(p_discrepancy_notes), '') IS NULL THEN
          RAISE EXCEPTION 'Un motif d''écart est obligatoire lorsque la quantité reçue diffère de la quantité expédiée.';
        END IF;
      END IF;

      v_dst_level := public._lock_or_create_stock_level(v_item.product_id, v_transfer.destination_warehouse_id);

      -- Clôture du transit pour la quantité expédiée, augmentation du stock physique uniquement pour la quantité réellement reçue
      UPDATE public.stock_levels
      SET
        in_transit_qty = GREATEST(0, in_transit_qty - v_item.dispatched_qty),
        physical_qty = physical_qty + v_qty
      WHERE id = v_dst_level.id;

      UPDATE public.stock_transfer_items
      SET received_qty = v_qty, discrepancy_reason = v_reason
      WHERE id = v_item.id;

      IF v_qty > 0 THEN
        INSERT INTO public.stock_movements (
          product_id, movement_type, source_warehouse_id, destination_warehouse_id,
          quantity, stock_bucket, reason, reference_type, reference_id, reference_code, notes,
          performed_by, performed_by_name
        ) VALUES (
          v_item.product_id, 'transfer_in', v_transfer.source_warehouse_id, v_transfer.destination_warehouse_id,
          v_qty, 'sellable',
          CASE WHEN v_qty <> v_item.dispatched_qty
            THEN 'Réception transfert avec écart signalé'
            ELSE 'Réception transfert confirmée'
          END,
          'transfer', v_transfer.id, v_transfer.transfer_number,
          COALESCE(v_reason, NULLIF(trim(p_discrepancy_notes), '')),
          v_user_id, v_profile.full_name
        );
      END IF;
    END LOOP;

    UPDATE public.stock_transfers
    SET
      status = 'received',
      received_by = v_user_id,
      received_at = now(),
      has_discrepancy = v_has_disc,
      discrepancy_notes = NULLIF(trim(p_discrepancy_notes), '')
    WHERE id = v_transfer.id;

  ELSIF p_next_status = 'cancelled' THEN
    IF v_transfer.status IN ('dispatched', 'received') THEN
      RAISE EXCEPTION 'Impossible d''annuler un transfert déjà expédié ou reçu.';
    END IF;
    UPDATE public.stock_transfers SET status = 'cancelled' WHERE id = v_transfer.id;
  ELSE
    RAISE EXCEPTION 'Transition de statut non supportée.';
  END IF;
END;
$$;

-- G. Cycle commande commerciale : Confirmation (réserve), Livraison (déduit), Annulation (libère)
CREATE OR REPLACE FUNCTION public.rpc_confirm_order(p_order_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_profile public.profiles;
  v_order public.orders;
  v_item RECORD;
  v_level public.stock_levels;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentification requise.'; END IF;
  SELECT * INTO v_profile FROM public.profiles WHERE id = v_user_id AND is_active = true;
  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Commande introuvable.'; END IF;

  IF v_profile.role <> 'admin' AND (v_order.commercial_user_id <> v_user_id OR NOT public.has_warehouse_access(v_order.warehouse_id)) THEN
    RAISE EXCEPTION 'Un commercial ne peut confirmer une commande que sur son propre entrepôt.';
  END IF;

  IF v_order.status <> 'draft' THEN
    RAISE EXCEPTION 'Seule une commande en brouillon peut être confirmée.';
  END IF;

  FOR v_item IN
    SELECT * FROM public.order_items WHERE order_id = v_order.id ORDER BY product_id ASC
  LOOP
    v_level := public._lock_or_create_stock_level(v_item.product_id, v_order.warehouse_id);
    IF (v_level.physical_qty - v_level.reserved_qty) < v_item.quantity THEN
      RAISE EXCEPTION 'Stock insuffisant dans l''entrepôt commercial pour réserver le produit.';
    END IF;

    UPDATE public.stock_levels SET reserved_qty = reserved_qty + v_item.quantity WHERE id = v_level.id;

    INSERT INTO public.stock_movements (
      product_id, movement_type, source_warehouse_id, quantity, stock_bucket,
      reason, reference_type, reference_id, reference_code, performed_by, performed_by_name
    ) VALUES (
      v_item.product_id, 'reservation', v_order.warehouse_id, v_item.quantity, 'reserved',
      'Réservation commande ' || v_order.order_number, 'order', v_order.id, v_order.order_number,
      v_user_id, v_profile.full_name
    );
  END LOOP;

  UPDATE public.orders SET status = 'confirmed', confirmed_at = now() WHERE id = v_order.id;
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_deliver_order(p_order_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_profile public.profiles;
  v_order public.orders;
  v_item RECORD;
  v_level public.stock_levels;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentification requise.'; END IF;
  SELECT * INTO v_profile FROM public.profiles WHERE id = v_user_id AND is_active = true;
  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Commande introuvable.'; END IF;

  IF v_profile.role <> 'admin' AND NOT public.has_warehouse_access(v_order.warehouse_id) THEN
    RAISE EXCEPTION 'Accès refusé à l''entrepôt de cette commande.';
  END IF;

  IF v_order.status <> 'confirmed' THEN
    RAISE EXCEPTION 'Seule une commande confirmée peut être livrée.';
  END IF;

  FOR v_item IN
    SELECT * FROM public.order_items WHERE order_id = v_order.id ORDER BY product_id ASC
  LOOP
    v_level := public._lock_or_create_stock_level(v_item.product_id, v_order.warehouse_id);
    IF v_level.reserved_qty < v_item.quantity OR v_level.physical_qty < v_item.quantity THEN
      RAISE EXCEPTION 'Incohérence de réservation détectée lors de la livraison.';
    END IF;

    UPDATE public.stock_levels
    SET physical_qty = physical_qty - v_item.quantity,
        reserved_qty = reserved_qty - v_item.quantity
    WHERE id = v_level.id;

    INSERT INTO public.stock_movements (
      product_id, movement_type, source_warehouse_id, quantity, stock_bucket,
      reason, reference_type, reference_id, reference_code, performed_by, performed_by_name
    ) VALUES (
      v_item.product_id, 'sale_deduction', v_order.warehouse_id, v_item.quantity, 'sellable',
      'Livraison commande ' || v_order.order_number, 'order', v_order.id, v_order.order_number,
      v_user_id, v_profile.full_name
    );
  END LOOP;

  UPDATE public.orders SET status = 'delivered', delivered_at = now() WHERE id = v_order.id;
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_cancel_order(p_order_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_profile public.profiles;
  v_order public.orders;
  v_item RECORD;
  v_level public.stock_levels;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentification requise.'; END IF;
  SELECT * INTO v_profile FROM public.profiles WHERE id = v_user_id AND is_active = true;
  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Commande introuvable.'; END IF;

  IF v_profile.role <> 'admin' AND NOT public.has_warehouse_access(v_order.warehouse_id) THEN
    RAISE EXCEPTION 'Accès refusé.';
  END IF;

  IF v_order.status = 'confirmed' THEN
    FOR v_item IN
      SELECT * FROM public.order_items WHERE order_id = v_order.id ORDER BY product_id ASC
    LOOP
      v_level := public._lock_or_create_stock_level(v_item.product_id, v_order.warehouse_id);
      UPDATE public.stock_levels
      SET reserved_qty = GREATEST(0, reserved_qty - v_item.quantity)
      WHERE id = v_level.id;

      INSERT INTO public.stock_movements (
        product_id, movement_type, destination_warehouse_id, quantity, stock_bucket,
        reason, reference_type, reference_id, reference_code, performed_by, performed_by_name
      ) VALUES (
        v_item.product_id, 'reservation_release', v_order.warehouse_id, v_item.quantity, 'reserved',
        'Annulation commande ' || v_order.order_number, 'order', v_order.id, v_order.order_number,
        v_user_id, v_profile.full_name
      );
    END LOOP;
  ELSIF v_order.status <> 'draft' THEN
    RAISE EXCEPTION 'Impossible d''annuler une commande déjà livrée ou retournée.';
  END IF;

  UPDATE public.orders SET status = 'cancelled', cancelled_at = now() WHERE id = v_order.id;
END;
$$;

-- H. Retour client lié à une commande (Règle métier #15)
CREATE OR REPLACE FUNCTION public.rpc_process_order_return(
  p_order_id UUID,
  p_product_id UUID,
  p_quantity INTEGER,
  p_condition TEXT, -- 'intact' | 'damaged' | 'opened'
  p_notes TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_profile public.profiles;
  v_order public.orders;
  v_order_item public.order_items;
  v_level public.stock_levels;
  v_movement_id UUID;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentification requise.'; END IF;
  SELECT * INTO v_profile FROM public.profiles WHERE id = v_user_id AND is_active = true;
  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id;
  IF NOT FOUND OR v_order.status NOT IN ('delivered', 'returned') THEN
    RAISE EXCEPTION 'Un retour doit être rattaché à une commande livrée.';
  END IF;

  IF v_profile.role <> 'admin' AND NOT public.has_warehouse_access(v_order.warehouse_id) THEN
    RAISE EXCEPTION 'Accès refusé.';
  END IF;

  SELECT * INTO v_order_item
  FROM public.order_items
  WHERE order_id = p_order_id AND product_id = p_product_id;
  IF NOT FOUND OR p_quantity <= 0 OR p_quantity > v_order_item.quantity THEN
    RAISE EXCEPTION 'Quantité retournée invalide vis-à-vis de la commande d''origine.';
  END IF;

  v_level := public._lock_or_create_stock_level(p_product_id, v_order.warehouse_id);

  IF p_condition = 'intact' THEN
    UPDATE public.stock_levels SET physical_qty = physical_qty + p_quantity WHERE id = v_level.id;
    INSERT INTO public.stock_movements (
      product_id, movement_type, destination_warehouse_id, quantity, stock_bucket,
      reason, reference_type, reference_id, reference_code, notes, performed_by, performed_by_name
    ) VALUES (
      p_product_id, 'return_sellable', v_order.warehouse_id, p_quantity, 'sellable',
      'Retour client contrôlé intact', 'order', v_order.id, v_order.order_number,
      NULLIF(trim(p_notes), ''), v_user_id, v_profile.full_name
    ) RETURNING id INTO v_movement_id;
  ELSE
    -- Produit ouvert ou endommagé -> Quarantaine uniquement
    UPDATE public.stock_levels SET damaged_quarantine_qty = damaged_quarantine_qty + p_quantity WHERE id = v_level.id;
    INSERT INTO public.stock_movements (
      product_id, movement_type, destination_warehouse_id, quantity, stock_bucket,
      reason, reference_type, reference_id, reference_code, notes, performed_by, performed_by_name
    ) VALUES (
      p_product_id, 'return_quarantine', v_order.warehouse_id, p_quantity, 'quarantine',
      'Retour client endommagé / ouvert (quarantaine)', 'order', v_order.id, v_order.order_number,
      NULLIF(trim(p_notes), ''), v_user_id, v_profile.full_name
    ) RETURNING id INTO v_movement_id;
  END IF;

  UPDATE public.orders SET status = 'returned' WHERE id = v_order.id;
  RETURN v_movement_id;
END;
$$;

-- I. Mise à jour du seuil d'alerte et acquittement d'alerte
CREATE OR REPLACE FUNCTION public.rpc_update_stock_threshold(
  p_product_id UUID,
  p_warehouse_id UUID,
  p_threshold INTEGER
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile public.profiles;
  v_level public.stock_levels;
BEGIN
  SELECT * INTO v_profile FROM public.profiles WHERE id = auth.uid() AND is_active = true;
  IF NOT FOUND OR v_profile.role NOT IN ('admin', 'warehouse') THEN
    RAISE EXCEPTION 'Accès refusé pour modifier le seuil d''alerte.';
  END IF;
  IF NOT public.has_warehouse_access(p_warehouse_id) THEN
    RAISE EXCEPTION 'Accès refusé à cet entrepôt.';
  END IF;
  IF p_threshold < 0 THEN
    RAISE EXCEPTION 'Le seuil doit être positif ou nul.';
  END IF;

  v_level := public._lock_or_create_stock_level(p_product_id, p_warehouse_id);
  UPDATE public.stock_levels SET low_stock_threshold = p_threshold WHERE id = v_level.id;
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_acknowledge_alert(
  p_alert_id UUID,
  p_notes TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_alert public.stock_alerts;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentification requise.'; END IF;
  SELECT * INTO v_alert FROM public.stock_alerts WHERE id = p_alert_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Alerte introuvable.'; END IF;
  IF NOT public.has_warehouse_access(v_alert.warehouse_id) THEN
    RAISE EXCEPTION 'Accès refusé.';
  END IF;

  UPDATE public.stock_alerts
  SET
    status = 'acknowledged',
    acknowledged_by = v_user_id,
    acknowledged_at = now(),
    notes = COALESCE(NULLIF(trim(p_notes), ''), notes)
  WHERE id = p_alert_id AND status = 'active';
END;
$$;

-- -----------------------------------------------------------------------------
-- 4. Activation Supabase Realtime sur les tables temps réel
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.stock_levels;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN undefined_object THEN NULL; END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.stock_movements;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN undefined_object THEN NULL; END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.stock_alerts;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN undefined_object THEN NULL; END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.stock_transfers;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN undefined_object THEN NULL; END $$;
