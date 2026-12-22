import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite-plus";

// What `cf build` builds the Worker with; formatting and linting are the root config's.
// `cf deploy` would upload a source map that is there.
export default defineConfig({
  plugins: [cloudflare({ types: { generate: false } })],
  environments: { ssr: { build: { sourcemap: false } } },
});
