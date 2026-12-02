import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "KATIVA OS — Gestion des Stocks",
    short_name: "KATIVA OS",
    description:
      "Plateforme interne de gestion d'inventaire multi-entrepôts, produits, packs et transferts pour KATIVA Maroc.",
    start_url: "/",
    display: "standalone",
    background_color: "#F5F7F6",
    theme_color: "#173B32",
    orientation: "portrait",
    lang: "fr",
    categories: ["business", "productivity"],
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
    ],
  };
}
