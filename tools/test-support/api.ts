/**
 * The API in process, for tests and for the atip gate: the real app (`apps/api/src/app-layer.ts`) over a D1 that
 * miniflare starts (the workerd the catalog pins), with the repo's migrations applied, behind a Node HTTP server.
 * Nothing here is shipped.
 */
import { createServer } from "node:http";
import type { DailyLimits, Refreshed, Weathered } from "@nabom/application";
import type { FetchCalendar, FetchForecast } from "@nabom/adapters";
import { type Clock, Effect } from "effect";
import { webHandler } from "../../apps/api/src/app-layer.ts";
import { qaWebHandler } from "../../apps/api/src/app-layer-qa.ts";
import { startD1 } from "./d1.ts";
import type { FakeGithub } from "./github.ts";

/** What the app in process asked the durable runner to run: the jobs are advanced by the test, so starting one only notes it. */
export interface StartedRun {
  readonly id: string;
  readonly params: { readonly owner: string; readonly id: string; readonly kind: string };
}

export const testBindings = (
  db: D1Database,
  media: R2Bucket,
  started: Array<StartedRun> = [],
  github?: FakeGithub,
) => ({
  DB: db,
  MEDIA: media,
  // the jobs of exports and restores are advanced by the test, not by a Workflow: starting one is nothing
  JOBS: {
    create: (run: StartedRun) => {
      started.push(run);
      return Promise.resolve(undefined);
    },
  },
  ...(github === undefined
    ? {}
    : {
        GITHUB_APP_ID: github.appId,
        GITHUB_APP_INSTALLATION_ID: github.installationId,
        GITHUB_APP_PRIVATE_KEY: github.privateKey,
        GITHUB_REPOSITORY: github.repository,
      }),
  APP_BUILD: "test",
  BETTER_AUTH_SECRET: TEST_SECRET,
  GOOGLE_CLIENT_ID: "test-client",
  GOOGLE_CLIENT_SECRET: "test-client-secret",
  PUBLIC_BASE_URL: "http://localhost:5173",
  OPERATOR_EMAILS: TEST_OPERATORS,
});

/** The instant the app in process believes it is: 2026-11-25 12:00 in Seoul. The tests' dates are relative to it. */
export const FIXED_NOW = Date.UTC(2026, 10, 25, 3, 0, 0);

let nowMs = FIXED_NOW;

/** Moves the time the app in process sees; a test that needs a routine made last week sets it back and restores it. */
export const setNow = (ms: number): void => {
  nowMs = ms;
};
export const testNow = (): number => nowMs;

export const fixedClock: Clock.Clock = {
  currentTimeMillisUnsafe: () => nowMs,
  currentTimeMillis: Effect.sync(() => nowMs),
  currentTimeNanosUnsafe: () => BigInt(nowMs) * 1_000_000n,
  currentTimeNanos: Effect.sync(() => BigInt(nowMs) * 1_000_000n),
  monotonicTimeNanosUnsafe: () => 0n,
  monotonicTimeNanos: Effect.succeed(0n),
  sleep: () => Effect.void,
};

export const TEST_SECRET = "test-secret-test-secret-test-secret-0123";
export const TEST_OPERATORS = "boss@example.com,ops@example.com";

export interface StartedApi {
  readonly url: string;
  readonly db: D1Database;
  readonly media: R2Bucket;
  /** What the Worker's Cron Trigger runs: how many unattached uploads over a day old it took away. */
  sweepUploads(): Promise<number>;
  /** Every unfinished job to its end: what the Workflows do between requests. */
  advanceAll(): Promise<number>;
  /** One step of one job: whether more remain. What a Workflow step calls. */
  advanceJob(owner: string, id: string): Promise<boolean>;
  failJob(owner: string, id: string): Promise<void>;
  /** Waits for the work the app asked for after its answers (`waitUntil`). */
  idle(): Promise<void>;
  /** The runs the app asked the durable runner for, in order. */
  readonly started: ReadonlyArray<StartedRun>;
  /** The three steps of filing a report in a row, as the Workflow runs them: rejects while GitHub is out. */
  fileFeedback(owner: string, id: string): Promise<void>;
  /** Step 2 alone: makes the report's issue and answers its number, writing nothing. */
  fileIssue(owner: string, id: string): Promise<number | undefined>;
  /** Step 3 alone: writes the number on the report. */
  keepIssue(owner: string, id: string, number: number): Promise<void>;
  /** What the Workflow does when the step still fails after its retries. */
  failFeedback(owner: string, id: string, reason: string): Promise<void>;
  /** What the Cron does for reports with no runner: how many it started. */
  resumeFeedback(limit?: number): Promise<number>;
  /** What the Cron does each day for the red days: takes the public calendar again, or keeps the table when that fails. */
  refreshHolidays(): Promise<Refreshed>;
  /** What the Cron does for the weather: takes the forecasts that are stale. */
  refreshWeather(): Promise<Weathered>;
  /** What the Cron does each day for the weather: takes the zone list and links the region table to it. */
  refreshZones(): Promise<boolean>;
  /** What the Cron does for notifications: sends the rain notices that are due; how many people were told. */
  sendRainNotices(): Promise<number>;
  /** What the Cron does each day for exports, restores and the weekly copy. */
  runDaily(
    limits?: DailyLimits,
  ): Promise<{ expired: number; resumed: number; backups: number; keys: number }>;
  /** The sign-in library of the app in process: tests ask it what a sign-up does. */
  readonly auth: ReturnType<typeof webHandler>["auth"];
  close(): Promise<void>;
}

const base64 = (bytes: ArrayBuffer): string => Buffer.from(bytes).toString("base64");

/**
 * A person signed in, without Google: a user and a live session in the tables, and the cookie better-auth would have
 * set (the token, signed with the secret). Tests only; the real cookie is Google's and the library's to give.
 */
export const signInAs = async (
  db: D1Database,
  person: { readonly id: string; readonly email: string; readonly verified?: boolean },
  options: { readonly expired?: boolean } = {},
): Promise<string> => {
  const now = Date.now();
  // unique when one person signs in twice in a millisecond
  const token = `tok_${person.id}_${crypto.randomUUID()}`;
  await db.batch([
    db
      .prepare(
        "INSERT OR IGNORE INTO auth_user (id, name, email, email_verified, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
      )
      .bind(person.id, person.id, person.email, person.verified === false ? 0 : 1, now, now),
    db
      .prepare(
        "INSERT INTO auth_session (id, expires_at, token, created_at, updated_at, user_id) VALUES (?, ?, ?, ?, ?, ?)",
      )
      .bind(
        // the shape of the id the sign-in library makes: letters and digits
        crypto.randomUUID().replaceAll("-", ""),
        options.expired === true ? now - 1000 : now + 86_400_000,
        token,
        now,
        now,
        person.id,
      ),
  ]);
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(TEST_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = base64(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(token)));
  return `better-auth.session_token=${encodeURIComponent(`${token}.${signature}`)}`;
};

export const startApi = async (
  options: {
    readonly port?: number;
    readonly github?: FakeGithub;
    readonly qa?: boolean;
    /** Replace one response at the test server boundary without changing the app. */
    readonly intercept?: (request: Request) => Response | undefined;
    /** What answers for the public holiday calendar (Google's, in the deployed Worker). */
    readonly holidayFetch?: FetchCalendar;
    /** What answers for the weather service (data.go.kr, in the deployed Worker). */
    readonly weatherFetch?: FetchForecast;
    /** What answers for a device's push service, and the key pair that signs for it (`vapid`: none, and nothing is sent). */
    readonly pushFetch?: (input: string, init: RequestInit) => Promise<Response>;
    readonly vapid?: {
      readonly publicKey: string;
      readonly privateKey: string;
      readonly subject: string;
    };
    readonly kmaKey?: string;
    /**
     * Work the app asks for after the answer (the Worker's `waitUntil`) is waited for before a request is answered, so a test
     * reads what it asked for as it did when it was done in the request. With this on, the request is answered at once and the
     * work is waited for by `idle()`: what the deployed Worker does.
     */
    readonly detachBackground?: boolean;
  } = {},
): Promise<StartedApi> => {
  const d1 = await startD1("api-test", { qa: options.qa });
  const { db } = d1;
  const started: Array<StartedRun> = [];
  const background = new Set<Promise<unknown>>();
  const idle = async (): Promise<void> => {
    while (background.size > 0) await Promise.allSettled(background);
  };
  const bindings = {
    ...testBindings(db, d1.media, started, options.github),
    ...(options.vapid === undefined
      ? {}
      : {
          VAPID_PUBLIC_KEY: options.vapid.publicKey,
          VAPID_PRIVATE_KEY: options.vapid.privateKey,
          VAPID_SUBJECT: options.vapid.subject,
        }),
    ...(options.kmaKey === undefined ? {} : { KMA_SERVICE_KEY: options.kmaKey }),
  };
  // the dev Worker's app (`apps/api/src/app-layer-qa.ts`) has no fixed clock: it reads the real one, or the request's
  const web =
    options.qa === true
      ? qaWebHandler(bindings)
      : webHandler(bindings, {
          clock: fixedClock,
          waitUntil: (work) => {
            const tracked = work.finally(() => background.delete(tracked));
            background.add(tracked);
          },
          ...(options.github === undefined ? {} : { githubFetch: options.github.fetch }),
          ...(options.holidayFetch === undefined ? {} : { holidayFetch: options.holidayFetch }),
          ...(options.weatherFetch === undefined ? {} : { weatherFetch: options.weatherFetch }),
          ...(options.pushFetch === undefined ? {} : { pushFetch: options.pushFetch }),
        });
  const server = createServer((incoming, outgoing) => {
    const chunks: Array<Buffer> = [];
    incoming.on("data", (chunk: Buffer) => chunks.push(chunk));
    incoming.on("end", () => {
      const method = incoming.method ?? "GET";
      const body = Buffer.concat(chunks);
      const headers = new Headers();
      for (const [name, value] of Object.entries(incoming.headers))
        if (typeof value === "string") headers.set(name, value);
      const request = new Request(
        `http://${incoming.headers.host ?? "localhost"}${incoming.url ?? "/"}`,
        {
          method,
          headers,
          ...(method === "GET" || method === "HEAD" || body.length === 0 ? {} : { body }),
        },
      );
      const intercepted = options.intercept?.(request);
      void (intercepted === undefined ? web.handler(request) : Promise.resolve(intercepted)).then(
        async (response) => {
          if (options.detachBackground !== true) await idle();
          // the pairs, not an object: an answer with two `Set-Cookie`s keeps both, as the Worker sends them
          outgoing.writeHead(response.status, [...response.headers].flat());
          outgoing.end(Buffer.from(await response.arrayBuffer()));
        },
      );
    });
  });
  const listening = Promise.withResolvers<void>();
  server.listen(options.port ?? 0, "127.0.0.1", () => listening.resolve());
  await listening.promise;
  const address = server.address();
  if (address === null || typeof address === "string")
    throw new Error("the test server has no port");
  return {
    url: `http://127.0.0.1:${address.port}`,
    db,
    media: d1.media,
    started,
    fileFeedback: async (owner, id) => {
      await web.authorizeTracker();
      const number = await web.fileIssue(owner, id);
      if (number !== undefined) await web.keepIssue(owner, id, number);
    },
    fileIssue: web.fileIssue,
    keepIssue: web.keepIssue,
    failFeedback: web.failFeedback,
    resumeFeedback: web.resumeFeedback,
    sweepUploads: web.sweepUploads,
    advanceAll: web.advanceAll,
    advanceJob: web.advanceJob,
    failJob: web.failJob,
    idle,
    runDaily: web.runDaily,
    refreshHolidays: web.refreshHolidays,
    refreshWeather: web.refreshWeather,
    refreshZones: web.refreshZones,
    sendRainNotices: web.sendRainNotices,
    auth: web.auth,
    close: async () => {
      const closed = Promise.withResolvers<void>();
      server.close(() => closed.resolve());
      await closed.promise;
      await web.dispose();
      await d1.dispose();
    },
  };
};
