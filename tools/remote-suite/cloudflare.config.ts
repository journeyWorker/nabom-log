import { bindings, defineConfig } from "cf/config";
import { DATABASES } from "../lib/d1.ts";

// A throwaway Worker: it runs the app.commit cases and one-command writes on the real dev D1 and is deleted after the
// run (src/worker.ts). Observability is on so the invocation logs carry the CPU time of every call.
export default defineConfig({
  worker: {
    name: "nabom-log-dev-suite",
    entrypoint: "./src/worker.ts",
    compatibilityDate: "2026-11-17",
    observability: { enabled: true },
    env: {
      DB: bindings.d1({ name: DATABASES.dev.name, id: DATABASES.dev.id }),
      // the value comes with the run (`cf deploy --secrets-file`), which uploads the secrets that are declared and no other
      SUITE_TOKEN: bindings.secret(),
    },
  },
});
