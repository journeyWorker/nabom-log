import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";

/** The layers probe page's build: the app's own plugins and alias, the app (`apps/web`) as the root so that Tailwind reads every class the app writes. */
const web = new URL("../../../", import.meta.url).pathname;

export default defineConfig({
  root: web,
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "~": `${web}src` } },
  build: { rollupOptions: { input: `${web}test/support/layers-probe/index.html` } },
});
