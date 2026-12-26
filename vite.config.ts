import { resolve } from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"
import { VitePWA } from "vite-plugin-pwa"

const COLOR_MARCA = "#570304"
const COLOR_FONDO = "#fbf8f2"

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // La app avisa cuando hay una versión nueva y el usuario decide cuándo recargar.
      registerType: "prompt",
      includeAssets: ["favicon.png", "apple-touch-icon.png", "logo-labios.png"],
      manifest: {
        id: "/",
        name: "GissBela · Administración",
        short_name: "GissBela",
        description:
          "Administración de productos y marcas de GissBela Bar Beauty.",
        lang: "es",
        dir: "ltr",
        start_url: "/productos",
        scope: "/",
        display: "standalone",
        orientation: "any",
        background_color: COLOR_FONDO,
        theme_color: COLOR_MARCA,
        categories: ["business", "productivity"],
        icons: [
          {
            src: "pwa-192x192.png",
            sizes: "192x192",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "pwa-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "maskable-icon-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
        shortcuts: [
          {
            name: "Productos",
            url: "/productos",
            icons: [{ src: "pwa-192x192.png", sizes: "192x192" }],
          },
          {
            name: "Marcas",
            url: "/marcas",
            icons: [{ src: "pwa-192x192.png", sizes: "192x192" }],
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,png,svg,woff2}"],
        // Solo se precargan las fuentes latinas; el resto (cirílico, vietnamita...)
        // queda disponible en línea si alguna vez se necesita.
        globIgnores: [
          "**/*-{cyrillic,cyrillic-ext,greek,greek-ext,vietnamese}-*.woff2",
          "logo.png",
          // Solo la usan WhatsApp/Instagram en la vista previa del enlace (ver netlify/edge-functions)
          "og-catalogo.png",
          // Complementos opcionales de jsPDF que la app nunca usa (doc.html / SVG)
          "**/html2canvas-*.js",
          "**/purify.es-*.js",
          "**/index.es-*.js",
        ],
        navigateFallback: "/index.html",
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            // Fotos públicas de productos: se guardan para verlas rápido y sin conexión.
            // Los datos (API) y la autenticación NO se cachean: siempre van a la red.
            urlPattern: ({ url }) =>
              url.hostname.endsWith(".supabase.co") &&
              url.pathname.startsWith("/storage/v1/object/public/"),
            handler: "CacheFirst",
            options: {
              cacheName: "fotos-productos",
              expiration: { maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      "@": resolve(import.meta.dirname, "./src"),
    },
  },
})
