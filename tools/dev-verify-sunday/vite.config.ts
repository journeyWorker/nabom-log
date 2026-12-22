import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite-plus";

// What `cf dev` runs the Worker with; formatting and linting are the root config's.
export default defineConfig({ plugins: [cloudflare({ types: { generate: false } })] });
