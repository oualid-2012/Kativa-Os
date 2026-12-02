"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpFromLine,
  Boxes,
  FileSpreadsheet,
  History,
  LayoutDashboard,
  Menu,
  Package,
  RefreshCw,
  ShieldCheck,
  Warehouse,
  X,
} from "lucide-react";
import { cn, ROLE_LABELS } from "@/lib/utils";
import type { SessionUser } from "@/types/inventory";
import { resetDemoDataAction, switchDemoPersonaAction } from "@/app/actions/inventory";
import { RealtimeListener } from "./realtime-listener";

interface NavItem {
  href: string;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  badgeCount?: number;
  matchPrefix?: string;
}

function NavItemsList({
  navItems,
  onNavigate,
}: {
  navItems: NavItem[];
  onNavigate?: () => void;
}) {
  const pathname = usePathname();

  function isActiveLink(item: NavItem) {
    if (item.href === "/") return pathname === "/";
    if (item.href === "/produits") return pathname === "/produits";
    if (item.matchPrefix) {
      return pathname.startsWith(item.matchPrefix);
    }
    return pathname === item.href || pathname.startsWith(`${item.href}/`);
  }

  return (
    <>
      {navItems.map((item) => {
        const Icon = item.icon;
        const active = isActiveLink(item);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            className={cn(
              "flex items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors",
              active
                ? "bg-[#237A57] text-white shadow-xs"
                : "text-[#D4E6DF] hover:bg-white/10 hover:text-white"
            )}
          >
            <span className="flex items-center gap-3 min-w-0">
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </span>
            {typeof item.badgeCount === "number" && item.badgeCount > 0 ? (
              <span
                className={cn(
                  "inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold tabular-nums",
                  active ? "bg-white text-[#173B32]" : "bg-[#DC2626] text-white"
                )}
              >
                {item.badgeCount}
              </span>
            ) : null}
          </Link>
        );
      })}
    </>
  );
}

function MobileBottomNavLinks({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  function isActiveLink(item: NavItem) {
    if (item.href === "/") return pathname === "/";
    if (item.href === "/produits") return pathname === "/produits";
    if (item.matchPrefix) return pathname.startsWith(item.matchPrefix);
    return pathname === item.href || pathname.startsWith(`${item.href}/`);
  }

  return (
    <>
      {items.map((item) => {
        const Icon = item.icon;
        const active = isActiveLink(item);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium",
              active ? "text-[#237A57]" : "text-[#52635D]"
            )}
          >
            <Icon className="h-4.5 w-4.5" />
            <span className="truncate max-w-[64px]">{item.shortLabel}</span>
            {typeof item.badgeCount === "number" && item.badgeCount > 0 ? (
              <span className="absolute top-1.5 right-3 h-4 min-w-4 rounded-full bg-[#DC2626] px-1 text-[9px] font-bold text-white flex items-center justify-center">
                {item.badgeCount}
              </span>
            ) : null}
          </Link>
        );
      })}
    </>
  );
}

export function AppShell({
  user,
  activeAlertsCount,
  children,
}: {
  user: SessionUser;
  activeAlertsCount: number;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [mobileDrawerOpen, setMobileDrawerOpen] = React.useState(false);
  const [switching, startTransition] = React.useTransition();

  const navItems: NavItem[] = [
    {
      href: "/",
      label: "Tableau de bord",
      shortLabel: "Accueil",
      icon: LayoutDashboard,
    },
    {
      href: "/produits",
      label: "Catalogue produits",
      shortLabel: "Catalogue",
      icon: Package,
    },
    {
      href: "/produits/fiches",
      label: "Fiches produits",
      shortLabel: "Fiches",
      icon: FileSpreadsheet,
      matchPrefix: "/produits/",
    },
    {
      href: "/entrepots",
      label: "Stock par entrepôt",
      shortLabel: "Entrepôts",
      icon: Warehouse,
    },
    {
      href: "/entrees",
      label: "Entrées de stock",
      shortLabel: "Entrées",
      icon: ArrowDownToLine,
    },
    {
      href: "/sorties",
      label: "Sorties de stock",
      shortLabel: "Sorties",
      icon: ArrowUpFromLine,
    },
    {
      href: "/mouvements",
      label: "Historique des mouvements",
      shortLabel: "Historique",
      icon: History,
    },
    {
      href: "/alertes",
      label: "Alertes de stock",
      shortLabel: "Alertes",
      icon: AlertTriangle,
      badgeCount: activeAlertsCount,
    },
    {
      href: "/transferts",
      label: "Transferts",
      shortLabel: "Transferts",
      icon: ArrowLeftRight,
    },
  ];

  const mobileBottomItems = [navItems[0], navItems[1], navItems[3], navItems[4], navItems[7]];

  function handleDemoPersonaChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const val = e.target.value;
    startTransition(async () => {
      await switchDemoPersonaAction(val);
      router.refresh();
    });
  }

  function handleResetDemo() {
    startTransition(async () => {
      await resetDemoDataAction();
      router.refresh();
    });
  }

  const currentPersonaKey =
    user.id.endsWith("0001")
      ? "admin"
      : user.id.endsWith("0002")
      ? "warehouse"
      : user.id.endsWith("0003")
      ? "commercialA"
      : "commercialB";

  const SidebarContent = (
    <div className="flex h-full flex-col bg-[#173B32] text-white">
      <div className="flex items-center justify-between px-5 py-5 border-b border-white/10">
        <Link
          href="/"
          className="flex items-center gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7CE0B5] rounded-lg"
          onClick={() => setMobileDrawerOpen(false)}
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#237A57]/30 p-1.5 shadow-sm">
            <Image
              src="/logo-kativa-blanc.webp"
              alt="KATIVA"
              width={28}
              height={28}
              unoptimized
              className="h-full w-full object-contain"
            />
          </div>
          <div>
            <p className="text-sm font-bold tracking-wide text-white">KATIVA OS</p>
            <p className="text-[11px] text-[#A8CEC0]">Gestion Stocks & Entrepôts</p>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setMobileDrawerOpen(false)}
          className="lg:hidden rounded-lg p-1.5 text-white/80 hover:bg-white/10"
          aria-label="Fermer le menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Navigation principale">
        <React.Suspense fallback={null}>
          <NavItemsList navItems={navItems} onNavigate={() => setMobileDrawerOpen(false)} />
        </React.Suspense>
      </nav>

      <div className="border-t border-white/10 p-4 space-y-3">
        <div className="rounded-xl bg-white/8 p-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#A8CEC0]">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>{ROLE_LABELS[user.role]}</span>
          </div>
          <p className="mt-1 truncate text-xs font-medium text-white">{user.fullName}</p>
          <p className="truncate text-[11px] text-[#A8CEC0]">{user.email}</p>
        </div>
        <p className="text-[10px] text-[#8BB3A5] leading-relaxed">
          Devise : MAD / DH • Entrepôts multi-sites sécurisés
        </p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F5F7F6] text-[#18201E]">
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:block lg:w-68 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen border-r border-[#122E27]">
        {SidebarContent}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileDrawerOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#0D211C]/50"
            onClick={() => setMobileDrawerOpen(false)}
            aria-hidden="true"
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10 shadow-2xl">
            {SidebarContent}
          </div>
        </div>
      ) : null}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 border-b border-[#DCE4E0] bg-white/95 backdrop-blur-xs">
          <div className="flex items-center justify-between gap-3 px-4 sm:px-6 h-16">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(true)}
                className="lg:hidden inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#DCE4E0] text-[#173B32] hover:bg-[#F5F7F6]"
                aria-label="Ouvrir la navigation"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#237A57] lg:hidden">
                  KATIVA OS
                </p>
                <p className="text-sm font-medium text-[#52635D] truncate">
                  Plateforme Inventaire & Distribution Maroc
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              <RealtimeListener enabled={!user.isDemoMode} />

              {user.isDemoMode ? (
                <div className="flex items-center gap-2">
                  <span className="hidden md:inline-flex items-center rounded-full border border-[#FDE68A] bg-[#FEF3C7] px-2.5 py-1 text-[11px] font-semibold text-[#92400E]">
                    Mode Démo (Données fictives)
                  </span>
                  <select
                    aria-label="Changer de rôle de démonstration"
                    value={currentPersonaKey}
                    onChange={handleDemoPersonaChange}
                    disabled={switching}
                    className="h-8.5 rounded-lg border border-[#DCE4E0] bg-[#F5F7F6] px-2.5 text-xs font-medium text-[#173B32] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#237A57]"
                  >
                    <option value="admin">Admin (Accès global)</option>
                    <option value="warehouse">Entrepôt principal</option>
                    <option value="commercialA">Commercial A (Rabat)</option>
                    <option value="commercialB">Commercial B (Marrakech)</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleResetDemo}
                    disabled={switching}
                    title="Réinitialiser les données fictives"
                    className="hidden sm:inline-flex h-8.5 items-center gap-1 rounded-lg border border-[#DCE4E0] bg-white px-2.5 text-xs font-medium text-[#394A44] hover:bg-[#F5F7F6]"
                  >
                    <RefreshCw className={cn("h-3.5 w-3.5", switching && "animate-spin")} />
                    <span className="hidden xl:inline">Réinitialiser</span>
                  </button>
                </div>
              ) : (
                <span className="inline-flex items-center rounded-full border border-[#DCE4E0] bg-[#F5F7F6] px-3 py-1 text-xs font-medium text-[#173B32]">
                  {user.fullName}
                </span>
              )}
            </div>
          </div>

          {user.isDemoMode ? (
            <div className="md:hidden border-t border-[#FDE68A] bg-[#FEF9E7] px-4 py-1.5 text-[11px] font-medium text-[#92400E] flex items-center justify-between">
              <span>Mode Démo actif — Données fictives en mémoire</span>
              <button
                type="button"
                onClick={handleResetDemo}
                className="underline font-semibold"
              >
                Réinitialiser
              </button>
            </div>
          ) : null}
        </header>

        <main className="flex-1 px-4 py-5 sm:px-6 lg:px-8 pb-24 lg:pb-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile bottom quick navigation */}
      <nav
        aria-label="Navigation mobile rapide"
        className="fixed bottom-0 inset-x-0 z-30 lg:hidden border-t border-[#DCE4E0] bg-white/95 backdrop-blur-xs grid grid-cols-5 h-16"
      >
        <React.Suspense fallback={null}>
          <MobileBottomNavLinks items={mobileBottomItems} />
        </React.Suspense>
      </nav>
    </div>
  );
}
