import type { Metadata } from "next";
import { ShellWrapper } from "@/components/layout/shell-wrapper";
import "./globals.css";

export const metadata: Metadata = {
  title: "KATIVA OS — Administration & Gestion des Stocks",
  description:
    "Plateforme interne de gestion d'inventaire multi-entrepôts, packs, mouvements et transferts pour KATIVA Maroc.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="fr" className="h-full antialiased">
      <body className="min-h-full bg-[#F5F7F6] text-[#18201E]">
        <ShellWrapper>{children}</ShellWrapper>
      </body>
    </html>
  );
}
