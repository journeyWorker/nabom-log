import { DateTime } from "effect";
import type { Login } from "~/shared/api/index.ts";
import { m, type Say } from "~/shared/i18n/index.ts";
import { dateOf, formatShortWithYear } from "~/shared/lib/dates.ts";

const DEVICES: Readonly<Record<Login["device"], Say>> = {
  "android-phone": m.logins_device_android_phone,
  "android-tablet": m.logins_device_android_tablet,
  iphone: m.logins_device_iphone,
  ipad: m.logins_device_ipad,
  mac: m.logins_device_mac,
  windows: m.logins_device_windows,
  other: m.logins_device_other,
};

const BROWSERS: Readonly<Record<NonNullable<Login["browser"]>, Say>> = {
  chrome: m.logins_browser_chrome,
  safari: m.logins_browser_safari,
  samsung: m.logins_browser_samsung,
  edge: m.logins_browser_edge,
  firefox: m.logins_browser_firefox,
};

/** `Android 폰 · Chrome`; a browser nobody can tell is left out, and a device nobody can tell is that alone. */
export const nameOf = ({ device, browser }: Login): string =>
  browser === undefined || device === "other"
    ? DEVICES[device]()
    : m.logins_name({ device: DEVICES[device](), browser: BROWSERS[browser]() });

const dayOf = (at: number): string =>
  formatShortWithYear(dateOf(DateTime.toDateUtc(DateTime.makeUnsafe(at))));

/** The two days that tell logins of one name apart. */
export const daysOf = ({
  lastUsedAt,
  createdAt,
}: Login): { readonly lastUsed: string; readonly created: string } => ({
  lastUsed: dayOf(lastUsedAt),
  created: dayOf(createdAt),
});
