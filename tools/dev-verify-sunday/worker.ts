/**
 * A one-off Worker for `cf dev --profile personal` in this folder (never deployed): the app's Cron work (`runDaily`) and the
 * job runner (`advanceAll`) in this machine's workerd over the real DEV D1 and R2, at an instant of the caller's choosing. Sunday's weekly
 * copy cannot be waited for, so `GET /run?at=<epoch ms>` runs the same code as the Cron with the clock at that instant, and `GET /purge?prefix=…` takes
 * away what the check left in the dev bucket.
 * The Workflow binding is a stub: the runner is called here instead, as the Cron's resume does.
 */
import { env } from "cloudflare:workers";
import { Clock, Effect } from "effect";
import { webHandler } from "../../apps/api/src/app-layer.ts";

const clockAt = (ms: number): Clock.Clock => ({
  currentTimeMillisUnsafe: () => ms,
  currentTimeMillis: Effect.sync(() => ms),
  currentTimeNanosUnsafe: () => BigInt(ms) * 1_000_000n,
  currentTimeNanos: Effect.sync(() => BigInt(ms) * 1_000_000n),
  monotonicTimeNanosUnsafe: () => 0n,
  monotonicTimeNanos: Effect.succeed(0n),
  sleep: () => Effect.void,
});

/** What `/purge` may take away: copies, and what the dev check persons made. The dev bucket only, by its binding. */
const PURGEABLE = [
  "backups/",
  "exports/usr_devverify",
  "imports/usr_devverify",
  "exports/usr_perf",
  "imports/usr_perf",
];

export default {
  async fetch(request: Request, bindings: { MEDIA: R2Bucket }): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/purge") {
      const prefix = url.searchParams.get("prefix") ?? "";
      if (!PURGEABLE.some((allowed) => prefix.startsWith(allowed)))
        return new Response(`prefix is one of ${PURGEABLE.join(" ")}`, { status: 400 });
      // one list and one delete of up to 1000 keys, so a call stays inside the subrequest limit; call again for more
      const listed = await bindings.MEDIA.list({ prefix, limit: 1000 });
      await bindings.MEDIA.delete(listed.objects.map((object) => object.key));
      return Response.json({ deleted: listed.objects.length, more: listed.truncated });
    }
    if (url.pathname !== "/run") return new Response("GET /run?at=<epoch ms>", { status: 404 });
    const at = Number(url.searchParams.get("at"));
    if (!Number.isFinite(at)) return new Response("at is epoch milliseconds", { status: 400 });
    const web = webHandler(
      {
        DB: env.DB,
        MEDIA: env.MEDIA,
        JOBS: { create: () => Promise.resolve(undefined) },
        APP_BUILD: "dev-verify-sunday",
        BETTER_AUTH_SECRET: "x".repeat(32),
        GOOGLE_CLIENT_ID: "x",
        GOOGLE_CLIENT_SECRET: "x",
        PUBLIC_BASE_URL: "http://localhost",
        OPERATOR_EMAILS: "",
      },
      { clock: clockAt(at) },
    );
    const started = Date.now();
    const daily = await web.runDaily();
    // `advance=0` stops after the Cron's own work: the runner's steps are the Workflow's
    const steps = url.searchParams.get("advance") === "0" ? 0 : await web.advanceAll();
    return Response.json({ at, daily, steps, tookMs: Date.now() - started });
  },
} satisfies ExportedHandler<{ DB: D1Database; MEDIA: R2Bucket }>;
