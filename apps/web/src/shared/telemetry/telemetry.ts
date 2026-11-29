/**
 * PostHog, as the app uses it (docs/agents/telemetry.md). It is loaded after the first screen (`import()` of the package:
 * the app does not wait for it) and talks to `track.chorok.day`, the proxy of `apps/track`, never to posthog.com. What is
 * asked of it before it has loaded waits in a chain of promises and goes in order. Where it is off (the dev server, a
 * test, a build with no key) every call is a no-op.
 *
 * Privacy: nothing is captured automatically but errors and page views. Autocapture is off (a click's text is a person's
 * words), the replay masks every input and every text and blocks pictures, and only the person's internal id names them;
 * the address and the display name are on the person, never on an event.
 */
import type { PostHog } from "posthog-js";
import { CONTRACT_VERSION } from "@nabom/contract";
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

const startPostHog = async (given: TelemetryConfig): Promise<PostHog | undefined> => {
  try {
    const { default: posthog } = await import("posthog-js");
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
      capture_exceptions: {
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
  } catch (error) {
    // failure-policy: telemetry is not the app: when PostHog cannot be loaded (a blocker, no connection) the app runs as it did and says so in the console
    console.warn("analytics did not start", error);
    return undefined;
  }
};

export interface Telemetry {
  readonly track: <Name extends EventName>(event: Name, props: EventProps[Name]) => void;
  readonly pageview: (screen: string) => void;
  readonly exception: (error: unknown, extra?: Readonly<Record<string, unknown>>) => void;
  /** The signed-in person: their internal id names them; the address and the name are on the person. */
  readonly identify: (id: string, person: PersonProps) => void;
  /** The person has gone: the next events belong to nobody until the next sign-in. */
  readonly reset: () => void;
}

/** The calls of the app over a PostHog that is loaded when first needed; `loader` says how, or `undefined` where telemetry is off. */
export const createTelemetry = (
  loader: () => (() => Promise<PostHog | undefined>) | undefined,
): Telemetry => {
  let loading: Promise<PostHog | undefined> | undefined;
  let identified: string | undefined;
  const later = (call: (posthog: PostHog) => void): void => {
    const load = loader();
    if (load === undefined) return;
    const started = (loading ??= load());
    void started.then((posthog) => {
      if (posthog !== undefined) call(posthog);
    });
  };
  return {
    track: (event, props) => later((posthog) => posthog.capture(event, { ...props })),
    pageview: (screen) => later((posthog) => posthog.capture("$pageview", { screen })),
    exception: (error, extra) => later((posthog) => posthog.captureException(error, extra)),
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

export const telemetry: Telemetry = createTelemetry(() =>
  config?.production === true && config.key !== "" && config.apiHost !== ""
    ? () => startPostHog(config as TelemetryConfig)
    : undefined,
);
