import { Cause, Effect, Logger } from "effect";
import { describe, expect, test } from "vite-plus/test";
import {
  ExceptionPostFailed,
  type ExceptionReport,
  ExceptionSender,
  exceptionEventOf,
  exceptionLogger,
  exceptionReporterOf,
  framesOf,
} from "../src/exception-report.ts";

/** Runs `program` with the exception logger of the app and says what it reported. */
const reportedBy = async (
  program: Effect.Effect<void>,
): Promise<ReadonlyArray<ExceptionReport>> => {
  const reports: ExceptionReport[] = [];
  await Effect.runPromise(
    program.pipe(Effect.provide(Logger.layer([exceptionLogger((report) => reports.push(report))]))),
  );
  return reports;
};

describe("the exceptions the Worker tells PostHog", () => {
  test("a defect logged as an error is reported with its stack and the request it was in; a warning or a plain line is not", async () => {
    const boom = new TypeError("D1 said no");
    const reports = await reportedBy(
      Effect.gen(function* () {
        yield* Effect.logInfo("an ordinary line");
        yield* Effect.logWarning("a warning");
        yield* Effect.logError("operation failed", Cause.die(boom));
      }).pipe(Effect.annotateLogs({ request_id: "req_1", operation: "plan-items.create" })),
    );
    expect(reports).toHaveLength(1);
    expect(reports[0]).toMatchObject({
      type: "TypeError",
      value: "D1 said no",
      properties: {
        request_id: "req_1",
        operation: "plan-items.create",
        log_message: "operation failed",
      },
    });
    expect(reports[0]?.stack).toContain("TypeError: D1 said no");
  });

  test("an error line with no cause is reported by its words", async () => {
    const reports = await reportedBy(Effect.logError("weather: the forecasts were not kept"));
    expect(reports[0]).toMatchObject({
      type: "LoggedError",
      value: "weather: the forecasts were not kept",
    });
  });

  test("the event is PostHog's exception shape, with frames that name the file and line and no person profile", () => {
    const stack =
      "Error: x\n    at read (file:///worker/index.js:12:5)\n    at file:///worker/index.js:30:9";
    expect(framesOf(stack)).toEqual([
      expect.objectContaining({ function: "read", lineno: 12, colno: 5 }),
      expect.objectContaining({ function: "?", lineno: 30, colno: 9 }),
    ]);
    const event = exceptionEventOf(
      {
        key: "phc_test",
        host: "https://us.i.posthog.com",
        build: "abc1234",
        later: () => undefined,
      },
      {
        type: "Error",
        value: `list plan items: ${"x".repeat(900)}: D1_ERROR: Network connection lost.`,
        stack,
        properties: { request_id: "req_1" },
      },
    );
    expect(event.event).toBe("$exception");
    const value = event.properties.$exception_list[0]?.value;
    expect(value).toHaveLength(500);
    expect(value).toMatch(/^list plan items: x+…x+: D1_ERROR: Network connection lost\.$/);
    expect(event.properties).toMatchObject({
      request_id: "req_1",
      app_build: "abc1234",
      source: "server",
      $process_person_profile: false,
    });
  });

  test("with no key nothing is reported, and with one the post goes to the capture endpoint and a failed post is dropped", async () => {
    expect(exceptionReporterOf({ APP_BUILD: "x" }, () => undefined)).toBeUndefined();
    const posts: Array<{ url: string; body: string }> = [];
    const waiting: Promise<unknown>[] = [];
    const offline = ExceptionSender.of({
      post: Effect.fn("ExceptionSenderOffline.post")(function* (url: string, body: string) {
        posts.push({ url, body });
        return yield* new ExceptionPostFailed({ cause: new Error("offline") });
      }),
    });
    const report = exceptionReporterOf(
      { APP_BUILD: "abc", POSTHOG_KEY: "phc_test" },
      (post) =>
        void waiting.push(
          Effect.runPromise(post.pipe(Effect.provideService(ExceptionSender, offline))),
        ),
    );
    report?.({ type: "Error", value: "x", stack: undefined, properties: {} });
    await expect(Promise.all(waiting)).resolves.toBeDefined();
    expect(posts).toHaveLength(1);
    expect(posts[0]?.url).toBe("https://us.i.posthog.com/capture/");
    expect(JSON.parse(posts[0]?.body ?? "{}")).toMatchObject({
      api_key: "phc_test",
      event: "$exception",
    });
  });
});
