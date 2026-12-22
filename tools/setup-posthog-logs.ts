/**
 * `bun run setup:posthog-logs`: makes the account's Workers Observability destination `posthog-logs` that sends the Workers
 * Logs of the production Worker to PostHog Logs as OTLP (docs/agents/telemetry.md). Run once, before the first
 * `deploy:prod` that has `observability.logs.destinations` in `apps/api/cloudflare.config.ts`: a deploy that names a
 * destination the account does not have is refused. PostHog takes logs over OTLP and does not take traces, so traces stay
 * in Workers Traces.
 *
 * Personal profile only (`lib/cf-profile.ts`). The key is PostHog's public ingest key, read like the builds read it
 * (`lib/posthog-env.ts`) and sent as the destination's `Authorization` header; it is never printed. A destination that is
 * already there is left as it is.
 */
import { personalCf } from "./lib/cf-profile.ts";
import { posthogEnv } from "./lib/posthog-env.ts";

const NAME = "posthog-logs";
const posthog = posthogEnv();
if (posthog === undefined) {
  console.error("setup:posthog-logs needs POSTHOG_KEY (the environment or the .env)");
  process.exit(1);
}
const cf = personalCf("setup:posthog-logs");

if (new RegExp(`"name":\\s*"${NAME}"`).test(cf.read(["o11y", "destinations", "list"]))) {
  console.log(`${NAME} is there already: left as it is`);
  process.exit(0);
}

cf.read([
  "o11y",
  "destinations",
  "create",
  "--body",
  JSON.stringify({
    name: NAME,
    enabled: true,
    configuration: {
      type: "logpush",
      logpushDataset: "opentelemetry-logs",
      url: `${posthog.host}/i/v1/logs`,
      headers: { Authorization: `Bearer ${posthog.key}` },
    },
  }),
]);
console.log(
  `${NAME} made: PostHog Logs gets the production Worker's logs after the next deploy:prod`,
);
