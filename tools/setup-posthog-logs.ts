/**
 * `bun run setup:posthog-logs`: makes the account's Workers Observability destination `posthog-logs` that sends the Workers
 * Logs of the production Worker to PostHog Logs as OTLP (docs/agents/telemetry.md). Run once, before the first
 * `deploy:prod` that has `observability.logs.destinations` in `apps/api/wrangler.jsonc`: wrangler refuses a destination
 * the account does not have. PostHog takes logs over OTLP and does not take traces, so traces stay in Workers Traces.
 *
 * Personal profile only (`lib/cf-profile.ts`). The key is PostHog's public ingest key, read like the builds read it
 * (`lib/posthog-env.ts`) and sent as the destination's `Authorization` header; it is never printed. A destination that is
 * already there is left as it is.
 */
import { personalEnv } from "./lib/cf-profile.ts";
import { posthogEnv } from "./lib/posthog-env.ts";

const NAME = "posthog-logs";
const env = personalEnv("setup:posthog-logs");
const posthog = posthogEnv();
if (posthog === undefined) {
  console.error("setup:posthog-logs needs POSTHOG_KEY (the environment or the .env)");
  process.exit(1);
}

const base = `https://api.cloudflare.com/client/v4/accounts/${env["CLOUDFLARE_ACCOUNT_ID"] ?? ""}/workers/observability/destinations`;
const headers = {
  authorization: `Bearer ${env["CLOUDFLARE_API_TOKEN"] ?? ""}`,
  "content-type": "application/json",
};

const listed = await fetch(base, { headers });
const body: unknown = await listed.json();
const names = JSON.stringify(body);
if (listed.ok && names.includes(`"name":"${NAME}"`)) {
  console.log(`${NAME} is there already: left as it is`);
  process.exit(0);
}

const created = await fetch(base, {
  method: "POST",
  headers,
  body: JSON.stringify({
    name: NAME,
    enabled: true,
    configuration: {
      type: "logpush",
      logpushDataset: "opentelemetry-logs",
      url: `${posthog.host}/i/v1/logs`,
      headers: { Authorization: `Bearer ${posthog.key}` },
    },
  }),
});
if (!created.ok) {
  console.error(
    `the destination was not made (HTTP ${String(created.status)}): ${await created.text()}`,
  );
  process.exit(1);
}
console.log(
  `${NAME} made: PostHog Logs gets the production Worker's logs after the next deploy:prod`,
);
