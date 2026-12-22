// The Worker's bindings, as cloudflare.config.ts declares them, and the secrets set on the Worker with `cf` (the optional ones are not declared there).
declare namespace Cloudflare {
  interface Env {
    DB: D1Database;
    // the build's static files (`bindings.assets()`): the Worker hands a screen opened by its address the app's page (`app-page.ts`)
    ASSETS: Fetcher;
    MEDIA: R2Bucket;
    JOBS: Workflow<{
      owner: string;
      id: string;
      kind: "export" | "backup" | "import" | "feedback";
    }>;
    APP_BUILD: string;
    PUBLIC_BASE_URL: string;
    OPERATOR_EMAILS: string;
    TRUSTED_ORIGINS?: string;
    BETTER_AUTH_SECRET: string;
    GOOGLE_CLIENT_ID: string;
    GOOGLE_CLIENT_SECRET: string;
    // the GitHub App that files the reports as issues (ADR 0013); the three are secrets, the repository is a var
    GITHUB_APP_ID?: string;
    GITHUB_APP_INSTALLATION_ID?: string;
    GITHUB_APP_PRIVATE_KEY?: string;
    GITHUB_REPOSITORY?: string;
    // the weather (docs/design/service-v3/04-weather.md): the key of the forecasts and the Web Push key pair; the private ones are secrets
    KMA_SERVICE_KEY?: string;
    VAPID_PUBLIC_KEY?: string;
    VAPID_PRIVATE_KEY?: string;
    VAPID_SUBJECT?: string;
    // PostHog (docs/agents/telemetry.md): the public ingest key and host the exceptions are told to; passed at deploy, never in this file
    POSTHOG_KEY?: string;
    POSTHOG_HOST?: string;
  }
}
interface Env extends Cloudflare.Env {}
