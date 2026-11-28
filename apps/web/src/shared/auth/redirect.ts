/**
 * Where a person goes after signing in: the address they asked for before the login screen stopped them, carried in
 * `?redirect=` of the login address and given to the sign-in as its `callbackURL`. It is read from an address anyone
 * can write, so only a path of this app passes (an open redirect would send a signed-in person anywhere): it starts
 * with one `/`, has no backslash or control character (a browser reads `/\host` and `/<tab>/host` as `//host`), and
 * stays on this origin when resolved. The login screens themselves are not a place to go to.
 */
const ORIGIN = "https://nabom.invalid";

const hasUnsafeCharacter = (value: string): boolean => {
  for (const character of value) {
    const code = character.codePointAt(0) ?? 0;
    if (character === "\\" || code <= 0x1f || code === 0x7f) return true;
  }
  return false;
};

/** The path (with its query and hash) to go to, or none when `value` is not an address inside this app. */
export const safeRedirect = (value: unknown): string | undefined => {
  if (typeof value !== "string") return undefined;
  if (!value.startsWith("/") || value.startsWith("//") || hasUnsafeCharacter(value))
    return undefined;
  try {
    const resolved = new URL(value, ORIGIN);
    if (resolved.origin !== ORIGIN) return undefined;
    if (resolved.pathname === "/login" || resolved.pathname.startsWith("/login/")) return undefined;
    return value;
  } catch {
    // failure-policy: an address the browser cannot read is not an address to go to
    return undefined;
  }
};

/**
 * The search of every login address: `?redirect=` when it is an address of this app, and an explicit `undefined`
 * otherwise (the router keeps a key the validator leaves out, as it was written in the address).
 */
export const loginSearch = (
  search: Record<string, unknown>,
): { redirect?: string | undefined } => ({
  redirect: safeRedirect(search["redirect"]),
});
