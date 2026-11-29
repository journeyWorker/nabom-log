import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { paraglideVitePlugin } from "@inlang/paraglide-js";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite-plus";
import { VitePWA } from "vite-plugin-pwa";
import { buildId, posthogEnv } from "../../tools/lib/posthog-env.ts";

const require = createRequire(import.meta.url);

// what the page says to PostHog and about itself: public values, put into the bundle by the build (docs/agents/telemetry.md)
const posthog = posthogEnv();

/** The mock service worker file is served by the dev server only; it is never copied into the build. */
const mockWorker = (): Plugin => ({
  name: "nabom-mock-worker",
  apply: "serve",
  configureServer(server) {
    const file = require.resolve("msw/mockServiceWorker.js");
    server.middlewares.use("/mockServiceWorker.js", (_request, response) => {
      response.setHeader("Content-Type", "text/javascript");
      response.end(readFileSync(file));
    });
  },
});

export default defineConfig({
  define: {
    "import.meta.env.VITE_POSTHOG_KEY": JSON.stringify(posthog?.key ?? ""),
    "import.meta.env.VITE_POSTHOG_API_HOST": JSON.stringify(posthog?.proxy ?? ""),
    "import.meta.env.VITE_APP_BUILD": JSON.stringify(buildId()),
  },
  plugins: [
    // compiles `messages/` into `src/shared/i18n/paraglide` (options: project.inlang/paraglide.config.ts)
    paraglideVitePlugin({ project: "./project.inlang" }),
    tanstackRouter({ target: "react", autoCodeSplitting: true }),
    react(),
    tailwindcss(),
    mockWorker(),
    VitePWA({
      registerType: "prompt",
      injectRegister: false,
      manifest: {
        name: "나봄로그",
        short_name: "나봄로그",
        lang: "ko",
        start_url: "/",
        scope: "/",
        display: "standalone",
        background_color: "#FAF8F5",
        theme_color: "#437A37",
        icons: [
          { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
          {
            src: "/icons/icon-maskable-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,woff2,webp,png,svg}"],
        importScripts: ["/push-sw.js"],
        navigateFallbackDenylist: [/^\/v1\//, /^\/api\//, /^\/mcp/],
      },
    }),
  ],
  resolve: { alias: { "~": new URL("./src", import.meta.url).pathname } },
  server: {
    port: 5173,
    strictPort: true,
    proxy:
      process.env["VITE_API_PROXY"] === undefined
        ? {}
        : {
            "/v1": process.env["VITE_API_PROXY"],
            "/api": process.env["VITE_API_PROXY"],
          },
  },
});
