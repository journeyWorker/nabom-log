/**
 * What the Worker could not handle, told to PostHog's error tracking (docs/agents/telemetry.md): every line the app logs at
 * `Error` level (a defect of an operation, a route that failed, a cron step that gave up) is also an `$exception` event
 * posted to PostHog's capture endpoint, with the stack, the id of the request it was in (`request_id`, the one the
 * client's answer carries as `meta.requestId`) and the operation it belonged to. The posting is kept alive past the
 * answer with `waitUntil`; a failed post is only a warning (it must not be a second error). It holds no person's words:
 * the message of a defect is the library's, never the request's body, and is cut to 500 characters.
 */
import { Cause, Console, Context, Effect, Logger, References, Schema } from "effect";

/** The post did not reach the error tracking: `cause` is what the transport threw. */
export class ExceptionPostFailed extends Schema.TaggedError<ExceptionPostFailed>()(
  "ExceptionPostFailed",
  { cause: Schema.Defect() },
) {}

/** Sends a JSON body to the error tracking. The edge implements it over HTTP. */
export class ExceptionSender extends Context.Service<
  ExceptionSender,
  { readonly post: (url: string, body: string) => Effect.Effect<void, ExceptionPostFailed> }
>()("@nabom/api/exception-report/ExceptionSender") {}

export interface ExceptionReport {
  readonly type: string;
  readonly value: string;
  readonly stack: string | undefined;
  readonly properties: Readonly<Record<string, unknown>>;
}

export interface PostHogConfig {
  readonly key: string;
  readonly host: string;
  readonly build: string;
  /** Runs the post after the answer has gone: the entry's, over `waitUntil`. */
  readonly later: (post: Effect.Effect<void, never, ExceptionSender>) => void;
}

const MAX_VALUE = 500;

/** A long message without its middle: it starts with what was being done and ends with why it failed, the query between them. */
const cut = (value: string): string =>
  value.length <= MAX_VALUE
    ? value
    : `${value.slice(0, MAX_VALUE / 2 - 1)}…${value.slice(-MAX_VALUE / 2)}`;

/** `at fn (file:line:col)` and `at file:line:col` of a V8 stack, as PostHog's raw frames. */
export const framesOf = (stack: string | undefined) =>
  (stack ?? "").split("\n").flatMap((line) => {
    const match = /^\s*at (?:(.+?) \()?(.+?):(\d+):(\d+)\)?$/.exec(line);
    if (match === null) return [];
    const [, fn, file, row, column] = match;
    return [
      {
        platform: "web:javascript",
        function: fn ?? "?",
        filename: file ?? "?",
        lineno: Number(row),
        colno: Number(column),
        in_app: !(file ?? "").includes("node_modules"),
      },
    ];
  });

/** The event PostHog's capture endpoint takes for one exception. */
export const exceptionEventOf = (config: PostHogConfig, report: ExceptionReport) => ({
  api_key: config.key,
  event: "$exception",
  distinct_id: "nabom-api",
  properties: {
    ...report.properties,
    $lib: "nabom-api",
    $exception_level: "error",
    $exception_list: [
      {
        type: report.type,
        value: cut(report.value),
        mechanism: { handled: false, synthetic: false },
        ...(report.stack === undefined
          ? {}
          : { stacktrace: { type: "raw", frames: framesOf(report.stack) } }),
      },
    ],
    app_build: config.build,
    source: "server",
    // a server event is not a person's: it makes no person profile
    $process_person_profile: false,
  },
});

const encodeEvent = Schema.encodeEffect(Schema.fromJsonString(Schema.Unknown));

/**
 * Reporting an error must never be an error: a post that fails is warned of in Workers Logs, where the line it was about
 * already is. The warning goes to the console and not to the app's logger, whose `Error` lines are reported here.
 */
const post = (config: PostHogConfig, report: ExceptionReport) =>
  Effect.gen(function* () {
    const sender = yield* ExceptionSender;
    yield* sender.post(
      `${config.host}/capture/`,
      yield* encodeEvent(exceptionEventOf(config, report)),
    );
  }).pipe(
    // failure-policy: a report that cannot be posted, for whatever reason, is a warning and nothing else
    Effect.catchCause((cause) => {
      const failure = Cause.squash(cause);
      return Console.warn({
        message: "an exception report was not posted",
        error: String(failure instanceof ExceptionPostFailed ? failure.cause : failure),
      });
    }),
  );

/** Posts the exception. */
export const reportException = (config: PostHogConfig, report: ExceptionReport): void => {
  config.later(post(config, report));
};

/** The variables of the Worker the reporter reads. */
export interface PostHogBindings {
  readonly POSTHOG_KEY?: string | undefined;
  readonly POSTHOG_HOST?: string | undefined;
  readonly APP_BUILD: string;
}

/** The reporter of a deployed Worker, or `undefined` without a key (the dev server and a test report nothing). */
export const exceptionReporterOf = (
  bindings: PostHogBindings,
  later: PostHogConfig["later"],
): ((report: ExceptionReport) => void) | undefined => {
  const { POSTHOG_KEY: key, POSTHOG_HOST: host } = bindings;
  if (key === undefined || key === "") return undefined;
  const config: PostHogConfig = {
    key,
    host: host ?? "https://us.i.posthog.com",
    build: bindings.APP_BUILD,
    later,
  };
  return (report) => reportException(config, report);
};

/** A logger that reports the lines at `Error` level and above; the other loggers of the app go on writing them as they did. */
export const exceptionLogger = (report: (report: ExceptionReport) => void) =>
  Logger.make<unknown, void>(({ message, logLevel, cause, fiber }) => {
    if (logLevel !== "Error" && logLevel !== "Fatal") return;
    const [error] = Cause.prettyErrors(cause);
    const text = (Array.isArray(message) ? message : [message])
      .filter((part) => typeof part === "string")
      .join(" ");
    report({
      type: error?.name ?? "LoggedError",
      value: error?.message ?? text,
      stack: error?.stack,
      properties: {
        ...fiber.getRef(References.CurrentLogAnnotations),
        log_message: text.slice(0, 200),
      },
    });
  });
