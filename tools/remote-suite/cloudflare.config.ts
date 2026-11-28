import { bindings, defineConfig } from "cf/config";

// A throwaway Worker: it runs the app.commit cases and one-command writes on the real dev D1 and is deleted after the
// run (src/worker.ts). Observability is on so the invocation logs carry the CPU time of every call.
// `SUITE_TOKEN` is not here: the run uploads it as a secret with `cf deploy --secrets-file`.
export default defineConfig({
  worker: {
    name: "nabom-log-dev-suite",
    entrypoint: "./src/worker.ts",
    compatibilityDate: "2026-11-17",
    observability: { enabled: true },
    env: {
      DB: bindings.d1({ name: "nabom-log-dev", id: "964b357b-b054-4d94-808a-61a90febbca5" }),
    },
  },
});
