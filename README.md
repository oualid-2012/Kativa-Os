# KATIVA OS — Module Administration & Gestion des Stocks

Plateforme interne de gestion d'inventaire multi-entrepôts, catalogue produits, packs pré-assemblés, mouvements immuables, alertes de seuil et transferts pour **KATIVA Maroc** (Langue : Français • Devise : MAD / DH).

---

## Architecture & Technologies

- **Framework** : Next.js 16 (App Router, Server Components, Server Actions, Cache Components)
- **Langage** : TypeScript strict (`tsc --noEmit`) + validation serveur **Zod**
- **Interface** : Tailwind CSS v4 + composants **shadcn/ui** (Radix UI + Lucide Icons), palette émeraude KATIVA (`#173B32`, `#237A57`, `#F5F7F6`, `#FFFFFF`)
- **Base de données & Temps réel** : Supabase PostgreSQL, Row Level Security (RLS), fonctions RPC transactionnelles atomiques, Supabase Auth & Supabase Realtime
- **Mode Démo autonome** : Activé automatiquement si les variables Supabase ne sont pas configurées (données fictives en mémoire avec mutex transactionnel anti-concurrence et sélecteur de rôle de démonstration)

---

## Écrans implémentés

1. **`/` — Tableau de bord** : KPIs temps réel (physique, réservé, disponible, en transit, produits actifs, alertes), répartition par entrepôt, mouvements récents, produits à réapprovisionner, filtres `7 / 30 / 90 jours`, actions rapides.
2. **`/produits` — Catalogue produits** : Recherche, filtres (catégorie, type individuel/bundle, statut, entrepôt), pagination, création/édition admin, archivage sécurisé (aucune suppression de produit référencé).
3. **`/produits/fiches` & `/produits/[id]` — Fiches produits** : Onglets *Vue d'ensemble*, *Stock par entrepôt* (avec édition des seuils bas), *Historique*, *Composition du pack* (avec assemblage atomique), prix d'achat réservé aux administrateurs.
4. **`/entrepots` — Stock par entrepôt** : Vue par produit et entrepôt (`Disponible = Physique - Réservé`), en transit et quarantaine séparés, filtres dynamiques (`Dépôt principal`, `Commercial A`, `Commercial B` + extensible).
5. **`/entrees` — Entrées de stock** : Réceptions fournisseur, retours clients contrôlés, ajustements, option quarantaine pour produits ouverts/endommagés, récapitulatif avant confirmation.
6. **`/sorties` — Sorties de stock** : Validation atomique anti-négatif, protection du stock réservé, blocage des sorties de type transfert vers le workflow dédié.
7. **`/mouvements` — Historique des mouvements** : Journal immuable filtrable (dates, produit, entrepôt, type, utilisateur), détail complet, contre-passation (*reversal*) admin sans modification ni suppression d'origine.
8. **`/alertes` — Alertes de stock** : Alertes critiques/attention sans doublon actif par `(produit, entrepôt)`, acquittement et création directe de demande de transfert.
9. **`/transferts` — Transferts & Commandes** : Cycle complet `Demandé → Approuvé → Préparation → Expédié / En transit → Reçu` avec contrôle d'écart à la réception ; onglet *Commandes & Retours* pour tester la réservation, livraison, annulation, prix figés et isolement par entrepôt commercial.

---

## Configuration & Variables d'environnement

Copiez `.env.example` vers `.env.local` :

```bash
cp .env.example .env.local
```

Variables disponibles :

```env
NEXT_PUBLIC_SUPABASE_URL=https://votre-projet.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=votre-cle-anon
SUPABASE_SERVICE_ROLE_KEY=votre-cle-service-role-serveur-uniquement
NEXT_PUBLIC_KATIVA_DEMO_MODE=false
```

> **Sécurité** : Ne préfixez jamais `SUPABASE_SERVICE_ROLE_KEY` avec `NEXT_PUBLIC_` et ne l'exposez jamais côté navigateur. En l'absence de configuration Supabase valide, l'application bascule automatiquement en **Mode Démo** avec un bandeau explicite signalant les données fictives.

---

## Migrations SQL & Données de démonstration (Supabase)

Exécutez les fichiers suivants dans l'ordre via **Supabase SQL Editor** ou `supabase db push` :

1. [`supabase/migrations/0001_kativa_inventory_schema.sql`](supabase/migrations/0001_kativa_inventory_schema.sql) — Tables normalisées, contraintes d'intégrité, index, triggers d'immuabilité et génération automatique des alertes.
2. [`supabase/migrations/0002_kativa_rls_and_rpcs.sql`](supabase/migrations/0002_kativa_rls_and_rpcs.sql) — Politiques RLS par rôle (`admin`, `warehouse`, `commercial`), table `product_costs` réservée admin, fonctions RPC atomiques avec verrouillage `FOR UPDATE` et publication Supabase Realtime.
3. [`supabase/seed.sql`](supabase/seed.sql) *(optionnel)* — Jeu de données fictives de démonstration (entrepôts `Dépôt principal`, `Commercial A`, `Commercial B` et les 9 références KATIVA).

---

## Rôles & Permissions (RBAC / RLS)

| Rôle | Visibilité | Droits principaux |
| --- | --- | --- |
| `admin` | Globale (tous entrepôts, coûts d'achat) | Création/édition/archivage produits, seuils, approbation transferts, contre-passation mouvements |
| `warehouse` | Entrepôts assignés (`warehouse_members`) | Entrées, sorties, assemblage packs, préparation et expédition de transferts, seuils (sans prix d'achat) |
| `commercial` | Son propre entrepôt commercial uniquement | Ventes/réservations depuis son entrepôt, confirmation de réception des transferts, retours sur ses commandes |

---

## Commandes de développement & vérification

```bash
# Installer les dépendances
npm install

# Lancer le serveur de développement
npm run dev

# Exécuter les tests unitaires, règles métier & concurrence
npm test

# Vérifier les types TypeScript (inclut next typegen)
npm run typecheck

# Vérifier ESLint
npm run lint

# Construire le bundle de production
npm run build
```
