import { defineConfig } from "cf/config";

// The reverse proxy of PostHog on track.chorok.day (docs/agents/telemetry.md): the web app sends its events and loads the
// recorder through it, so an ad blocker that knows posthog.com does not drop them. No bindings, no secrets, no D1.
export default defineConfig({
  worker: ({ mode }) => {
    // the one Worker there is is the live one: a build that is not told so (`production` to Vite) stops
    if (mode !== "prod")
      throw new Error(
        `no Worker has the mode ${String(mode)}: \`bun run deploy:track\` (--mode prod)`,
      );
    return {
      name: "nabom-track",
      entrypoint: "src/index.ts",
      compatibilityDate: "2026-11-17",
      workersDev: false,
      domains: ["track.chorok.day"],
      // a tenth of the invocations are logged: enough to see that it runs and what it answers, not a line for every event
      observability: { enabled: true, headSamplingRate: 0.1 },
    };
  },
});
