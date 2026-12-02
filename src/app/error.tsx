"use client";

import { useEffect } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("KATIVA OS Error:", error);
  }, [error]);

  return (
    <div className="min-h-[60vh] flex items-center justify-center p-6">
      <div className="max-w-lg w-full rounded-2xl border border-[#FECACA] bg-white p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-3 text-[#991B1B]">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FEE2E2]">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold">Erreur de chargement KATIVA OS</h2>
            <p className="text-xs text-[#52635D]">
              {error.digest ? `Réf. : ${error.digest}` : "Erreur serveur"}
            </p>
          </div>
        </div>

        <p className="rounded-lg bg-[#F5F7F6] p-3 font-mono text-xs text-[#18201E] break-words">
          {error.message || "Impossible de charger les données depuis le serveur."}
        </p>

        <p className="text-xs text-[#52635D] leading-relaxed">
          Si vous utilisez Supabase en production, vérifiez que les migrations SQL (
          <code>0001_kativa_inventory_schema.sql</code> et{" "}
          <code>0002_kativa_rls_and_rpcs.sql</code>) ont été exécutées, ou activez{" "}
          <code>NEXT_PUBLIC_KATIVA_DEMO_MODE=true</code> dans Vercel.
        </p>

        <Button type="button" variant="emerald" onClick={() => reset()}>
          <RefreshCw className="h-4 w-4" /> Réessayer
        </Button>
      </div>
    </div>
  );
}
