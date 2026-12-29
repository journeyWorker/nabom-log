import { existsSync } from "node:fs";
import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite-plus";

/** The web build of production, the same one the app's Worker is built over (`apps/api/vite.config.ts`). */
const WEB = "../web/dist";

// What `cf build` builds the Worker with; formatting and linting are the root config's.
// `cf deploy` would upload a source map that is there.
export default defineConfig(() => {
  if (!existsSync(`${WEB}/index.html`))
    throw new Error(`the Worker of the app's files serves ${WEB}, and there is no web build in it`);
  return {
    publicDir: WEB,
    plugins: [cloudflare({ types: { generate: false } })],
    environments: { ssr: { build: { sourcemap: false } } },
  };
});
