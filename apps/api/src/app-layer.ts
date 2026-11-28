import {
  AccountStoreD1,
  BlobsR2,
  DataStoreD1,
  FeedbackStoreD1,
  HolidaySourceGoogle,
  HolidayStoreD1,
  IssueTrackerGithub,
  IssueTrackerUnset,
  type FetchCalendar,
  type JobWorkflow,
  JobStarterWorkflows,
  InsightReaderD1,
  JournalReaderD1,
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
  type DailyLimits,
  authorizeTracker,
  failFeedback,
  fileIssue,
  keepIssue,
  refreshHolidays,
  resumeFeedback,
  BuildInfo,
  BundleFilesService,
  OperatorEmails,
  PhotoFiles,
  PhotoFilesService,
  type Refreshed,
  runDaily,
} from "@nabom/application";
import { isOperator, mayJoin, normalizeEmail, operatorEmailsOf } from "@nabom/domain";
import type { AnyPlugin, App, AppOperation, Setup } from "@nabom/kernel";
import { Clock, Effect, Layer } from "effect";
import { nabom } from "./app.ts";
import { webHandlerOf as edgeHandler } from "./edge-http/index.ts";
import { PromiseBridge } from "./edge-http/promise-bridge.ts";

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
}

/** What the app is put together with besides its bindings: a test fixes the clock and puts a fake GitHub in the place of the real one. */
export interface Options {
  readonly clock?: Clock.Clock;
  readonly githubFetch?: (input: string, init?: RequestInit) => Promise<Response>;
  /** What takes the public holiday calendar: a test puts a calendar of its own in the place of Google's. */
  readonly holidayFetch?: FetchCalendar;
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

type Handler = (request: Request) => Promise<Response>;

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
          return mayJoin({ verified, invited, operator: isOperator(email, verified, operators) });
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
  const adapters = Layer.mergeAll(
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
    JournalReaderD1(bindings.DB),
    invites,
    TokenStoreD1(bindings.DB),
    SessionsBetterAuth(auth, bindings.DB),
    Layer.succeed(OperatorEmails, operators),
    Layer.succeed(BuildInfo, { build: bindings.APP_BUILD }),
  );
  const plugins = Layer.mergeAll(
    chosen.layer.pipe(Layer.provide(adapters)),
    PhotoFilesService.pipe(Layer.provide(adapters)),
    BundleFilesService.pipe(Layer.provide(adapters)),
    Layer.succeed(PromiseBridge, (services, effect) => Effect.runPromiseWith(services)(effect)),
  );
  // a test fixes the time the app sees; the deployed Worker keeps the runtime's clock
  const services =
    options.clock === undefined
      ? plugins
      : Layer.mergeAll(plugins, Layer.succeed(Clock.Clock, options.clock));
  // the scheduled run of the Worker: what it needs is the files' service and, in a test, the same fixed clock
  const sweeping = Layer.mergeAll(
    PhotoFilesService.pipe(Layer.provide(adapters)),
    DataStoreD1(bindings.DB),
    FeedbackStoreD1(bindings.DB),
    HolidayStoreD1(bindings.DB),
    HolidaySourceGoogle(options.holidayFetch ?? ((url, init) => fetch(url, init))),
    tracker,
    BlobsR2(bindings.MEDIA),
    JobStarterWorkflows(bindings.JOBS),
  );
  const sweepLayer =
    options.clock === undefined
      ? sweeping
      : Layer.mergeAll(sweeping, Layer.succeed(Clock.Clock, options.clock));
  const { operations } = chosen;
  if (!servesAuthenticator(services) || !askedAuthenticator(operations))
    throw new Error("unreachable");
  const api = edgeHandler(operations, services);
  const served = api.handler;
  if (!needsNothingMore(served)) throw new Error("unreachable");
  return {
    auth,
    /** Takes away the uploads nobody put on a day within a day; how many it took. Run by the Worker's Cron Trigger. */
    sweepUploads: (): Promise<number> =>
      Effect.runPromise(
        Effect.gen(function* () {
          const files = yield* PhotoFiles;
          return yield* files.sweepUploads;
        }).pipe(Effect.provide(sweepLayer)),
      ),
    /** One step of a job: whether more remain. What a Workflow step calls. */
    advanceJob: (owner: string, id: string): Promise<boolean> =>
      Effect.runPromise(advanceJob(owner, id).pipe(Effect.provide(sweepLayer))),
    /** Every unfinished job to its end: for a test, and for a run that finds work left. */
    advanceAll: (): Promise<number> =>
      Effect.runPromise(advanceAll().pipe(Effect.provide(sweepLayer))),
    /** The Cron's daily work of the data plugin: what is past its days is deleted, unfinished jobs are handed on, Sunday's copy is started. */
    runDaily: (
      limits?: DailyLimits,
    ): Promise<{ expired: number; resumed: number; backups: number }> =>
      Effect.runPromise(runDaily(limits).pipe(Effect.provide(sweepLayer))),
    /** Step 1 of filing a report: the token for GitHub, kept in memory. Nothing of it is returned. */
    authorizeTracker: (): Promise<void> =>
      Effect.runPromise(authorizeTracker().pipe(Effect.provide(sweepLayer))),
    /** Step 2: makes the report's issue (or finds it) and answers its number; a failure of GitHub rejects, and the Workflow step tries again. */
    fileIssue: (owner: string, id: string): Promise<number | undefined> =>
      Effect.runPromise(fileIssue(owner, id).pipe(Effect.provide(sweepLayer))),
    /** Step 3: writes the number of the issue on the report. */
    keepIssue: (owner: string, id: string, number: number): Promise<void> =>
      Effect.runPromise(keepIssue(owner, id, number).pipe(Effect.provide(sweepLayer))),
    /** The runner gave up on a report for now: it is kept, and the Cron starts it again later. */
    failFeedback: (owner: string, id: string, reason: string): Promise<void> =>
      Effect.runPromise(failFeedback(owner, id, reason).pipe(Effect.provide(sweepLayer))),
    /** The Cron's daily work of the holiday plugin: the table of red days is taken again from the public calendar, or kept as it is when that fails. */
    refreshHolidays: (): Promise<Refreshed> =>
      Effect.runPromise(refreshHolidays().pipe(Effect.provide(sweepLayer))),
    /** The Cron's work for reports: the ones with no runner are started; how many. */
    resumeFeedback: (limit?: number): Promise<number> =>
      Effect.runPromise(resumeFeedback(limit).pipe(Effect.provide(sweepLayer))),
    handler: async (request: Request): Promise<Response> => {
      const { pathname } = new URL(request.url);
      if (!pathname.startsWith("/api/auth/")) return served(request);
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
