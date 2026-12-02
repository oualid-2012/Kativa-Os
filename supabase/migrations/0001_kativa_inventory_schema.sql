-- =============================================================================
-- KATIVA OS — Schéma d'inventaire & gestion commerciale multi-entrepôts
-- Migration 0001 : Tables normalisées, contraintes, index et triggers d'audit
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. Types énumérés
-- -----------------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE user_role AS ENUM ('admin', 'warehouse', 'commercial');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE product_type AS ENUM ('individual', 'bundle');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE product_status AS ENUM ('active', 'draft', 'archived');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE warehouse_type AS ENUM ('main', 'commercial', 'quarantine');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE warehouse_member_role AS ENUM ('manager', 'operator', 'commercial');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE stock_movement_type AS ENUM (
    'entry',
    'exit',
    'transfer_out',
    'transfer_in',
    'reservation',
    'reservation_release',
    'sale_deduction',
    'return_sellable',
    'return_quarantine',
    'bundle_assembly_in',
    'bundle_assembly_out',
    'reversal',
    'adjustment'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE stock_bucket AS ENUM ('sellable', 'reserved', 'in_transit', 'quarantine');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE transfer_status AS ENUM (
    'requested',
    'approved',
    'preparing',
    'dispatched',
    'received',
    'cancelled'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE alert_level AS ENUM ('warning', 'critical');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE alert_status AS ENUM ('active', 'acknowledged', 'resolved');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE order_status AS ENUM ('draft', 'confirmed', 'delivered', 'cancelled', 'returned');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- -----------------------------------------------------------------------------
-- 2. Profils utilisateurs (liés à Supabase Auth)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  role user_role NOT NULL DEFAULT 'commercial',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 3. Catégories & Produits
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.product_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  description TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sku TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  category_id UUID NOT NULL REFERENCES public.product_categories(id) ON DELETE RESTRICT,
  format_volume TEXT NOT NULL,
  product_type product_type NOT NULL DEFAULT 'individual',
  description TEXT,
  selling_price_mad NUMERIC(12, 2) NOT NULL CHECK (selling_price_mad >= 0),
  status product_status NOT NULL DEFAULT 'active',
  image_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Table isolée pour le prix d'achat (accès strictement réservé aux administrateurs via RLS)
CREATE TABLE IF NOT EXISTS public.product_costs (
  product_id UUID PRIMARY KEY REFERENCES public.products(id) ON DELETE CASCADE,
  cost_price_mad NUMERIC(12, 2) NOT NULL CHECK (cost_price_mad >= 0),
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Composition des packs / bundles (SKU stockable indépendant ; composants consommés à l'assemblage)
CREATE TABLE IF NOT EXISTS public.bundle_components (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bundle_product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  component_product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_bundle_not_self CHECK (bundle_product_id <> component_product_id),
  CONSTRAINT uniq_bundle_component UNIQUE (bundle_product_id, component_product_id)
);

-- -----------------------------------------------------------------------------
-- 4. Entrepôts & Membres
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.warehouses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL UNIQUE,
  type warehouse_type NOT NULL DEFAULT 'commercial',
  city TEXT,
  address TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.warehouse_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  warehouse_id UUID NOT NULL REFERENCES public.warehouses(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  member_role warehouse_member_role NOT NULL DEFAULT 'commercial',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uniq_warehouse_member UNIQUE (warehouse_id, user_id)
);

-- -----------------------------------------------------------------------------
-- 5. Niveaux de stock par produit et par entrepôt
--    Formule stricte : available_qty = physical_qty - reserved_qty
--    in_transit_qty et damaged_quarantine_qty sont séparés et NON vendables.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.stock_levels (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  warehouse_id UUID NOT NULL REFERENCES public.warehouses(id) ON DELETE RESTRICT,
  physical_qty INTEGER NOT NULL DEFAULT 0 CHECK (physical_qty >= 0),
  reserved_qty INTEGER NOT NULL DEFAULT 0 CHECK (reserved_qty >= 0),
  available_qty INTEGER GENERATED ALWAYS AS (physical_qty - reserved_qty) STORED,
  in_transit_qty INTEGER NOT NULL DEFAULT 0 CHECK (in_transit_qty >= 0),
  damaged_quarantine_qty INTEGER NOT NULL DEFAULT 0 CHECK (damaged_quarantine_qty >= 0),
  low_stock_threshold INTEGER NOT NULL DEFAULT 10 CHECK (low_stock_threshold >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_stock_reserved_lte_physical CHECK (reserved_qty <= physical_qty),
  CONSTRAINT uniq_stock_product_warehouse UNIQUE (product_id, warehouse_id)
);

-- -----------------------------------------------------------------------------
-- 6. Journal immuable des mouvements de stock
-- -----------------------------------------------------------------------------
CREATE SEQUENCE IF NOT EXISTS public.stock_movement_seq START 1001;

CREATE TABLE IF NOT EXISTS public.stock_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  movement_number TEXT NOT NULL UNIQUE DEFAULT (
    'MVT-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.stock_movement_seq')::text, 5, '0')
  ),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  movement_type stock_movement_type NOT NULL,
  source_warehouse_id UUID REFERENCES public.warehouses(id) ON DELETE RESTRICT,
  destination_warehouse_id UUID REFERENCES public.warehouses(id) ON DELETE RESTRICT,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  stock_bucket stock_bucket NOT NULL DEFAULT 'sellable',
  reason TEXT NOT NULL,
  reference_type TEXT,
  reference_id UUID,
  reference_code TEXT,
  reversed_movement_id UUID REFERENCES public.stock_movements(id) ON DELETE RESTRICT,
  notes TEXT,
  performed_by UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
  performed_by_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_movement_has_warehouse CHECK (
    source_warehouse_id IS NOT NULL OR destination_warehouse_id IS NOT NULL
  )
);

-- -----------------------------------------------------------------------------
-- 7. Transferts inter-entrepôts (Dépôt principal -> Entrepôts commerciaux)
--    Cycle : requested -> approved -> preparing -> dispatched -> received
-- -----------------------------------------------------------------------------
CREATE SEQUENCE IF NOT EXISTS public.stock_transfer_seq START 101;

CREATE TABLE IF NOT EXISTS public.stock_transfers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transfer_number TEXT NOT NULL UNIQUE DEFAULT (
    'TRF-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.stock_transfer_seq')::text, 4, '0')
  ),
  source_warehouse_id UUID NOT NULL REFERENCES public.warehouses(id) ON DELETE RESTRICT,
  destination_warehouse_id UUID NOT NULL REFERENCES public.warehouses(id) ON DELETE RESTRICT,
  status transfer_status NOT NULL DEFAULT 'requested',
  requested_by UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
  approved_by UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
  dispatched_by UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
  received_by UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  approved_at TIMESTAMPTZ,
  preparing_at TIMESTAMPTZ,
  dispatched_at TIMESTAMPTZ,
  received_at TIMESTAMPTZ,
  notes TEXT,
  has_discrepancy BOOLEAN NOT NULL DEFAULT false,
  discrepancy_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_transfer_diff_warehouses CHECK (source_warehouse_id <> destination_warehouse_id)
);

CREATE TABLE IF NOT EXISTS public.stock_transfer_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transfer_id UUID NOT NULL REFERENCES public.stock_transfers(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  requested_qty INTEGER NOT NULL CHECK (requested_qty > 0),
  approved_qty INTEGER NOT NULL DEFAULT 0 CHECK (approved_qty >= 0),
  dispatched_qty INTEGER NOT NULL DEFAULT 0 CHECK (dispatched_qty >= 0),
  received_qty INTEGER NOT NULL DEFAULT 0 CHECK (received_qty >= 0),
  discrepancy_qty INTEGER GENERATED ALWAYS AS (dispatched_qty - received_qty) STORED,
  discrepancy_reason TEXT,
  CONSTRAINT uniq_transfer_product UNIQUE (transfer_id, product_id)
);

-- -----------------------------------------------------------------------------
-- 8. Commandes commerciales (réservation, déduction sur entrepôt commercial, prix historique)
-- -----------------------------------------------------------------------------
CREATE SEQUENCE IF NOT EXISTS public.order_seq START 2001;

CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number TEXT NOT NULL UNIQUE DEFAULT (
    'CMD-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.order_seq')::text, 4, '0')
  ),
  warehouse_id UUID NOT NULL REFERENCES public.warehouses(id) ON DELETE RESTRICT,
  commercial_user_id UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
  customer_name TEXT NOT NULL,
  customer_phone TEXT,
  status order_status NOT NULL DEFAULT 'draft',
  total_amount_mad NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (total_amount_mad >= 0),
  confirmed_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  -- Prix unitaire figé au moment de la commande (Règle métier #12)
  unit_price_mad NUMERIC(12, 2) NOT NULL CHECK (unit_price_mad >= 0),
  line_total_mad NUMERIC(12, 2) GENERATED ALWAYS AS (quantity * unit_price_mad) STORED,
  CONSTRAINT uniq_order_product UNIQUE (order_id, product_id)
);

-- -----------------------------------------------------------------------------
-- 9. Alertes de stock bas (sans doublon actif pour un même produit + entrepôt)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.stock_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  warehouse_id UUID NOT NULL REFERENCES public.warehouses(id) ON DELETE RESTRICT,
  alert_level alert_level NOT NULL DEFAULT 'warning',
  status alert_status NOT NULL DEFAULT 'active',
  available_qty_snapshot INTEGER NOT NULL,
  threshold_snapshot INTEGER NOT NULL,
  triggered_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  acknowledged_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  acknowledged_at TIMESTAMPTZ,
  resolved_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uniq_active_stock_alert
  ON public.stock_alerts (product_id, warehouse_id)
  WHERE status IN ('active', 'acknowledged');

-- -----------------------------------------------------------------------------
-- 10. Ajustements & justificatifs d'inventaire (audit trail)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.inventory_adjustments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  movement_id UUID NOT NULL UNIQUE REFERENCES public.stock_movements(id) ON DELETE RESTRICT,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  warehouse_id UUID NOT NULL REFERENCES public.warehouses(id) ON DELETE RESTRICT,
  delta_qty INTEGER NOT NULL CHECK (delta_qty <> 0),
  reason TEXT NOT NULL,
  is_reversal BOOLEAN NOT NULL DEFAULT false,
  created_by UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 11. Index de performance
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_products_category ON public.products(category_id);
CREATE INDEX IF NOT EXISTS idx_products_status ON public.products(status);
CREATE INDEX IF NOT EXISTS idx_products_type ON public.products(product_type);
CREATE INDEX IF NOT EXISTS idx_stock_levels_warehouse ON public.stock_levels(warehouse_id);
CREATE INDEX IF NOT EXISTS idx_stock_levels_product ON public.stock_levels(product_id);
CREATE INDEX IF NOT EXISTS idx_stock_movements_product_created ON public.stock_movements(product_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_stock_movements_source_wh ON public.stock_movements(source_warehouse_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_stock_movements_dest_wh ON public.stock_movements(destination_warehouse_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_stock_movements_type_created ON public.stock_movements(movement_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_stock_movements_user ON public.stock_movements(performed_by, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_stock_transfers_status ON public.stock_transfers(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_stock_alerts_status ON public.stock_alerts(status, triggered_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_warehouse_status ON public.orders(warehouse_id, status);

-- -----------------------------------------------------------------------------
-- 12. Triggers : updated_at, immuabilité du journal, protection suppression produit,
--     génération automatique des alertes de stock bas
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_products_updated_at ON public.products;
CREATE TRIGGER trg_products_updated_at BEFORE UPDATE ON public.products
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_warehouses_updated_at ON public.warehouses;
CREATE TRIGGER trg_warehouses_updated_at BEFORE UPDATE ON public.warehouses
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_stock_levels_updated_at ON public.stock_levels;
CREATE TRIGGER trg_stock_levels_updated_at BEFORE UPDATE ON public.stock_levels
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_stock_transfers_updated_at ON public.stock_transfers;
CREATE TRIGGER trg_stock_transfers_updated_at BEFORE UPDATE ON public.stock_transfers
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_orders_updated_at ON public.orders;
CREATE TRIGGER trg_orders_updated_at BEFORE UPDATE ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_stock_alerts_updated_at ON public.stock_alerts;
CREATE TRIGGER trg_stock_alerts_updated_at BEFORE UPDATE ON public.stock_alerts
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Immuabilité stricte du journal des mouvements (Règle métier #14)
CREATE OR REPLACE FUNCTION public.prevent_stock_movement_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Les mouvements de stock confirmés sont immuables. Utilisez une contre-passation (reversal).';
END;
$$;

DROP TRIGGER IF EXISTS trg_stock_movements_immutable ON public.stock_movements;
CREATE TRIGGER trg_stock_movements_immutable
BEFORE UPDATE OR DELETE ON public.stock_movements
FOR EACH ROW EXECUTE FUNCTION public.prevent_stock_movement_mutation();

-- Empêcher la suppression d'un produit référencé par des mouvements ou commandes (archiver à la place)
CREATE OR REPLACE FUNCTION public.prevent_referenced_product_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.stock_movements WHERE product_id = OLD.id)
     OR EXISTS (SELECT 1 FROM public.order_items WHERE product_id = OLD.id)
     OR EXISTS (SELECT 1 FROM public.stock_transfer_items WHERE product_id = OLD.id) THEN
    RAISE EXCEPTION 'Impossible de supprimer le produit % car il est référencé dans l''historique. Archivez-le à la place.', OLD.sku;
  END IF;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_products_prevent_delete ON public.products;
CREATE TRIGGER trg_products_prevent_delete
BEFORE DELETE ON public.products
FOR EACH ROW EXECUTE FUNCTION public.prevent_referenced_product_delete();

-- Synchronisation automatique des alertes de stock bas sans doublon
CREATE OR REPLACE FUNCTION public.sync_stock_alert_from_level()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_level alert_level;
BEGIN
  IF NEW.available_qty <= NEW.low_stock_threshold THEN
    IF NEW.available_qty = 0 OR NEW.available_qty <= GREATEST(1, floor(NEW.low_stock_threshold * 0.3)::integer) THEN
      v_level := 'critical';
    ELSE
      v_level := 'warning';
    END IF;

    INSERT INTO public.stock_alerts (
      product_id,
      warehouse_id,
      alert_level,
      status,
      available_qty_snapshot,
      threshold_snapshot,
      triggered_at
    )
    VALUES (
      NEW.product_id,
      NEW.warehouse_id,
      v_level,
      'active',
      NEW.available_qty,
      NEW.low_stock_threshold,
      now()
    )
    ON CONFLICT (product_id, warehouse_id) WHERE status IN ('active', 'acknowledged')
    DO UPDATE SET
      alert_level = EXCLUDED.alert_level,
      available_qty_snapshot = EXCLUDED.available_qty_snapshot,
      threshold_snapshot = EXCLUDED.threshold_snapshot,
      updated_at = now();
  ELSE
    UPDATE public.stock_alerts
    SET
      status = 'resolved',
      resolved_at = now(),
      available_qty_snapshot = NEW.available_qty,
      threshold_snapshot = NEW.low_stock_threshold,
      updated_at = now()
    WHERE product_id = NEW.product_id
      AND warehouse_id = NEW.warehouse_id
      AND status IN ('active', 'acknowledged');
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_stock_alert ON public.stock_levels;
CREATE TRIGGER trg_sync_stock_alert
AFTER INSERT OR UPDATE OF physical_qty, reserved_qty, low_stock_threshold ON public.stock_levels
FOR EACH ROW EXECUTE FUNCTION public.sync_stock_alert_from_level();
