import {
  AccountStoreD1,
  BlobsR2,
  DataStoreD1,
  DayStartStoreD1,
  FeedbackStoreD1,
  HolidaySourceGoogle,
  HolidayStoreD1,
  ForecastSourceKma,
  IssueTrackerGithub,
  IssueTrackerUnset,
  type FetchCalendar,
  type FetchForecast,
  type JobWorkflow,
  JobStarterWorkflows,
  InsightReaderD1,
  JournalReaderD1,
  loginHeld,
  NoticeStoreD1,
  OutdoorReaderD1,
  PushSenderUnset,
  PushSenderWebPush,
  pushRemovalOf,
  PushStoreD1,
  WeatherStoreD1,
  makeAuth,
  RecordStoreD1,
  RoutineStoreD1,
  ScheduleStoreD1,
  SessionsBetterAuth,
  TokenStoreD1,
  TrialStoreD1,
} from "@nabom/adapters";
import {
  AccountStore,
  type Authenticator,
  advanceAll,
  advanceJob,
  Background,
  failJob,
  type DailyLimits,
  authorizeTracker,
  failFeedback,
  fileIssue,
  keepIssue,
  PushPublicKey,
  refreshForecasts,
  refreshHolidays,
  refreshZones,
  resumeFeedback,
  sendRainNotices,
  BuildInfo,
  BundleFilesService,
  OperatorPolicy,
  type OperatorCheck,
  PhotoFiles,
  PhotoFilesService,
  type Refreshed,
  type Weathered,
  runDaily,
} from "@nabom/application";
import { isOperator, mayJoin, normalizeEmail, operatorEmailsOf } from "@nabom/domain";
import type { AnyPlugin, App, AppOperation, Setup } from "@nabom/kernel";
import { Clock, Context, Effect, Layer, Logger } from "effect";
import { SecureRandom } from "effect/crypto";
import { nabom } from "./app.ts";
import { counted, makeBudget } from "./budget.ts";
import { webHandlerOf as edgeHandler } from "./edge-http/index.ts";
import { withLoginRenewal } from "./edge-http/login-renewal.ts";
import { ExceptionSenderHttp } from "./edge-http/outbound.ts";
import {
  type ExceptionReport,
  exceptionLogger,
  exceptionReporterOf,
  type PostHogBindings,
} from "./exception-report.ts";
import { PromiseBridge } from "./edge-http/promise-bridge.ts";
import { logged } from "./request-log.ts";

/** The bindings and variables the Worker is deployed with. Read by `main.ts` and handed here: nothing else reads them. */
export interface Bindings {
  readonly DB: D1Database;
  /** The private bucket of photos. It has no public address: a file leaves only through the Worker. */
  readonly MEDIA: R2Bucket;
  /** The Workflow that runs exports, restores and the weekly copy step by step. */
  readonly JOBS: JobWorkflow;
  readonly APP_BUILD: string;
  readonly BETTER_AUTH_SECRET: string;
  readonly GOOGLE_CLIENT_ID: string;
  readonly GOOGLE_CLIENT_SECRET: string;
  /** The origin people use: `https://nabom.chorok.day`, or `http://localhost:5173` in development. */
  readonly PUBLIC_BASE_URL: string;
  /** Emails that may come in without an invite, comma separated. */
  readonly OPERATOR_EMAILS: string;
  /** Other origins that may start a sign-in, comma separated (development only). */
  readonly TRUSTED_ORIGINS?: string | undefined;
  /** The GitHub App that makes issues of the reports (ADR 0013): all three and the repository, or none (reports are then refused). */
  readonly GITHUB_APP_ID?: string | undefined;
  readonly GITHUB_APP_INSTALLATION_ID?: string | undefined;
  /** PKCS#8 PEM. */
  readonly GITHUB_APP_PRIVATE_KEY?: string | undefined;
  /** `owner/name` of the private repository the App is installed on. */
  readonly GITHUB_REPOSITORY?: string | undefined;
  /** The key of the Korea Meteorological Administration's open data (data.go.kr), decoded; without it no forecast is taken. */
  readonly KMA_SERVICE_KEY?: string | undefined;
  /** The Web Push key pair and contact (RFC 8292): all three, or none (notifications are then not sent and devices get no key). */
  readonly VAPID_PUBLIC_KEY?: string | undefined;
  /** The raw 32-byte private key, base64url. A secret. */
  readonly VAPID_PRIVATE_KEY?: string | undefined;
  /** `mailto:` or `https:` contact the push services may reach. */
  readonly VAPID_SUBJECT?: string | undefined;
  /** The public ingest key and host of PostHog, where the Worker's exceptions are told; without the key none is. */
  readonly POSTHOG_KEY?: string | undefined;
  readonly POSTHOG_HOST?: string | undefined;
}

/** What the app is put together with besides its bindings: a test fixes the clock and puts a fake GitHub in the place of the real one. */
export interface Options {
  readonly clock?: Clock.Clock;
  /** Additional operator membership supplied by the entry point, for verified addresses only. */
  readonly additionalOperator?: OperatorCheck;
  readonly githubFetch?: (input: string, init?: RequestInit) => Promise<Response>;
  /** What takes the public holiday calendar: a test puts a calendar of its own in the place of Google's. */
  readonly holidayFetch?: FetchCalendar;
  /** What answers for the weather service (data.go.kr): a test puts a service of its own in its place. */
  readonly weatherFetch?: FetchForecast;
  /** What answers for a device's push service: a test puts one of its own in its place. */
  readonly pushFetch?: (input: string, init: RequestInit) => Promise<Response>;
  /** Runs work after the answer has gone (the Worker's `waitUntil`); a test collects it. Without it the work is started and not waited for. */
  readonly waitUntil?: ((work: Promise<unknown>) => void) | undefined;
  /** Where the lines logged at `Error` level are also told as exceptions (PostHog): the deployed Worker gives it, a test does not. */
  readonly reportException?: ((report: ExceptionReport) => void) | undefined;
}

/**
 * The `account` plugin provides the `Authenticator` the edge asks, and no app turns `account` off (the setup refuses
 * it). The merged layer's and the operations' types are built from `AnyPlugin`s and cannot say so; two type
 * predicates, not casts, take it on trust: the one place the edge's need of the `Authenticator` is taken as met.
 */
function servesAuthenticator<A, E>(
  _layer: Layer.Layer<A, E>,
): _layer is Layer.Layer<A | Authenticator, E> {
  return true;
}

function askedAuthenticator<A>(
  _operations: ReadonlyArray<AppOperation<A>> | ReadonlyArray<AppOperation<A | Authenticator>>,
): _operations is ReadonlyArray<AppOperation<A | Authenticator>> {
  return true;
}

type Handler = (request: Request, context?: Context.Context<never>) => Promise<Response>;

/**
 * The edge's handler asks for a context only when the routes require what the layer does not provide. The layer is
 * `Layer.Success` of generic plugins, so the compiler cannot reduce that difference to nothing; it is nothing, because
 * the routes' requirement and the layer's output are the same type. Taken on trust here, with the two predicates above.
 */
function needsNothingMore(
  _handler: Handler | ((request: Request, context: never) => Promise<Response>),
): _handler is Handler {
  return true;
}

/**
 * The composition root: the one place adapters are chosen and the app's ports get their implementations. The edge folds
 * its routes from the app's operations; what a plugin needs comes from the adapters below. Any app can be put together
 * here, which is how a test takes a plugin out of the setup. `Request` in, `Response` out; `/api/auth/*` is the sign-in
 * library's own and is answered by it.
 */
export const webHandlerOf = <S extends Setup, P extends readonly [AnyPlugin, ...Array<AnyPlugin>]>(
  chosen: App<S, P>,
  bindings: Bindings,
  options: Options = {},
) => {
  const operators = operatorEmailsOf(bindings.OPERATOR_EMAILS);
  const checkOperator = Effect.fn("OperatorPolicy.isOperator")(function* (
    email: string,
    verified: boolean,
  ) {
    if (isOperator(email, verified, operators)) return true;
    return verified && options.additionalOperator !== undefined
      ? yield* options.additionalOperator(normalizeEmail(email), verified)
      : false;
  });
  const invites = AccountStoreD1(bindings.DB);
  const auth = makeAuth({
    db: bindings.DB,
    baseURL: bindings.PUBLIC_BASE_URL,
    secret: bindings.BETTER_AUTH_SECRET,
    google: { clientId: bindings.GOOGLE_CLIENT_ID, clientSecret: bindings.GOOGLE_CLIENT_SECRET },
    trustedOrigins: (bindings.TRUSTED_ORIGINS ?? "")
      .split(",")
      .map((origin) => origin.trim())
      .filter((origin) => origin !== ""),
    // The sign-in library asks a Promise; the invite question is the `account` plugin's store, run once here.
    mayJoin: (email, verified) =>
      Effect.runPromise(
        Effect.gen(function* () {
          const store = yield* AccountStore;
          const invited = yield* store.isInvited(normalizeEmail(email));
          return mayJoin({ verified, invited, operator: yield* checkOperator(email, verified) });
        }).pipe(Effect.provide(invites)),
      ),
  });
  const tracker =
    bindings.GITHUB_APP_ID !== undefined &&
    bindings.GITHUB_APP_INSTALLATION_ID !== undefined &&
    bindings.GITHUB_APP_PRIVATE_KEY !== undefined &&
    bindings.GITHUB_REPOSITORY !== undefined
      ? IssueTrackerGithub({
          appId: bindings.GITHUB_APP_ID,
          installationId: bindings.GITHUB_APP_INSTALLATION_ID,
          privateKey: bindings.GITHUB_APP_PRIVATE_KEY,
          repository: bindings.GITHUB_REPOSITORY,
          fetch: options.githubFetch ?? ((input, init) => fetch(input, init)),
        })
      : IssueTrackerUnset;
  // the outgoing requests of a Cron run are counted together, the weather's, the holidays' and the notices' (`budget.ts`)
  const budget = makeBudget();
  const forecasts = ForecastSourceKma(
    bindings.KMA_SERVICE_KEY,
    counted(budget, "weather", options.weatherFetch ?? ((url, init) => fetch(url, init))),
  );
  const pushing =
    bindings.VAPID_PUBLIC_KEY !== undefined &&
    bindings.VAPID_PRIVATE_KEY !== undefined &&
    bindings.VAPID_SUBJECT !== undefined
      ? PushSenderWebPush({
          publicKey: bindings.VAPID_PUBLIC_KEY,
          privateKey: bindings.VAPID_PRIVATE_KEY,
          subject: bindings.VAPID_SUBJECT,
          fetch: counted(
            budget,
            "push",
            options.pushFetch ?? ((input, init) => fetch(input, init)),
          ),
        })
      : PushSenderUnset;
  const weather = Layer.mergeAll(
    DayStartStoreD1(bindings.DB),
    WeatherStoreD1(bindings.DB),
    // a device is kept only for a login that is still there: the condition is the sign-in adapter's
    PushStoreD1(bindings.DB, loginHeld),
    NoticeStoreD1(bindings.DB),
    OutdoorReaderD1(bindings.DB),
    forecasts,
    Layer.succeed(PushPublicKey, {
      key: bindings.VAPID_PRIVATE_KEY === undefined ? undefined : bindings.VAPID_PUBLIC_KEY,
    }),
  );
  // one JSON line for every log, with the request's id; an exception where the Worker tells PostHog
  const logging = Logger.layer([
    Logger.consoleJson,
    Logger.tracerLogger,
    ...(options.reportException === undefined ? [] : [exceptionLogger(options.reportException)]),
  ]);
  // work asked for after the answer has gone (`waitUntil` of the Worker): a failure of it is a line in the log
  const waitUntil = options.waitUntil ?? ((work: Promise<unknown>) => void work);
  const background = Layer.succeed(Background, {
    // the work runs in the context of the request that asked for it: its clock, its loggers and the request's id in its log lines
    run: Effect.fn("Background.run")(function* (work) {
      const context = yield* Effect.context<never>();
      waitUntil(
        Effect.runPromiseWith(context)(
          work.pipe(
            // failure-policy: work after the answer has no one to tell: its failure is a warning in the log, and the next read asks again
            Effect.catchCause((cause) => Effect.logWarning("background work failed", cause)),
          ),
        ),
      );
    }),
  });
  // the person's journal: the `data` plugin reads its rows, the edge the head each read of a person is answered with
  const journal = JournalReaderD1(bindings.DB);
  const adapters = Layer.mergeAll(
    background,
    weather,
    TrialStoreD1(bindings.DB),
    HolidayStoreD1(bindings.DB),
    ScheduleStoreD1(bindings.DB),
    RoutineStoreD1(bindings.DB),
    RecordStoreD1(bindings.DB),
    InsightReaderD1(bindings.DB),
    DataStoreD1(bindings.DB),
    FeedbackStoreD1(bindings.DB),
    tracker,
    JobStarterWorkflows(bindings.JOBS),
    BlobsR2(bindings.MEDIA),
    journal,
    invites,
    TokenStoreD1(bindings.DB),
    // ending a login takes its devices in the same batch: the statement is the push store's
    SessionsBetterAuth(auth, bindings.DB, pushRemovalOf(bindings.DB)),
    Layer.succeed(OperatorPolicy, { isOperator: checkOperator }),
    Layer.succeed(BuildInfo, { build: bindings.APP_BUILD }),
  );
  const plugins = Layer.mergeAll(
    chosen.layer.pipe(Layer.provide(adapters)),
    PhotoFilesService.pipe(Layer.provide(adapters)),
    BundleFilesService.pipe(Layer.provide(adapters)),
    Layer.succeed(PromiseBridge, (services, effect) => Effect.runPromiseWith(services)(effect)),
    // the ids of the requests the edge answers
    SecureRandom.layerWebCrypto,
    journal,
  );
  // a test fixes the time the app sees; the deployed Worker keeps the runtime's clock
  const services =
    options.clock === undefined
      ? Layer.mergeAll(plugins, logging)
      : Layer.mergeAll(plugins, logging, Layer.succeed(Clock.Clock, options.clock));
  // the scheduled run of the Worker: what it needs is the files' service and, in a test, the same fixed clock
  const sweeping = Layer.mergeAll(
    weather,
    pushing,
    PhotoFilesService.pipe(Layer.provide(adapters)),
    DataStoreD1(bindings.DB),
    FeedbackStoreD1(bindings.DB),
    HolidayStoreD1(bindings.DB),
    HolidaySourceGoogle(
      counted(budget, "other", options.holidayFetch ?? ((url, init) => fetch(url, init))),
    ),
    tracker,
    BlobsR2(bindings.MEDIA),
    JobStarterWorkflows(bindings.JOBS),
  );
  const sweepLayer =
    options.clock === undefined
      ? Layer.mergeAll(sweeping, logging)
      : Layer.mergeAll(sweeping, logging, Layer.succeed(Clock.Clock, options.clock));
  const { operations } = chosen;
  if (!servesAuthenticator(services) || !askedAuthenticator(operations))
    throw new Error("unreachable");
  const api = edgeHandler(operations, services);
  if (!needsNothingMore(api.handler)) throw new Error("unreachable");
  const served = withLoginRenewal(api.handler);
  // what runs outside a request: the Cron's work, a Workflow's steps and a test's
  const run = <A, E>(program: Effect.Effect<A, E, Layer.Success<typeof sweepLayer>>): Promise<A> =>
    Effect.runPromise(program.pipe(Effect.provide(sweepLayer)));
  return {
    auth,
    /** What the Worker's entries ask of the app outside a request (`worker.ts`). */
    run,
    /** Takes away the uploads nobody put on a day within a day; how many it took. */
    sweepUploads: (): Promise<number> =>
      run(
        Effect.gen(function* () {
          const files = yield* PhotoFiles;
          return yield* files.sweepUploads;
        }),
      ),
    /** One step of a job: whether more remain. What a Workflow step calls. */
    advanceJob: (owner: string, id: string): Promise<boolean> => run(advanceJob(owner, id)),
    /** The Workflow used up its tries on a job's step: the job ends as failed, for the person to ask again. */
    failJob: (owner: string, id: string): Promise<void> => run(failJob(owner, id)),
    /** Every unfinished job to its end: for a test, and for a run that finds work left. */
    advanceAll: (): Promise<number> => run(advanceAll()),
    /** The Cron's daily work of the data plugin: what is past its days is deleted, unfinished jobs are handed on, Sunday's copy is started. */
    runDaily: (
      limits?: DailyLimits,
    ): Promise<{ expired: number; resumed: number; backups: number; keys: number }> =>
      run(runDaily(limits)),
    /** Step 1 of filing a report: the token for GitHub, kept in memory. Nothing of it is returned. */
    authorizeTracker: (): Promise<void> => run(authorizeTracker()),
    /** Step 2: makes the report's issue (or finds it) and answers its number; a failure of GitHub rejects, and the Workflow step tries again. */
    fileIssue: (owner: string, id: string): Promise<number | undefined> =>
      run(fileIssue(owner, id)),
    /** Step 3: writes the number of the issue on the report. */
    keepIssue: (owner: string, id: string, number: number): Promise<void> =>
      run(keepIssue(owner, id, number)),
    /** The runner gave up on a report for now: it is kept, and the Cron starts it again later. */
    failFeedback: (owner: string, id: string, reason: string): Promise<void> =>
      run(failFeedback(owner, id, reason)),
    /** The Cron's daily work of the holiday plugin: the table of red days is taken again from the public calendar, or kept as it is when that fails. */
    refreshHolidays: (): Promise<Refreshed> => run(refreshHolidays()),
    /** The Cron's work for the weather: the forecasts that are stale are taken (what is kept stays when one cannot be). */
    refreshWeather: (): Promise<Weathered> => run(refreshForecasts()),
    /** The Cron's daily work for the weather: the forecast zone list is taken and the region table linked to it again. */
    refreshZones: (): Promise<boolean> => run(refreshZones()),
    /** The Cron's work for notifications: the rain notices not yet sent are sent between 08:00 and 21:00; how many people were told. */
    sendRainNotices: (): Promise<number> => run(sendRainNotices()),
    /** A Cron run begins and ends: the outgoing requests are counted between (`budget.ts`). */
    beginRun: budget.begin,
    endRun: budget.end,
    /** The Cron's work for reports: the ones with no runner are started; how many. */
    resumeFeedback: (limit?: number): Promise<number> => run(resumeFeedback(limit)),
    handler: async (request: Request): Promise<Response> => {
      const { pathname } = new URL(request.url);
      if (!pathname.startsWith("/api/auth/"))
        return Effect.runPromise(
          served(request).pipe(Effect.catchTag("ServeFailed", ({ cause }) => Effect.die(cause))),
        );
      const answer = await auth.handler(request);
      // signing out also clears what the browser kept of the person: the cache and the storage of the origin
      // (the session cookie is better-auth's own)
      if (pathname === "/api/auth/sign-out" && answer.ok) {
        const headers = new Headers(answer.headers);
        headers.set("clear-site-data", '"cache", "storage"');
        return new Response(answer.body, {
          status: answer.status,
          statusText: answer.statusText,
          headers,
        });
      }
      return answer;
    },
    dispose: api.dispose,
  };
};

/** The product's own app. */
export const webHandler = (bindings: Bindings, options: Options = {}) =>
  webHandlerOf(nabom, bindings, options);

/** The Worker's `fetch`: the answer `serve` gives, with its line logged after it. */
export const fetchOf =
  (serve: (request: Request) => Promise<Response>, now: () => number) =>
  (request: Request): Promise<Response> =>
    Effect.runPromise(
      logged(request, serve, now).pipe(
        Effect.catchTag("ServeFailed", ({ cause }) => Effect.die(cause)),
      ),
    );

/** Where a deployed Worker tells its exceptions: PostHog, after the answer has gone; without a key, nowhere. */
export const postHogReporterOf = (
  bindings: PostHogBindings,
  waitUntil: (work: Promise<unknown>) => void,
) =>
  exceptionReporterOf(bindings, (post) =>
    waitUntil(Effect.runPromise(post.pipe(Effect.provide(ExceptionSenderHttp)))),
  );
