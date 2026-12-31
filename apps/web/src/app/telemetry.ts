/**
 * What the app tells PostHog by itself, once, from `main.tsx` (docs/agents/telemetry.md): that it was opened, and that the
 * build is a new one; the screen the person is on, as the route changes; who the person is, and that they have signed in;
 * and the reads that failed for a reason that is not the connection. The writes the person makes are told where they are
 * made (`shared/sync`), and the errors nobody caught by PostHog's own handlers (by `hearUncaught` until it has loaded).
 */
import type { QueryClient } from "@tanstack/react-query";
import type { AnyRouter } from "@tanstack/react-router";
import { Duration } from "effect";
import { viewerQuery } from "~/shared/auth/index.ts";
import { afterDelay } from "~/shared/runtime/index.ts";
import {
  appBuild,
  configureTelemetry,
  currentDisplayMode,
  Event,
  hearUncaught,
  reportReadFailure,
  takeSignInStarted,
  telemetry,
} from "~/shared/telemetry/index.ts";
import { afterFirstScreen } from "./first-screen.ts";

const BUILD_KEY = "nabom.build";
const FIRST_SCREEN_WAIT = Duration.seconds(10);

/** PostHog is loaded once the first screen is drawn, or when it has not been for this long: an open that draws nothing is told too. */
export const FIRST_SCREEN_WAIT_MS = Duration.toMillis(FIRST_SCREEN_WAIT);

/** The build this device opened last, so an open of a different one says it was updated. */
const noteBuild = (): void => {
  let previous: string | null = null;
  try {
    previous = localStorage.getItem(BUILD_KEY);
    if (previous !== appBuild()) localStorage.setItem(BUILD_KEY, appBuild());
  } catch {
    // failure-policy: a device that keeps nothing cannot tell an update from an open; the app opens either way
    return;
  }
  if (previous !== null && previous !== appBuild() && appBuild() !== "unknown")
    telemetry.track(Event.AppUpdated, { previous_build: previous });
};

const text = (value: unknown): string => (typeof value === "string" ? value : "");

/** Says what the build is, before the first request leaves (every request names the build), and hears the errors nobody catches from then on. Vite puts these values in `import.meta.env` (`vite.config.ts`). */
export const configureBuild = (): void => {
  configureTelemetry({
    production: import.meta.env.PROD,
    build: text(import.meta.env["VITE_APP_BUILD"]) || "unknown",
    isDev: import.meta.env["VITE_QA_LOGIN"] === "1",
    key: text(import.meta.env["VITE_POSTHOG_KEY"]),
    apiHost: text(import.meta.env["VITE_POSTHOG_API_HOST"]),
  });
  hearUncaught();
};

export const startTelemetry = (router: AnyRouter, client: QueryClient): void => {
  afterFirstScreen(router, telemetry.start);
  afterDelay(FIRST_SCREEN_WAIT, telemetry.start);
  telemetry.track(Event.AppOpened, { is_installed: currentDisplayMode() === "standalone" });
  noteBuild();

  let last: string | undefined;
  router.subscribe("onResolved", ({ toLocation }) => {
    if (toLocation.pathname === last) return;
    last = toLocation.pathname;
    // the route's pattern (`/_app/day/$date/`), not the address: what a screen is, not which day or item
    telemetry.pageview(router.state.matches.at(-1)?.routeId ?? "unknown");
  });

  client.getQueryCache().subscribe((event) => {
    if (event.type !== "updated") return;
    const name = event.query.queryKey[0];
    if (event.action.type === "error")
      reportReadFailure(typeof name === "string" ? name : "unknown", event.action.error);
    if (event.action.type === "success" && name === "whoami") {
      const viewer = client.getQueryData(viewerQuery.queryKey);
      if (viewer === undefined) return;
      telemetry.identify(viewer.id, {
        ...(viewer.email === undefined ? {} : { email: viewer.email }),
        name: viewer.name,
        is_operator: viewer.operator,
      });
      if (takeSignInStarted()) telemetry.track(Event.UserSignedIn, { sign_in_method: "google" });
    }
  });
};
