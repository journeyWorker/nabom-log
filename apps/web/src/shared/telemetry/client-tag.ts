/**
 * What the app says about itself to the Worker on every request, and to PostHog on every event: which build, which
 * contract, installed or in a tab, how large a screen. The Worker only logs it (`apps/api/src/request-log.ts`); nothing is
 * decided by it.
 */
import {
  CLIENT_HEADER,
  CONTRACT_HEADER,
  CONTRACT_VERSION,
  REQUEST_ID_HEADER,
  SESSION_HEADER,
} from "@nabom/contract";
import { EXPANDED_FROM, MEDIUM_FROM } from "../lib/window/breakpoints.ts";
import { randomUuid } from "../runtime/index.ts";
import type { SuperProps } from "./events.ts";

/**
 * What the build says of itself, given once by `app/telemetry.ts` before the first request. It is not read from
 * `import.meta.env` here: this module is in the graph of the app's modules that the browser tests build as one plain
 * script, which has no `import.meta`.
 */
export interface BuildInfo {
  /** The commit the build was made from (`vite.config.ts`); `unknown` where the build did not say (a test, the dev server). */
  readonly build: string;
  /** The build of the Worker's dev entry (`bun run deploy:dev`), the only one that has the test sign-in. */
  readonly isDev: boolean;
}

let info: BuildInfo = { build: "unknown", isDev: false };

export const configureBuild = (next: BuildInfo): void => {
  info = next;
};
export const appBuild = (): string => info.build;
export const isDevBuild = (): boolean => info.isDev;

/** Installed to the home screen (or run as an app window), or a tab of a browser. A page with no `window` (a test) is a tab. */
export const displayMode = (): SuperProps["display_mode"] =>
  globalThis.matchMedia?.("(display-mode: standalone)").matches === true ||
  // iOS Safari's own flag for a page opened from the home screen
  Reflect.get(globalThis.navigator ?? {}, "standalone") === true
    ? "standalone"
    : "browser";

export const screenClass = (): SuperProps["screen_class"] => {
  const width = globalThis.innerWidth ?? EXPANDED_FROM;
  return width < MEDIUM_FROM ? "compact" : width < EXPANDED_FROM ? "medium" : "expanded";
};

let sessionId: string | undefined;
/** The PostHog session the visit is in, once PostHog has started one. */
export const noteSession = (id: string | undefined): void => {
  sessionId = id;
};

/** The headers every request to the Worker carries. */
export const clientHeaders = (headers: Headers): void => {
  headers.set(CONTRACT_HEADER, String(CONTRACT_VERSION));
  headers.set(CLIENT_HEADER, `${appBuild()};${CONTRACT_VERSION};${displayMode()}`);
  headers.set(REQUEST_ID_HEADER, randomUuid());
  if (sessionId !== undefined) headers.set(SESSION_HEADER, sessionId);
};
