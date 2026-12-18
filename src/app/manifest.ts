import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "YA Beauty Studio",
    short_name: "YA Beauty",
    description: "Tu momento de belleza en Batán, Limón.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#fcfafb",
    theme_color: "#6c3f59",
    lang: "es-CR",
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
