/**
 * PostHog, as the app uses it (docs/agents/telemetry.md). It is loaded when the app says so (`start`: once the first
 * screen is drawn, `app/telemetry.ts`) or at the first error, whichever is first; the app does not wait for it. It talks
 * to `track.chorok.day`, the proxy of `apps/track`, never to posthog.com. What is asked of it before it has loaded waits
 * in a chain of promises and goes in order, an event with the time it was told at. Where it is off (the dev server, a
 * test, a build with no key) every call is a no-op.
 *
 * Privacy: nothing is captured automatically but errors and page views. Autocapture is off (a click's text is a person's
 * words), the replay masks every input and every text and blocks pictures, and only the person's internal id names them;
 * the address and the display name are on the person, never on an event.
 */
import type { CaptureOptions, PostHog } from "posthog-js";
import { CONTRACT_VERSION } from "@nabom/contract";
import { Effect } from "effect";
import { loadSpare } from "../pwa/spare-load.ts";
import {
  BrowserOperationError,
  logWarn,
  nowDate,
  runBrowser,
  tryPromise,
} from "../runtime/index.ts";
import {
  appBuild,
  configureBuild,
  displayMode,
  isDevBuild,
  noteSession,
  screenClass,
} from "./client-tag.ts";
import type { EventName, EventProps, PersonProps, SuperProps } from "./events.ts";

/** What the build gives: the values of `vite.config.ts`, read by `app/telemetry.ts` (this module is not read from `import.meta`: see `client-tag.ts`). */
export interface TelemetryConfig {
  readonly production: boolean;
  readonly build: string;
  readonly isDev: boolean;
  /** PostHog's project ingest key; empty where the build had none. */
  readonly key: string;
  /** The proxy (`apps/track`): where events go and where the recorder script is loaded from. */
  readonly apiHost: string;
}

/** Where PostHog's own pages are, for the links in an event's toolbar and the replay's back-link. */
export const POSTHOG_UI_HOST = "https://us.posthog.com";

let config: TelemetryConfig | undefined;

/** Said once, first thing the app does: from here on the calls of `telemetry` go to PostHog when the build is a production one with a key. */
export const configureTelemetry = (next: TelemetryConfig): void => {
  config = next;
  configureBuild({ build: next.build, isDev: next.isDev });
};

export const superPropsNow = (): SuperProps => ({
  app_build: appBuild(),
  contract_version: CONTRACT_VERSION,
  display_mode: displayMode(),
  screen_class: screenClass(),
  is_dev: isDevBuild(),
});

/** The way to stop hearing the errors nobody caught (`hearUncaught`): PostHog hears them itself once it has begun with its part for that. */
let stopHearing: (() => void) | undefined;

const startPostHog = (given: TelemetryConfig): Promise<PostHog | undefined> =>
  runBrowser(
    Effect.gen(function* () {
      // with the part that hears errors there as it begins, PostHog hears them from `init` on, not once it has fetched that part itself
      const loadPostHog = tryPromise(() => loadSpare(() => import("posthog-js")));
      const loadHears: Effect.Effect<boolean> = tryPromise(() =>
        loadSpare(() => import("posthog-js/dist/exception-autocapture")),
      ).pipe(
        Effect.as(true),
        Effect.catchTag("BrowserOperationError", ({ cause }) =>
          Effect.sync(() => {
            // failure-policy: without this part alone PostHog begins all the same, and the errors nobody caught are still told by `hearUncaught`
            logWarn("analytics began without its part that hears errors", cause);
            return false;
          }),
        ),
      );
      const [{ default: posthog }, hears] = yield* Effect.all([loadPostHog, loadHears], {
        concurrency: "unbounded",
      });
      return yield* Effect.try({
        try: () => {
          posthog.init(given.key, {
            api_host: given.apiHost,
            ui_host: POSTHOG_UI_HOST,
            defaults: "2025-11-30",
            // a person has a profile only once they are identified (every signed-in person is)
            person_profiles: "identified_only",
            cross_subdomain_cookie: false,
            autocapture: false,
            rageclick: false,
            capture_dead_clicks: false,
            capture_heatmaps: false,
            // a page view is a change of the route (`app/telemetry.ts`), not a load of the document: the app is one page
            capture_pageview: false,
            capture_pageleave: true,
            capture_exceptions: hears && {
              capture_unhandled_errors: true,
              capture_unhandled_rejections: true,
              capture_console_errors: false,
            },
            capture_performance: { web_vitals: true, network_timing: false },
            disable_surveys: true,
            disable_conversations: true,
            session_recording: {
              maskAllInputs: true,
              // a diary, a line, a title, a name: all text on a recorded page is replaced by stars
              maskTextSelector: "*",
              blockSelector: "img, picture, canvas, video, svg image",
            },
          });
          if (hears) stopHearing?.();
          posthog.register({ ...superPropsNow() });
          noteSession(posthog.get_session_id());
          posthog.onSessionId((id) => noteSession(id));
          let screen = screenClass();
          window.addEventListener("resize", () => {
            const now = screenClass();
            if (now === screen) return;
            screen = now;
            posthog.register({ screen_class: now });
          });
          return posthog;
        },
        catch: (cause) => new BrowserOperationError({ cause }),
      });
    }).pipe(
      Effect.catchTag("BrowserOperationError", ({ cause }) =>
        Effect.sync(() => {
          // failure-policy: telemetry is not the app: when PostHog cannot be loaded (a blocker, no connection) the app runs as it did and says so in the console
          logWarn("analytics did not start", cause);
          return undefined;
        }),
      ),
    ),
  );

export interface Telemetry {
  /** PostHog may be loaded from now on; what was told before goes to it then. An error does not wait for this. */
  readonly start: () => void;
  /** `leaving`: the page is going to the back and may never run again, so the event is not kept for the next batch. */
  readonly track: <Name extends EventName>(
    event: Name,
    props: EventProps[Name],
    options?: { readonly leaving: boolean },
  ) => void;
  readonly pageview: (screen: string) => void;
  readonly exception: (error: unknown, extra?: Readonly<Record<string, unknown>>) => void;
  /** The signed-in person: their internal id names them; the address and the name are on the person. */
  readonly identify: (id: string, person: PersonProps) => void;
  /** The person has gone: the next events belong to nobody until the next sign-in. */
  readonly reset: () => void;
}

/** The calls of the app over a PostHog that is loaded once it may be (`start`) and something is told; `loader` says how, or `undefined` where telemetry is off. */
export const createTelemetry = (
  loader: () => (() => Promise<PostHog | undefined>) | undefined,
): Telemetry => {
  const { promise: begun, resolve: start } = Promise.withResolvers<void>();
  let loading: Promise<PostHog | undefined> | undefined;
  let loaded = false;
  let identified: string | undefined;
  /* `told`: the time of an event that waited for PostHog, which would else give it the time it left */
  const later = (call: (posthog: PostHog, told: CaptureOptions | undefined) => void): void => {
    const load = loader();
    if (load === undefined) return;
    loading ??= begun.then(load).then((posthog) => {
      loaded = true;
      return posthog;
    });
    const told = loaded ? undefined : { timestamp: nowDate() };
    void loading.then((posthog) => {
      if (posthog !== undefined) call(posthog, told);
    });
  };
  return {
    start,
    track: (event, props, options) =>
      later((posthog, told) =>
        posthog.capture(
          event,
          { ...props },
          options?.leaving === true
            ? { ...told, send_instantly: true, transport: "sendBeacon" }
            : told,
        ),
      ),
    pageview: (screen) => later((posthog, told) => posthog.capture("$pageview", { screen }, told)),
    exception: (error, extra) => {
      // an app that failed may never draw its first screen, and that is when this is needed
      start();
      later((posthog) => posthog.captureException(error, extra));
    },
    identify: (id, person) => {
      // again when what is known of the person changes (the address arrives after the name)
      const known = `${id}|${person.email ?? ""}|${person.name}|${String(person.is_operator)}`;
      if (identified === known) return;
      identified = known;
      later((posthog) => posthog.identify(id, { ...person }));
    },
    reset: () => {
      identified = undefined;
      later((posthog) => posthog.reset());
    },
  };
};

export const telemetry: Telemetry = createTelemetry(() => {
  const given = config;
  return given?.production === true && given.key !== "" && given.apiHost !== ""
    ? () => startPostHog(given)
    : undefined;
});

/** Hears the errors nobody caught until PostHog is there to hear them itself: one that keeps the first screen from being drawn is told, and loads PostHog. */
export const hearUncaught = (): void => {
  if (stopHearing !== undefined) return;
  const thrown = (event: ErrorEvent): void =>
    telemetry.exception(event.error ?? event.message, { failure: "uncaught" });
  const rejected = (event: PromiseRejectionEvent): void =>
    telemetry.exception(event.reason, { failure: "uncaught" });
  window.addEventListener("error", thrown);
  window.addEventListener("unhandledrejection", rejected);
  stopHearing = () => {
    window.removeEventListener("error", thrown);
    window.removeEventListener("unhandledrejection", rejected);
  };
};
