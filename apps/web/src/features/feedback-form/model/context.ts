/**
 * What goes along with a report. The same object is drawn above the send button and sent as the report's `context`, so
 * what the person read is what the server gets. It holds no free text: every text in it is a token of the form the
 * contract's `FeedbackContext` asks for (a value that is not of that form is cut to it, never sent as it is), the
 * screen is the router's pattern (`/day/$date`, no date), and the failures are codes and request numbers.
 */
import { CONTRACT_VERSION } from "@nabom/contract";
import type { FeedbackContext } from "@nabom/domain";
import { version } from "../../../../package.json";
import { recentErrors } from "~/shared/api/index.ts";
import { deviceZone } from "~/shared/lib/dates.ts";

/** At most this many failures go with a report (the contract's own limit). */
const MAX_FAILURES = 5;
const FAILURE_CODE = /^[A-Z][A-Z0-9_]{1,63}$/;
const REQUEST_ID = /^[A-Za-z0-9_-]{1,64}$/;

/** A token of the contract's form (`[A-Za-z0-9._+-]`, at most `max`); `-` when nothing of the value is left. */
const token = (value: string, max: number): string =>
  value.replaceAll(/[^A-Za-z0-9._+-]/g, "").slice(0, max) || "-";

const zoneToken = (value: string): string =>
  value.replaceAll(/[^A-Za-z0-9_+/-]/g, "").slice(0, 40) || "-";

/** A length of the screen, a whole number the contract takes. */
const length = (value: number): number => Math.min(20000, Math.max(1, Math.round(value)));

/** The system and its version, as the device says it: `ios 17.4`, `android 14`, or `other`. */
export const systemOf = (
  userAgent: string,
): Pick<FeedbackContext["device"], "os" | "osVersion"> => {
  const ios = /(?:iPhone|iPad|iPod).*? OS (\d+)[_.](\d+)/.exec(userAgent);
  if (ios !== null) return { os: "ios", osVersion: `${ios[1]}.${ios[2]}` };
  const android = /Android (\d+(?:\.\d+)?)/.exec(userAgent);
  if (android !== null) return { os: "android", osVersion: token(android[1] ?? "", 20) };
  return { os: "other", osVersion: "-" };
};

/** A tab opened from the home screen, not a browser tab. */
const isInstalledApp = (): boolean =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as Navigator & { readonly standalone?: boolean }).standalone === true;

export const buildContext = (input: {
  /** The pattern of the screen the person was on. */
  readonly screen: string;
  /** How many records the device has not been able to send yet. */
  readonly unsent: number;
  readonly persisted: boolean;
}): FeedbackContext => ({
  screen: input.screen,
  app: { build: token(version, 40), contract: CONTRACT_VERSION },
  device: {
    ...systemOf(navigator.userAgent),
    installed: isInstalledApp(),
    persisted: input.persisted,
    // the screen of the device, not the window: the window is half as high while the keyboard is up
    screen: {
      width: length(window.screen.width || window.innerWidth),
      height: length(window.screen.height || window.innerHeight),
    },
    language: token(navigator.language, 20),
    timeZone: zoneToken(deviceZone()),
  },
  unsent: Math.max(0, Math.min(1_000_000, Math.round(input.unsent))),
  failures: recentErrors()
    .filter((failure) => FAILURE_CODE.test(failure.code) && REQUEST_ID.test(failure.requestId))
    .slice(0, MAX_FAILURES),
});
