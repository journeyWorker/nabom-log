import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite-plus";

// What `cf deploy` builds the Worker with; formatting and linting are the root config's.
export default defineConfig({ plugins: [cloudflare({ types: { generate: false } })] });
