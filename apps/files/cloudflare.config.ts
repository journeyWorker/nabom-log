import { defineConfig, triggers } from "cf/config";

// The app's files (`/assets/*`) of production, given out where the person is. The app's Worker runs next to D1
// (`placement` in apps/api/cloudflare.config.ts), and its files went there and back too: 371 ms to the first byte of one,
// 136 ms from a Worker with no placement (docs/architecture/measurements/placement-latency.md). So this one has none.
// The route goes before the custom domain of `nabom-log`, which stays the origin: without the route everything is as it was.
export default defineConfig({
  worker: ({ mode }) => {
    // the one Worker there is is the live one: a build that is not told so (`production` to Vite) stops
    if (mode !== "prod")
      throw new Error(
        `no Worker has the mode ${String(mode)}: \`bun run deploy:prod\` deploys it (--mode prod)`,
      );
    return {
      name: "nabom-files",
      entrypoint: "src/index.ts",
      compatibilityDate: "2026-11-17",
      workersDev: false,
      assets: { notFoundHandling: "none" },
      triggers: [triggers.fetch({ pattern: "nabom.chorok.day/assets/*", zone: "chorok.day" })],
      // only what it does not have runs its code
      observability: { enabled: true, redactQueryString: true },
    };
  },
});
