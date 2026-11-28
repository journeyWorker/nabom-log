import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite-plus";

// The Worker through Vite: `vp dev` runs it in workerd (the one the catalog pins), `vp build` writes what
// `cf deploy` uploads. Formatting and linting are the root config's.
export default defineConfig({ plugins: [cloudflare()] });
