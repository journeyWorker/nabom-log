import { bindings, defineConfig } from "cf/config";
import { DATABASES } from "../lib/d1.ts";

// `cf dev --profile personal` in this folder: see worker.ts. The DEV database and bucket only, the real ones (`remote`).
export default defineConfig({
  worker: {
    name: "nabom-log-dev-verify-sunday",
    entrypoint: "./worker.ts",
    compatibilityDate: "2026-11-17",
    compatibilityFlags: ["nodejs_compat"],
    env: {
      DB: bindings.d1({ name: DATABASES.dev.name, id: DATABASES.dev.id, dev: { remote: true } }),
      MEDIA: bindings.r2({ name: "nabom-log-media-dev", dev: { remote: true } }),
    },
  },
});
