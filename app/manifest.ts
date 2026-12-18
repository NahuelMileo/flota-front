import type { MetadataRoute } from "next"

// Deja instalar la app en el celular. En iPhone es obligatorio para recibir avisos push.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Kilometría",
    short_name: "Kilometría",
    description: "Gestión de flotas de camiones",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#1a1a1a",
    theme_color: "#1a1a1a",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  }
}
