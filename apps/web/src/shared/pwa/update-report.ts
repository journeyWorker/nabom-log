/**
 * What PostHog is told of an update that does not come about (docs/agents/tracking-plan.md): the person is told nothing,
 * since the app goes on with the build it has, so without this nobody hears of a device that stays on an old build
 * (issue 182). Each thing is told once per opening of the app: a build is looked for again every ten minutes.
 */
import { Duration, Effect } from "effect";
import { everyInterval, nowMillis, runBrowser, tryPromise } from "../runtime/index.ts";
import { Event, type EventProps, telemetry } from "../telemetry/index.ts";

type FailureStage = EventProps[typeof Event.AppUpdateFailed]["failure_stage"];

const told = new Set<string>();

const isFirst = (what: string): boolean => {
  if (told.has(what)) return false;
  told.add(what);
  return true;
};

/** How many of the app's files the device keeps: the open build's, and what has come of the newer one's. */
const keptFilesEffect: Effect.Effect<number | undefined> = Effect.gen(function* () {
  const names = yield* tryPromise(() => caches.keys());
  const name = names.find((each) => each.includes("-precache-"));
  if (name === undefined) return 0;
  const cache = yield* tryPromise(() => caches.open(name));
  const keys = yield* tryPromise(() => cache.keys());
  return keys.length;
}).pipe(
  // failure-policy: a device whose cache cannot be read is told of without the number
  Effect.catchTag("BrowserOperationError", () => Effect.succeed(undefined)),
);

/** The worker could not be registered, a newer build could not be looked for, or its worker was given up as it installed. With no connection none of these is a failure. */
export const tellUpdateFailed = (stage: FailureStage, error: unknown): Promise<void> =>
  runBrowser(
    Effect.gen(function* () {
      const name = error instanceof Error ? error.name : "unknown";
      if (!navigator.onLine || !isFirst(`${stage} ${name}`)) return;
      const kept = yield* keptFilesEffect;
      telemetry.track(Event.AppUpdateFailed, {
        failure_stage: stage,
        error_name: name,
        kept_file_count: kept,
      });
      telemetry.exception(error, { failure: "service-worker", failure_stage: stage });
    }),
  );

/** A sign-out gives the installing worker up first and takes the registration away some milliseconds later. */
const SIGN_OUT_SETTLES = Duration.seconds(1);

/** The registration the device has once a sign-out, if there was one, is over: another one, since the page asks for its worker again (`auth/device.ts`). */
export const registrationLater = (): Promise<ServiceWorkerRegistration | undefined> =>
  runBrowser(
    Effect.gen(function* () {
      yield* Effect.sleep(SIGN_OUT_SETTLES);
      return yield* tryPromise(() => navigator.serviceWorker.getRegistration()).pipe(
        Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause)),
      );
    }),
  );

/**
 * What was asked of the registration `held` failed. It fails too when the registration goes: a sign-out takes it away
 * (`AbortError`), and a first install that failed, which is told by itself, leaves none. Neither is a failure to ask.
 */
export const tellAskFailed = (
  stage: "register" | "check",
  error: unknown,
  held: ServiceWorkerRegistration | undefined,
): Promise<void> =>
  runBrowser(
    Effect.gen(function* () {
      const mayBeGone =
        held !== undefined &&
        (held.active === null || (error instanceof Error && error.name === "AbortError"));
      if (mayBeGone) {
        const current = yield* tryPromise(() => registrationLater());
        if (current !== held) return;
      }
      yield* tryPromise(() => tellUpdateFailed(stage, error));
    }).pipe(Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause))),
  );

/** How often the files are counted while a newer build installs. */
const COUNT_EVERY = Duration.seconds(2);

/** The install of a newer build, from when the page saw it. */
export interface WatchedInstall {
  /** The app went to the back and the install was not done. */
  readonly interrupted: () => void;
  readonly ended: () => void;
}

const INTERRUPTED = "interrupted";

export const watchInstall = (): WatchedInstall => {
  // told already in this opening of the app: nothing would ask for the number
  if (told.has(INTERRUPTED)) return { interrupted: () => undefined, ended: () => undefined };
  const seenAt = nowMillis();
  let kept: number | undefined;
  // counted ahead: a phone may stop the page as it goes to the back, before the cache has answered
  const count = (): void => {
    void runBrowser(
      keptFilesEffect.pipe(
        Effect.tap((value) =>
          Effect.sync(() => {
            kept = value;
          }),
        ),
      ),
    );
  };
  count();
  const stopCounting = everyInterval(COUNT_EVERY, count);
  return {
    interrupted: () => {
      stopCounting();
      if (!isFirst(INTERRUPTED)) return;
      telemetry.track(
        Event.AppUpdateInterrupted,
        { install_ms: nowMillis() - seenAt, kept_file_count: kept },
        { leaving: true },
      );
    },
    ended: () => stopCounting(),
  };
};
