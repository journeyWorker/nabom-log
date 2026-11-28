/**
 * The keys the app keeps in the browser's own storage for one person: `nabom.<what>.<owner>`, the person's id last, so
 * another person never reads them and a sign-out finds them without a list of what the app keeps (a key made with
 * `personalKey` goes with the person; a key of the device, `nabom.prefs.v1`, has no person in it and stays).
 */
const PREFIX = "nabom.";

/** The key of `what` (one word) for `owner`. */
export const personalKey = (what: string, owner: string): string => `${PREFIX}${what}.${owner}`;

const belongsTo = (key: string, owner: string): boolean => {
  if (!key.startsWith(PREFIX)) return false;
  const rest = key.slice(PREFIX.length);
  const dot = rest.indexOf(".");
  return dot > 0 && rest.slice(dot + 1) === owner;
};

/** Every key of `owner`'s in `localStorage` and `sessionStorage` is taken away. */
export const forgetPersonalKeys = (owner: string): void => {
  for (const storage of [localStorage, sessionStorage]) {
    try {
      const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index));
      for (const key of keys) if (key !== null && belongsTo(key, owner)) storage.removeItem(key);
    } catch {
      // failure-policy: a browser that does not let the page read its storage has nothing of the person to take away
    }
  }
};
