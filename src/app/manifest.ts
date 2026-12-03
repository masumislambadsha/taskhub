import type { MetadataRoute } from "next";

/** The web app manifest: makes TaskHub installable ("Add to Home Screen"). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "TaskHub",
    short_name: "TaskHub",
    description: "Earn from micro tasks or get work done faster.",
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#fff9e5",
    theme_color: "#004030",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
