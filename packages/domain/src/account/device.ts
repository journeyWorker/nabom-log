/** What a login's device is called: picked from the browser's user agent, which itself is never answered. */
export const LOGIN_DEVICES = [
  "android-phone",
  "android-tablet",
  "iphone",
  "ipad",
  "mac",
  "windows",
  "other",
] as const;
export type LoginDevice = (typeof LOGIN_DEVICES)[number];

export const LOGIN_BROWSERS = ["chrome", "safari", "samsung", "edge", "firefox"] as const;
export type LoginBrowser = (typeof LOGIN_BROWSERS)[number];

// every Chromium browser also says "Chrome" and "Safari", so the ones with a name of their own are asked first
const browserOf = (agent: string): LoginBrowser | undefined => {
  if (/Edg(?:e|A|iOS)?\//.test(agent)) return "edge";
  if (agent.includes("SamsungBrowser/")) return "samsung";
  if (/(?:Firefox|FxiOS)\//.test(agent)) return "firefox";
  // browsers this app has no name for: calling them Chrome would point at the wrong login
  if (/(?:OPR|OPiOS|Whale)\//.test(agent)) return undefined;
  if (/(?:Chrome|CriOS)\//.test(agent)) return "chrome";
  return agent.includes("Version/") && agent.includes("Safari/") ? "safari" : undefined;
};

/** The device and, when it can be told, the browser of a user agent; no user agent is a device nobody knows. */
export const describeAgent = (
  agent = "",
): { readonly device: LoginDevice; readonly browser?: LoginBrowser } => {
  // an iPhone says "like Mac OS X", so the phones and tablets are asked before the computers
  const device: LoginDevice = agent.includes("iPad")
    ? "ipad"
    : agent.includes("iPhone")
      ? "iphone"
      : agent.includes("Android")
        ? agent.includes("Mobile")
          ? "android-phone"
          : "android-tablet"
        : agent.includes("Macintosh")
          ? "mac"
          : agent.includes("Windows")
            ? "windows"
            : "other";
  const browser = browserOf(agent);
  return browser === undefined ? { device } : { device, browser };
};
