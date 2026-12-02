-- =============================================================================
-- KATIVA OS — Catalogue complet KATIVA & Données de démonstration (Seed SQL)
-- =============================================================================

-- 1. Entrepôts
INSERT INTO public.warehouses (id, code, name, type, city, address) VALUES
  ('11111111-1111-4111-8111-111111111101', 'DEP-MAIN', 'Dépôt principal', 'main', 'Casablanca', 'Zone Industrielle Sidi Bernoussi, Lot 18 (Fictif)'),
  ('11111111-1111-4111-8111-111111111102', 'COM-A', 'Commercial A', 'commercial', 'Rabat', 'Agdal, Avenue Fal Ould Oumeir — Zone Nord (Fictif)'),
  ('11111111-1111-4111-8111-111111111103', 'COM-B', 'Commercial B', 'commercial', 'Marrakech', 'Guéliz, Rue de la Liberté — Zone Sud (Fictif)')
ON CONFLICT (code) DO NOTHING;

-- 2. Catégories produits (11 gammes)
INSERT INTO public.product_categories (id, name, slug, description, sort_order) VALUES
  ('22222222-2222-4222-8222-222222222201', 'Macadamia', 'macadamia', 'Gamme Macadamia (Shampoo, Conditioner, Deep Traitement, Oil)', 1),
  ('22222222-2222-4222-8222-222222222202', 'Argan Oil', 'argan-oil', 'Gamme Argan Oil (Shampoo, Conditioner, Deep Traitement, Oil)', 2),
  ('22222222-2222-4222-8222-222222222203', 'Keratina', 'keratina', 'Gamme Keratina (Shampoo, Conditioner, Deep Traitement, Oil)', 3),
  ('22222222-2222-4222-8222-222222222206', 'Coconut', 'coconut', 'Gamme Coconut (Shampoo, Conditioner, Deep Traitement, Oil, Serum-Cream)', 4),
  ('22222222-2222-4222-8222-222222222207', 'Colageno', 'colageno', 'Gamme Colageno (Shampoo, Conditioner, Deep Traitement, Oil)', 5),
  ('22222222-2222-4222-8222-222222222204', 'Hyaluronic', 'hyaluronic', 'Gamme Hyaluronic (Shampoo, Conditioner, Deep Traitement)', 6),
  ('22222222-2222-4222-8222-222222222208', 'Post Alisado', 'post-alisado', 'Gamme Post Alisado 250 ml', 7),
  ('22222222-2222-4222-8222-222222222209', 'Lissage', 'lissage', 'Kits de lissage brésilien & express', 8),
  ('22222222-2222-4222-8222-222222222210', 'Happy Anne', 'happy-anne', 'Gammes Happy Anne (SUPER, EXTRA, LISO, DETOX, BLUE PLEX)', 9),
  ('22222222-2222-4222-8222-222222222211', 'Color Therapy', 'color-therapy', 'Gamme Color Therapy 250 ml', 10),
  ('22222222-2222-4222-8222-222222222205', 'Packs & Coffrets', 'packs-coffrets', 'Bundles pré-assemblés en stock autonome', 11)
ON CONFLICT (slug) DO NOTHING;

-- 3. Produits (78 références KATIVA — prix indicatifs modifiables depuis l'admin)
INSERT INTO public.products (id, sku, name, slug, category_id, format_volume, product_type, description, selling_price_mad, status, image_url) VALUES
  -- Macadamia (8)
  ('33333333-3333-4333-8333-333333333303', 'KAT-MAC-DE-300', 'Deep Hydration Treatment', 'deep-hydration-treatment-300-ml', '22222222-2222-4222-8222-222222222201', '300 ml', 'individual', 'Deep Traitement Macadamia 300 ml', 110.00, 'active', '/products/deep-hydration.svg'),
  ('33333333-3333-4333-8333-333333330100', 'KAT-MAC-OI-60', 'OIL Macadamia', 'oil-macadamia-60-ml', '22222222-2222-4222-8222-222222222201', '60 ml', 'individual', 'OIL Macadamia 60 ml', 120.00, 'active', '/products/cat-macadamia.svg'),
  ('33333333-3333-4333-8333-333333333301', 'KAT-MAC-SH-355', 'Shampooing Macadamia', 'shampooing-macadamia-355-ml', '22222222-2222-4222-8222-222222222201', '355 ml', 'individual', 'Shampoo Macadamia 355 ml', 80.00, 'active', '/products/macadamia-shampoo.svg'),
  ('33333333-3333-4333-8333-333333330101', 'KAT-MAC-SH-500', 'Shampoo Macadamia', 'shampoo-macadamia-500-ml', '22222222-2222-4222-8222-222222222201', '500 ml', 'individual', 'Shampoo Macadamia 500 ml', 110.00, 'active', '/products/cat-macadamia.svg'),
  ('33333333-3333-4333-8333-333333330102', 'KAT-MAC-SH-1000', 'Shampoo Macadamia', 'shampoo-macadamia-1000-ml', '22222222-2222-4222-8222-222222222201', '1000 ml', 'individual', 'Shampoo Macadamia 1000 ml', 175.00, 'active', '/products/cat-macadamia.svg'),
  ('33333333-3333-4333-8333-333333333302', 'KAT-MAC-CO-355', 'Après-shampooing Macadamia', 'apres-shampooing-macadamia-355-ml', '22222222-2222-4222-8222-222222222201', '355 ml', 'individual', 'Conditioner Macadamia 355 ml', 80.00, 'active', '/products/macadamia-conditioner.svg'),
  ('33333333-3333-4333-8333-333333330103', 'KAT-MAC-CO-500', 'Conditioner Macadamia', 'conditioner-macadamia-500-ml', '22222222-2222-4222-8222-222222222201', '500 ml', 'individual', 'Conditioner Macadamia 500 ml', 110.00, 'active', '/products/cat-macadamia.svg'),
  ('33333333-3333-4333-8333-333333330104', 'KAT-MAC-CO-1000', 'Conditioner Macadamia', 'conditioner-macadamia-1000-ml', '22222222-2222-4222-8222-222222222201', '1000 ml', 'individual', 'Conditioner Macadamia 1000 ml', 175.00, 'active', '/products/cat-macadamia.svg'),

  -- Argan Oil (12)
  ('33333333-3333-4333-8333-333333330105', 'KAT-ARG-DE-300', 'Deep Traitement Argan Oil', 'deep-traitement-argan-oil-300-ml', '22222222-2222-4222-8222-222222222202', '300 ml', 'individual', 'Deep Traitement Argan Oil 300 ml', 110.00, 'active', '/products/cat-argan.svg'),
  ('33333333-3333-4333-8333-333333333304', 'KAT-ARG-OI-60', 'Huile Argan Oil', 'huile-argan-oil-60-ml', '22222222-2222-4222-8222-222222222202', '60 ml', 'individual', 'OIL Argan Oil 60 ml', 120.00, 'active', '/products/argan-oil.svg'),
  ('33333333-3333-4333-8333-333333330106', 'KAT-ARG-SH-250', 'Shampoo Argan Oil', 'shampoo-argan-oil-250-ml', '22222222-2222-4222-8222-222222222202', '250 ml', 'individual', 'Shampoo Argan Oil 250 ml', 65.00, 'active', '/products/cat-argan.svg'),
  ('33333333-3333-4333-8333-333333330107', 'KAT-ARG-SH-355', 'Shampoo Argan Oil', 'shampoo-argan-oil-355-ml', '22222222-2222-4222-8222-222222222202', '355 ml', 'individual', 'Shampoo Argan Oil 355 ml', 80.00, 'active', '/products/cat-argan.svg'),
  ('33333333-3333-4333-8333-333333330108', 'KAT-ARG-SH-500', 'Shampoo Argan Oil', 'shampoo-argan-oil-500-ml', '22222222-2222-4222-8222-222222222202', '500 ml', 'individual', 'Shampoo Argan Oil 500 ml', 110.00, 'active', '/products/cat-argan.svg'),
  ('33333333-3333-4333-8333-333333330109', 'KAT-ARG-SH-550', 'Shampoo Argan Oil', 'shampoo-argan-oil-550-ml', '22222222-2222-4222-8222-222222222202', '550 ml', 'individual', 'Shampoo Argan Oil 550 ml', 120.00, 'active', '/products/cat-argan.svg'),
  ('33333333-3333-4333-8333-333333330110', 'KAT-ARG-SH-1000', 'Shampoo Argan Oil', 'shampoo-argan-oil-1000-ml', '22222222-2222-4222-8222-222222222202', '1000 ml', 'individual', 'Shampoo Argan Oil 1000 ml', 175.00, 'active', '/products/cat-argan.svg'),
  ('33333333-3333-4333-8333-333333330111', 'KAT-ARG-CO-250', 'Conditioner Argan Oil', 'conditioner-argan-oil-250-ml', '22222222-2222-4222-8222-222222222202', '250 ml', 'individual', 'Conditioner Argan Oil 250 ml', 65.00, 'active', '/products/cat-argan.svg'),
  ('33333333-3333-4333-8333-333333330112', 'KAT-ARG-CO-355', 'Conditioner Argan Oil', 'conditioner-argan-oil-355-ml', '22222222-2222-4222-8222-222222222202', '355 ml', 'individual', 'Conditioner Argan Oil 355 ml', 80.00, 'active', '/products/cat-argan.svg'),
  ('33333333-3333-4333-8333-333333330113', 'KAT-ARG-CO-500', 'Conditioner Argan Oil', 'conditioner-argan-oil-500-ml', '22222222-2222-4222-8222-222222222202', '500 ml', 'individual', 'Conditioner Argan Oil 500 ml', 110.00, 'active', '/products/cat-argan.svg'),
  ('33333333-3333-4333-8333-333333330114', 'KAT-ARG-CO-550', 'Conditioner Argan Oil', 'conditioner-argan-oil-550-ml', '22222222-2222-4222-8222-222222222202', '550 ml', 'individual', 'Conditioner Argan Oil 550 ml', 120.00, 'active', '/products/cat-argan.svg'),
  ('33333333-3333-4333-8333-333333330115', 'KAT-ARG-CO-1000', 'Conditioner Argan Oil', 'conditioner-argan-oil-1000-ml', '22222222-2222-4222-8222-222222222202', '1000 ml', 'individual', 'Conditioner Argan Oil 1000 ml', 175.00, 'active', '/products/cat-argan.svg'),

  -- Keratina (12)
  ('33333333-3333-4333-8333-333333330116', 'KAT-KER-DE-300', 'Deep Traitement Keratina', 'deep-traitement-keratina-300-ml', '22222222-2222-4222-8222-222222222203', '300 ml', 'individual', 'Deep Traitement Keratina 300 ml', 110.00, 'active', '/products/cat-keratina.svg'),
  ('33333333-3333-4333-8333-333333330117', 'KAT-KER-OI-60', 'OIL Keratina', 'oil-keratina-60-ml', '22222222-2222-4222-8222-222222222203', '60 ml', 'individual', 'OIL Keratina 60 ml', 120.00, 'active', '/products/cat-keratina.svg'),
  ('33333333-3333-4333-8333-333333330118', 'KAT-KER-SH-250', 'Shampoo Keratina', 'shampoo-keratina-250-ml', '22222222-2222-4222-8222-222222222203', '250 ml', 'individual', 'Shampoo Keratina 250 ml', 65.00, 'active', '/products/cat-keratina.svg'),
  ('33333333-3333-4333-8333-333333333306', 'KAT-KER-SH-355', 'Shampooing Keratina', 'shampooing-keratina-355-ml', '22222222-2222-4222-8222-222222222203', '355 ml', 'individual', 'Shampoo Keratina 355 ml', 80.00, 'active', '/products/keratina-shampoo.svg'),
  ('33333333-3333-4333-8333-333333330119', 'KAT-KER-SH-500', 'Shampoo Keratina', 'shampoo-keratina-500-ml', '22222222-2222-4222-8222-222222222203', '500 ml', 'individual', 'Shampoo Keratina 500 ml', 110.00, 'active', '/products/cat-keratina.svg'),
  ('33333333-3333-4333-8333-333333330120', 'KAT-KER-SH-550', 'Shampoo Keratina', 'shampoo-keratina-550-ml', '22222222-2222-4222-8222-222222222203', '550 ml', 'individual', 'Shampoo Keratina 550 ml', 120.00, 'active', '/products/cat-keratina.svg'),
  ('33333333-3333-4333-8333-333333330121', 'KAT-KER-SH-1000', 'Shampoo Keratina', 'shampoo-keratina-1000-ml', '22222222-2222-4222-8222-222222222203', '1000 ml', 'individual', 'Shampoo Keratina 1000 ml', 175.00, 'active', '/products/cat-keratina.svg'),
  ('33333333-3333-4333-8333-333333330122', 'KAT-KER-CO-250', 'Conditioner Keratina', 'conditioner-keratina-250-ml', '22222222-2222-4222-8222-222222222203', '250 ml', 'individual', 'Conditioner Keratina 250 ml', 65.00, 'active', '/products/cat-keratina.svg'),
  ('33333333-3333-4333-8333-333333330123', 'KAT-KER-CO-355', 'Conditioner Keratina', 'conditioner-keratina-355-ml', '22222222-2222-4222-8222-222222222203', '355 ml', 'individual', 'Conditioner Keratina 355 ml', 80.00, 'active', '/products/cat-keratina.svg'),
  ('33333333-3333-4333-8333-333333330124', 'KAT-KER-CO-500', 'Conditioner Keratina', 'conditioner-keratina-500-ml', '22222222-2222-4222-8222-222222222203', '500 ml', 'individual', 'Conditioner Keratina 500 ml', 110.00, 'active', '/products/cat-keratina.svg'),
  ('33333333-3333-4333-8333-333333330125', 'KAT-KER-CO-550', 'Conditioner Keratina', 'conditioner-keratina-550-ml', '22222222-2222-4222-8222-222222222203', '550 ml', 'individual', 'Conditioner Keratina 550 ml', 120.00, 'active', '/products/cat-keratina.svg'),
  ('33333333-3333-4333-8333-333333330126', 'KAT-KER-CO-1000', 'Conditioner Keratina', 'conditioner-keratina-1000-ml', '22222222-2222-4222-8222-222222222203', '1000 ml', 'individual', 'Conditioner Keratina 1000 ml', 175.00, 'active', '/products/cat-keratina.svg'),

  -- Coconut (13)
  ('33333333-3333-4333-8333-333333330127', 'KAT-COC-DE-300', 'Deep Traitement Coconut', 'deep-traitement-coconut-300-ml', '22222222-2222-4222-8222-222222222206', '300 ml', 'individual', 'Deep Traitement Coconut 300 ml', 110.00, 'active', '/products/cat-coconut.svg'),
  ('33333333-3333-4333-8333-333333330128', 'KAT-COC-OI-60', 'OIL Coconut', 'oil-coconut-60-ml', '22222222-2222-4222-8222-222222222206', '60 ml', 'individual', 'OIL Coconut 60 ml', 120.00, 'active', '/products/cat-coconut.svg'),
  ('33333333-3333-4333-8333-333333330129', 'KAT-COC-SC-200', 'Serum-Cream Coconut', 'serum-cream-coconut-200-ml', '22222222-2222-4222-8222-222222222206', '200 ml', 'individual', 'Serum-Cream Coconut 200 ml', 95.00, 'active', '/products/cat-coconut.svg'),
  ('33333333-3333-4333-8333-333333330130', 'KAT-COC-SH-250', 'Shampoo Coconut', 'shampoo-coconut-250-ml', '22222222-2222-4222-8222-222222222206', '250 ml', 'individual', 'Shampoo Coconut 250 ml', 65.00, 'active', '/products/cat-coconut.svg'),
  ('33333333-3333-4333-8333-333333330131', 'KAT-COC-SH-355', 'Shampoo Coconut', 'shampoo-coconut-355-ml', '22222222-2222-4222-8222-222222222206', '355 ml', 'individual', 'Shampoo Coconut 355 ml', 80.00, 'active', '/products/cat-coconut.svg'),
  ('33333333-3333-4333-8333-333333330132', 'KAT-COC-SH-500', 'Shampoo Coconut', 'shampoo-coconut-500-ml', '22222222-2222-4222-8222-222222222206', '500 ml', 'individual', 'Shampoo Coconut 500 ml', 110.00, 'active', '/products/cat-coconut.svg'),
  ('33333333-3333-4333-8333-333333330133', 'KAT-COC-SH-550', 'Shampoo Coconut', 'shampoo-coconut-550-ml', '22222222-2222-4222-8222-222222222206', '550 ml', 'individual', 'Shampoo Coconut 550 ml', 120.00, 'active', '/products/cat-coconut.svg'),
  ('33333333-3333-4333-8333-333333330134', 'KAT-COC-SH-1000', 'Shampoo Coconut', 'shampoo-coconut-1000-ml', '22222222-2222-4222-8222-222222222206', '1000 ml', 'individual', 'Shampoo Coconut 1000 ml', 175.00, 'active', '/products/cat-coconut.svg'),
  ('33333333-3333-4333-8333-333333330135', 'KAT-COC-CO-250', 'Conditioner Coconut', 'conditioner-coconut-250-ml', '22222222-2222-4222-8222-222222222206', '250 ml', 'individual', 'Conditioner Coconut 250 ml', 65.00, 'active', '/products/cat-coconut.svg'),
  ('33333333-3333-4333-8333-333333330136', 'KAT-COC-CO-355', 'Conditioner Coconut', 'conditioner-coconut-355-ml', '22222222-2222-4222-8222-222222222206', '355 ml', 'individual', 'Conditioner Coconut 355 ml', 80.00, 'active', '/products/cat-coconut.svg'),
  ('33333333-3333-4333-8333-333333330137', 'KAT-COC-CO-500', 'Conditioner Coconut', 'conditioner-coconut-500-ml', '22222222-2222-4222-8222-222222222206', '500 ml', 'individual', 'Conditioner Coconut 500 ml', 110.00, 'active', '/products/cat-coconut.svg'),
  ('33333333-3333-4333-8333-333333330138', 'KAT-COC-CO-550', 'Conditioner Coconut', 'conditioner-coconut-550-ml', '22222222-2222-4222-8222-222222222206', '550 ml', 'individual', 'Conditioner Coconut 550 ml', 120.00, 'active', '/products/cat-coconut.svg'),
  ('33333333-3333-4333-8333-333333330139', 'KAT-COC-CO-1000', 'Conditioner Coconut', 'conditioner-coconut-1000-ml', '22222222-2222-4222-8222-222222222206', '1000 ml', 'individual', 'Conditioner Coconut 1000 ml', 175.00, 'active', '/products/cat-coconut.svg'),

  -- Colageno (12)
  ('33333333-3333-4333-8333-333333330140', 'KAT-COL-DE-300', 'Deep Traitement Colageno', 'deep-traitement-colageno-300-ml', '22222222-2222-4222-8222-222222222207', '300 ml', 'individual', 'Deep Traitement Colageno 300 ml', 110.00, 'active', '/products/cat-colageno.svg'),
  ('33333333-3333-4333-8333-333333330141', 'KAT-COL-OI-60', 'OIL Colageno', 'oil-colageno-60-ml', '22222222-2222-4222-8222-222222222207', '60 ml', 'individual', 'OIL Colageno 60 ml', 120.00, 'active', '/products/cat-colageno.svg'),
  ('33333333-3333-4333-8333-333333330142', 'KAT-COL-SH-250', 'Shampoo Colageno', 'shampoo-colageno-250-ml', '22222222-2222-4222-8222-222222222207', '250 ml', 'individual', 'Shampoo Colageno 250 ml', 65.00, 'active', '/products/cat-colageno.svg'),
  ('33333333-3333-4333-8333-333333330143', 'KAT-COL-SH-355', 'Shampoo Colageno', 'shampoo-colageno-355-ml', '22222222-2222-4222-8222-222222222207', '355 ml', 'individual', 'Shampoo Colageno 355 ml', 80.00, 'active', '/products/cat-colageno.svg'),
  ('33333333-3333-4333-8333-333333330144', 'KAT-COL-SH-500', 'Shampoo Colageno', 'shampoo-colageno-500-ml', '22222222-2222-4222-8222-222222222207', '500 ml', 'individual', 'Shampoo Colageno 500 ml', 110.00, 'active', '/products/cat-colageno.svg'),
  ('33333333-3333-4333-8333-333333330145', 'KAT-COL-SH-550', 'Shampoo Colageno', 'shampoo-colageno-550-ml', '22222222-2222-4222-8222-222222222207', '550 ml', 'individual', 'Shampoo Colageno 550 ml', 120.00, 'active', '/products/cat-colageno.svg'),
  ('33333333-3333-4333-8333-333333330146', 'KAT-COL-SH-1000', 'Shampoo Colageno', 'shampoo-colageno-1000-ml', '22222222-2222-4222-8222-222222222207', '1000 ml', 'individual', 'Shampoo Colageno 1000 ml', 175.00, 'active', '/products/cat-colageno.svg'),
  ('33333333-3333-4333-8333-333333330147', 'KAT-COL-CO-250', 'Conditioner Colageno', 'conditioner-colageno-250-ml', '22222222-2222-4222-8222-222222222207', '250 ml', 'individual', 'Conditioner Colageno 250 ml', 65.00, 'active', '/products/cat-colageno.svg'),
  ('33333333-3333-4333-8333-333333330148', 'KAT-COL-CO-355', 'Conditioner Colageno', 'conditioner-colageno-355-ml', '22222222-2222-4222-8222-222222222207', '355 ml', 'individual', 'Conditioner Colageno 355 ml', 80.00, 'active', '/products/cat-colageno.svg'),
  ('33333333-3333-4333-8333-333333330149', 'KAT-COL-CO-500', 'Conditioner Colageno', 'conditioner-colageno-500-ml', '22222222-2222-4222-8222-222222222207', '500 ml', 'individual', 'Conditioner Colageno 500 ml', 110.00, 'active', '/products/cat-colageno.svg'),
  ('33333333-3333-4333-8333-333333330150', 'KAT-COL-CO-550', 'Conditioner Colageno', 'conditioner-colageno-550-ml', '22222222-2222-4222-8222-222222222207', '550 ml', 'individual', 'Conditioner Colageno 550 ml', 120.00, 'active', '/products/cat-colageno.svg'),
  ('33333333-3333-4333-8333-333333330151', 'KAT-COL-CO-1000', 'Conditioner Colageno', 'conditioner-colageno-1000-ml', '22222222-2222-4222-8222-222222222207', '1000 ml', 'individual', 'Conditioner Colageno 1000 ml', 175.00, 'active', '/products/cat-colageno.svg'),

  -- Hyaluronic & Pack Hyaluronic Complet (4)
  ('33333333-3333-4333-8333-333333333308', 'KAT-HYA-DE-300', 'Deep Traitement Hyaluronic', 'deep-traitement-hyaluronic-300-ml', '22222222-2222-4222-8222-222222222204', '300 ml', 'individual', 'Deep Traitement Hyaluronic 300 ml', 135.00, 'active', '/products/hyaluronic-mask.svg'),
  ('33333333-3333-4333-8333-333333333307', 'KAT-HYA-SH-355', 'Shampoo Hyaluronic', 'shampoo-hyaluronic-355-ml', '22222222-2222-4222-8222-222222222204', '355 ml', 'individual', 'Shampoo Hyaluronic 355 ml', 95.00, 'active', '/products/hyaluronic-shampoo.svg'),
  ('33333333-3333-4333-8333-333333333309', 'KAT-HYA-CO-355', 'Conditioner Hyaluronic', 'conditioner-hyaluronic-355-ml', '22222222-2222-4222-8222-222222222204', '355 ml', 'individual', 'Conditioner Hyaluronic 355 ml', 95.00, 'active', '/products/cat-hyaluronic.svg'),
  ('33333333-3333-4333-8333-333333333305', 'KAT-HYA-PK', 'Pack Hyaluronic Complet', 'pack-hyaluronic-complet', '22222222-2222-4222-8222-222222222205', 'Bundle (3 soins)', 'bundle', 'Coffret pré-assemblé SKU indépendant (Shampoo 355ml + Conditioner 355ml + Deep Traitement 300ml Hyaluronic).', 349.00, 'active', '/products/pack-hyaluronic.svg'),

  -- Post Alisado (3)
  ('33333333-3333-4333-8333-333333330152', 'KAT-PAL-DE-250', 'Deep Traitement Post Alisado', 'deep-traitement-post-alisado-250-ml', '22222222-2222-4222-8222-222222222208', '250 ml', 'individual', 'Deep Traitement Post Alisado 250 ml', 65.00, 'active', '/products/cat-post-alisado.svg'),
  ('33333333-3333-4333-8333-333333330153', 'KAT-PAL-SH-250', 'Shampoo Post Alisado', 'shampoo-post-alisado-250-ml', '22222222-2222-4222-8222-222222222208', '250 ml', 'individual', 'Shampoo Post Alisado 250 ml', 65.00, 'active', '/products/cat-post-alisado.svg'),
  ('33333333-3333-4333-8333-333333330154', 'KAT-PAL-CO-250', 'Conditioner Post Alisado', 'conditioner-post-alisado-250-ml', '22222222-2222-4222-8222-222222222208', '250 ml', 'individual', 'Conditioner Post Alisado 250 ml', 65.00, 'active', '/products/cat-post-alisado.svg'),

  -- Lissage (3)
  ('33333333-3333-4333-8333-333333330155', 'KAT-LIS-PRO', 'Professional Alisado Brésilieno', 'professional-alisado-bresilieno', '22222222-2222-4222-8222-222222222209', 'Kit lissage', 'individual', 'Professional Alisado Brésilieno', 180.00, 'active', '/products/cat-lissage.svg'),
  ('33333333-3333-4333-8333-333333330156', 'KAT-LIS-EXP', 'Keratin Alisado Brésilien Express', 'keratin-alisado-bresilien-express', '22222222-2222-4222-8222-222222222209', 'Kit express', 'individual', 'Keratin Alisado Brésilien Express', 150.00, 'active', '/products/cat-lissage.svg'),
  ('33333333-3333-4333-8333-333333330157', 'KAT-LIS-HAP', 'Super Alisado Happy Anne', 'super-alisado-happy-anne', '22222222-2222-4222-8222-222222222209', 'Kit lissage', 'individual', 'Super Alisado Happy Anne', 180.00, 'active', '/products/cat-lissage.svg'),

  -- Happy Anne (10)
  ('33333333-3333-4333-8333-333333330158', 'KAT-HAN-SUP-SH-340', 'Happy Anne SUPER — Shampoo', 'happy-anne-super-shampoo-340-ml', '22222222-2222-4222-8222-222222222210', '340 ml', 'individual', 'Happy Anne SUPER Shampoo 340 ml', 75.00, 'active', '/products/cat-happy-anne.svg'),
  ('33333333-3333-4333-8333-333333330159', 'KAT-HAN-SUP-CO-340', 'Happy Anne SUPER — Conditioner', 'happy-anne-super-conditioner-340-ml', '22222222-2222-4222-8222-222222222210', '340 ml', 'individual', 'Happy Anne SUPER Conditioner 340 ml', 75.00, 'active', '/products/cat-happy-anne.svg'),
  ('33333333-3333-4333-8333-333333330160', 'KAT-HAN-EXT-SH-340', 'Happy Anne EXTRA — Shampoo', 'happy-anne-extra-shampoo-340-ml', '22222222-2222-4222-8222-222222222210', '340 ml', 'individual', 'Happy Anne EXTRA Shampoo 340 ml', 75.00, 'active', '/products/cat-happy-anne.svg'),
  ('33333333-3333-4333-8333-333333330161', 'KAT-HAN-EXT-CO-340', 'Happy Anne EXTRA — Conditioner', 'happy-anne-extra-conditioner-340-ml', '22222222-2222-4222-8222-222222222210', '340 ml', 'individual', 'Happy Anne EXTRA Conditioner 340 ml', 75.00, 'active', '/products/cat-happy-anne.svg'),
  ('33333333-3333-4333-8333-333333330162', 'KAT-HAN-LIS-SH-340', 'Happy Anne LISO — Shampoo', 'happy-anne-liso-shampoo-340-ml', '22222222-2222-4222-8222-222222222210', '340 ml', 'individual', 'Happy Anne LISO Shampoo 340 ml', 75.00, 'active', '/products/cat-happy-anne.svg'),
  ('33333333-3333-4333-8333-333333330163', 'KAT-HAN-LIS-CO-340', 'Happy Anne LISO — Conditioner', 'happy-anne-liso-conditioner-340-ml', '22222222-2222-4222-8222-222222222210', '340 ml', 'individual', 'Happy Anne LISO Conditioner 340 ml', 75.00, 'active', '/products/cat-happy-anne.svg'),
  ('33333333-3333-4333-8333-333333330164', 'KAT-HAN-DET-SH-340', 'Happy Anne DETOX — Shampoo', 'happy-anne-detox-shampoo-340-ml', '22222222-2222-4222-8222-222222222210', '340 ml', 'individual', 'Happy Anne DETOX Shampoo 340 ml', 75.00, 'active', '/products/cat-happy-anne.svg'),
  ('33333333-3333-4333-8333-333333330165', 'KAT-HAN-DET-CO-340', 'Happy Anne DETOX — Conditioner', 'happy-anne-detox-conditioner-340-ml', '22222222-2222-4222-8222-222222222210', '340 ml', 'individual', 'Happy Anne DETOX Conditioner 340 ml', 75.00, 'active', '/products/cat-happy-anne.svg'),
  ('33333333-3333-4333-8333-333333330166', 'KAT-HAN-BLU-SH-340', 'Happy Anne BLUE PLEX — Shampoo', 'happy-anne-blue-plex-shampoo-340-ml', '22222222-2222-4222-8222-222222222210', '340 ml', 'individual', 'Happy Anne BLUE PLEX Shampoo 340 ml', 75.00, 'active', '/products/cat-happy-anne.svg'),
  ('33333333-3333-4333-8333-333333330167', 'KAT-HAN-BLU-CO-340', 'Happy Anne BLUE PLEX — Conditioner', 'happy-anne-blue-plex-conditioner-340-ml', '22222222-2222-4222-8222-222222222210', '340 ml', 'individual', 'Happy Anne BLUE PLEX Conditioner 340 ml', 75.00, 'active', '/products/cat-happy-anne.svg'),

  -- Color Therapy (2)
  ('33333333-3333-4333-8333-333333330168', 'KAT-COLT-SH-250', 'Color Therapy — Shampoo', 'color-therapy-shampoo-250-ml', '22222222-2222-4222-8222-222222222211', '250 ml', 'individual', 'Color Therapy Shampoo 250 ml', 65.00, 'active', '/products/cat-color-therapy.svg'),
  ('33333333-3333-4333-8333-333333330169', 'KAT-COLT-CO-250', 'Color Therapy — Conditioner', 'color-therapy-conditioner-250-ml', '22222222-2222-4222-8222-222222222211', '250 ml', 'individual', 'Color Therapy Conditioner 250 ml', 65.00, 'active', '/products/cat-color-therapy.svg')
ON CONFLICT (sku) DO NOTHING;

-- 4. Composition du Pack Hyaluronic Complet
INSERT INTO public.bundle_components (bundle_product_id, component_product_id, quantity) VALUES
  ('33333333-3333-4333-8333-333333333305', '33333333-3333-4333-8333-333333333307', 1),
  ('33333333-3333-4333-8333-333333333305', '33333333-3333-4333-8333-333333333309', 1),
  ('33333333-3333-4333-8333-333333333305', '33333333-3333-4333-8333-333333333308', 1)
ON CONFLICT (bundle_product_id, component_product_id) DO NOTHING;

-- 5. Niveaux de stock de démonstration initiaux
INSERT INTO public.stock_levels (product_id, warehouse_id, physical_qty, reserved_qty, in_transit_qty, damaged_quarantine_qty, low_stock_threshold) VALUES
  ('33333333-3333-4333-8333-333333333301', '11111111-1111-4111-8111-111111111101', 240, 20, 0, 3, 40),
  ('33333333-3333-4333-8333-333333333302', '11111111-1111-4111-8111-111111111101', 185, 12, 0, 1, 35),
  ('33333333-3333-4333-8333-333333333303', '11111111-1111-4111-8111-111111111101', 96, 8, 0, 0, 25),
  ('33333333-3333-4333-8333-333333333304', '11111111-1111-4111-8111-111111111101', 28, 6, 0, 2, 30),
  ('33333333-3333-4333-8333-333333333305', '11111111-1111-4111-8111-111111111101', 54, 4, 0, 0, 15),
  ('33333333-3333-4333-8333-333333333306', '11111111-1111-4111-8111-111111111101', 160, 15, 0, 0, 30),
  ('33333333-3333-4333-8333-333333333307', '11111111-1111-4111-8111-111111111101', 90, 0, 0, 0, 20),
  ('33333333-3333-4333-8333-333333333308', '11111111-1111-4111-8111-111111111101', 84, 0, 0, 0, 20),
  ('33333333-3333-4333-8333-333333333309', '11111111-1111-4111-8111-111111111101', 76, 0, 0, 0, 20),

  ('33333333-3333-4333-8333-333333333301', '11111111-1111-4111-8111-111111111102', 42, 6, 15, 0, 15),
  ('33333333-3333-4333-8333-333333333302', '11111111-1111-4111-8111-111111111102', 14, 4, 0, 1, 15),
  ('33333333-3333-4333-8333-333333333303', '11111111-1111-4111-8111-111111111102', 22, 2, 0, 0, 10),
  ('33333333-3333-4333-8333-333333333304', '11111111-1111-4111-8111-111111111102', 5, 3, 12, 0, 10),
  ('33333333-3333-4333-8333-333333333305', '11111111-1111-4111-8111-111111111102', 11, 2, 5, 0, 6),
  ('33333333-3333-4333-8333-333333333306', '11111111-1111-4111-8111-111111111102', 36, 4, 0, 0, 12),

  ('33333333-3333-4333-8333-333333333301', '11111111-1111-4111-8111-111111111103', 31, 5, 0, 0, 12),
  ('33333333-3333-4333-8333-333333333302', '11111111-1111-4111-8111-111111111103', 28, 3, 0, 0, 12),
  ('33333333-3333-4333-8333-333333333303', '11111111-1111-4111-8111-111111111103', 4, 4, 10, 0, 10),
  ('33333333-3333-4333-8333-333333333304', '11111111-1111-4111-8111-111111111103', 19, 1, 0, 0, 8),
  ('33333333-3333-4333-8333-333333333305', '11111111-1111-4111-8111-111111111103', 6, 1, 0, 0, 6),
  ('33333333-3333-4333-8333-333333333306', '11111111-1111-4111-8111-111111111103', 25, 2, 0, 0, 10)
ON CONFLICT (product_id, warehouse_id) DO NOTHING;
