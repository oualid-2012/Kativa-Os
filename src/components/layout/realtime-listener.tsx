"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export function RealtimeListener({ enabled }: { enabled: boolean }) {
  const router = useRouter();
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;

    const channel = supabase
      .channel("kativa-inventory-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "stock_levels" },
        () => router.refresh()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "stock_movements" },
        () => router.refresh()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "stock_alerts" },
        () => router.refresh()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "stock_transfers" },
        () => router.refresh()
      )
      .subscribe((status: string) => {
        setConnected(status === "SUBSCRIBED");
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [enabled, router]);

  if (!enabled) return null;

  return (
    <span
      className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-[#BFE0D0] bg-[#E8F3EE] px-2.5 py-1 text-[11px] font-medium text-[#173B32]"
      title="Synchronisation Supabase Realtime"
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          connected ? "bg-[#237A57] animate-pulse" : "bg-[#D97706]"
        }`}
      />
      {connected ? "Temps réel actif" : "Connexion..."}
    </span>
  );
}
