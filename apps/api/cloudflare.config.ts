import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseEnv } from "node:util";
import { bindings, defineConfig, exports, triggers, type WorkerConfig } from "cf/config";
import { DATABASES, type Database } from "../../tools/lib/d1.ts";
import { posthogEnv } from "../../tools/lib/posthog-env.ts";

// Three Workers, one per mode, and none without one of these names:
//   prod         nabom-log on nabom.chorok.day               `bun run deploy:prod`
//   dev          nabom-log-dev.<subdomain>.workers.dev       `bun run deploy:dev`
//   development  this machine only (Vite's own name for it)  `bun run dev`
// A build that is not told its mode is `production` to Vite: no Worker has that name, so it stops instead of building one.
// Only what is implemented is declared here (ADR 0016 decision 5): no Durable Object, Queue or Container.

interface Stage {
  readonly name: string;
  readonly entrypoint: string;
  readonly build: string;
  readonly baseUrl: string;
  readonly database: Database;
  readonly bucket: string;
  readonly workflow: string;
}

const worker = (stage: Stage) =>
  ({
    name: stage.name,
    entrypoint: stage.entrypoint,
    compatibilityDate: "2026-11-17",
    // better-auth runs on Node APIs (ADR 0009)
    compatibilityFlags: ["nodejs_compat"],
    // Workers Logs: the invocation logs carry the CPU time each request used (docs/architecture/measurements/increment-0.md).
    // Workers Traces (OpenTelemetry spans of the request, D1, R2 and outgoing fetches) stay in Cloudflare: PostHog takes no
    // OTLP traces. The query string is cut from what is logged (docs/agents/telemetry.md).
    observability: {
      enabled: true,
      redactQueryString: true,
      traces: { enabled: true, headSamplingRate: 1 },
    },
    // Which files are the assets is the build's to say (vite.config.ts); this is how they are served.
    // A path the build does not have is the Worker's (`notFoundHandling: "none"`): it answers a screen opened by its address
    // (`Sec-Fetch-Mode: navigate`) with the app's page through `ASSETS`, and anything else with its own 404, so a script of a
    // build that is gone is never the app's page under the script's name (src/app-page.ts, D133). Cloudflare's
    // `single-page-application` mode answers every such path with the page once `runWorkerFirst` is a list, and the list is
    // needed: Google's sign-in callback is a navigation the server answers.
    assets: { notFoundHandling: "none", runWorkerFirst: ["/v1/*", "/api/*", "/mcp"] },
    // Every ten minutes. Each run takes only the forecasts that are older than the issue it can have now (the observation every
    // hour on the hour +40 minutes, the ultra-short-term every hour at :30 +45, the short-term eight times a day, the ultraviolet
    // index every third hour, the mid-term at 18:00 KST) and sends the rain notices that are due; a run between two issues asks for
    // nothing. The run at 02:10 UTC also does the daily work: clean-up, copies, holidays, zones. The calls a day are counted in
    // packages/application/src/weather/forecasts.ts.
    triggers: [triggers.scheduled({ schedule: "*/10 * * * *" })],
    // The durable runner of exports, restores, the weekly copy (ADR 0014) and the filing of reports as issues (ADR 0013)
    exports: { DataJobs: exports.workflow({ name: stage.workflow }) },
    env: {
      ASSETS: bindings.assets(),
      DB: bindings.d1({ name: stage.database.name, id: stage.database.id }),
      // Photos: private, no public address (ADR 0010 decision 9). Created with `cf r2 buckets create`.
      MEDIA: bindings.r2({ name: stage.bucket }),
      JOBS: bindings.workflow({
        name: stage.workflow,
        worker: stage.name,
        exportName: "DataJobs",
      }),
      APP_BUILD: bindings.text(stage.build),
      PUBLIC_BASE_URL: bindings.text(stage.baseUrl),
      GITHUB_REPOSITORY: bindings.text("journeyWorker/nabom-log-private"),
      VAPID_PUBLIC_KEY: bindings.text(
        "BF8pp-zuu611KNhLaoXCAtcnrlCTsPGGAYRHUZvaSVS03VeFKJx132VwvWccDIaRUPs6EoN25XaCOnx88G9ztaU",
      ),
      VAPID_SUBJECT: bindings.text("mailto:6878608+journeyWorker@users.noreply.github.com"),
      // What the Worker cannot start without. The values are set on the Worker with `cf workers secrets update`, never here; a
      // deploy keeps them, and stops when one of these is not there. The others (GITHUB_APP_ID, GITHUB_APP_INSTALLATION_ID,
      // GITHUB_APP_PRIVATE_KEY as PKCS#8, KMA_SERVICE_KEY, VAPID_PRIVATE_KEY, TRUSTED_ORIGINS) turn a feature on where they are
      // set: a deploy keeps a secret that is not declared, and declaring one would refuse a Worker that does without it.
      BETTER_AUTH_SECRET: bindings.secret(),
      GOOGLE_CLIENT_ID: bindings.secret(),
      GOOGLE_CLIENT_SECRET: bindings.secret(),
      OPERATOR_EMAILS: bindings.secret(),
    },
  }) satisfies WorkerConfig;

/** The public values PostHog needs on a deployed Worker (docs/agents/telemetry.md); nothing when the build has no key. */
const posthog = () => {
  const values = posthogEnv();
  return values === undefined
    ? {}
    : { POSTHOG_KEY: bindings.text(values.key), POSTHOG_HOST: bindings.text(values.host) };
};

const DEV = {
  build: "dev",
  baseUrl: "https://nabom-log-dev.itmnext13.workers.dev",
  database: DATABASES.dev,
  bucket: "nabom-log-media-dev",
  workflow: "nabom-log-jobs-dev",
};

/** The dev Worker: the product's plus the test sign-in and the request clock (`src/main-qa.ts`, docs/agents/qa.md). */
const dev = () => {
  const base = worker({ ...DEV, name: "nabom-log-dev", entrypoint: "src/main-qa.ts" });
  return {
    ...base,
    workersDev: true,
    // The Worker runs next to D1 (region APAC): a request asks D1 several times one after another, and each round trip from
    // another colo cost ~0.17 s (docs/architecture/measurements/insights-latency.md). Both people are in Korea.
    placement: { region: "aws:ap-southeast-1" },
    env: { ...base.env, ...posthog() },
  };
};

const prod = () => {
  const base = worker({
    name: "nabom-log",
    entrypoint: "src/main.ts",
    build: "production",
    baseUrl: "https://nabom.chorok.day",
    database: DATABASES.production,
    bucket: "nabom-log-media",
    workflow: "nabom-log-jobs",
  });
  return {
    ...base,
    workersDev: false,
    domains: ["nabom.chorok.day"],
    // the logs go to PostHog Logs too (OTLP) through the destination `bun run setup:posthog-logs` makes: it must exist
    // before the deploy
    observability: { ...base.observability, logs: { destinations: ["posthog-logs"] } },
    // Next to the production D1, not the dev one: its primary was served from ICN and, since 2026-12-15, from KIX
    // (Osaka), never from SIN in the logs kept; each D1 call from SIN cost ~0.11 s and a request asks D1 4–6 times
    // (docs/architecture/measurements/placement-latency.md). Re-check `served_by_colo` of a D1 span if D1 moves again.
    placement: { region: "aws:ap-northeast-3" },
    env: { ...base.env, ...posthog() },
  };
};

/**
 * The Worker of `bun run dev`. Every name in `.dev.vars` is a binding with the value it has there, before the one above
 * (`PUBLIC_BASE_URL` is this machine's): the dev server gives the Worker only what is declared, so the names are read here
 * and the values by the dev server. No Worker is deployed under this name.
 */
const local = () => {
  const base = worker({ ...DEV, name: "nabom-log-local", entrypoint: "src/main.ts" });
  const file = resolve(import.meta.dirname, ".dev.vars");
  const names = existsSync(file) ? Object.keys(parseEnv(readFileSync(file, "utf8"))) : [];
  return {
    ...base,
    env: { ...base.env, ...Object.fromEntries(names.map((name) => [name, bindings.secret()])) },
  };
};

const workerOf = (mode: string | undefined): WorkerConfig => {
  switch (mode) {
    case "prod":
      return prod();
    case "dev":
      return dev();
    case "development":
      return local();
    default:
      throw new Error(
        `no Worker has the mode ${String(mode)}: say --mode dev or --mode prod (\`bun run deploy:dev\`, \`bun run deploy:prod\`)`,
      );
  }
};

// The Worker is a function of its own: a `cf` command that only calls the API reads this file with no mode, and not the Worker.
export default defineConfig({ worker: ({ mode }) => workerOf(mode) });
