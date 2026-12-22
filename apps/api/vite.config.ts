import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite-plus";

/** The web build a deployed Worker serves: `deploy:dev` and `deploy:prod` build it first, each its own. */
const WEB_BUILD: Readonly<Record<string, string>> = { dev: "../web/dist-qa", prod: "../web/dist" };

/** The files the Worker serves as they are. A deployed one without its web build would be an app with no page: it is not built. */
const assetsOf = (mode: string): string => {
  const web = WEB_BUILD[mode];
  if (web === undefined) return "public";
  if (!existsSync(resolve(web, "index.html")))
    throw new Error(`the Worker of --mode ${mode} serves ${web}, and there is no web build in it`);
  return web;
};

// The Worker through Vite: `vp dev` runs it in workerd (the one the catalog pins), `cf build` writes what `cf deploy`
// uploads (`.cloudflare/output`). Which Worker a mode is: cloudflare.config.ts. Formatting and linting are the root config's.
export default defineConfig(({ mode }) => ({
  publicDir: assetsOf(mode),
  // the Worker's bindings are typed by hand (src/env.d.ts)
  plugins: [cloudflare({ types: { generate: false } })],
  // `ssr` is the plugin's name for the Worker. A class keeps the name it was written with (`Any`, not the bundler's `Any$1`):
  // it is what `constructor.name` answers and what an error is logged as. `cf deploy` would upload a source map that is there.
  environments: {
    ssr: { build: { sourcemap: false, rolldownOptions: { output: { keepNames: true } } } },
  },
}));
