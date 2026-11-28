/**
 * The Web Locks API (`navigator.locks`) as far as the app asks of it, for a page that has none (jsdom): `request(name,
 * { ifAvailable } | { steal }, callback)`. The lock is held until the callback's promise ends. `ifAvailable` calls the
 * callback with `null` while another holds it; `steal` takes it from the holder, whose own `request` then ends with an
 * `AbortError` while its callback goes on, as in a browser. A request that would wait its turn is not something the app
 * makes, and is refused here rather than guessed at. The real API is proved in a real browser (`test/support/browser.ts`).
 */

interface Holder {
  readonly end: (reason: DOMException) => void;
}

const held = new Map<string, Holder>();

interface LockOptions {
  readonly ifAvailable?: boolean;
  readonly steal?: boolean;
}

const locks = {
  request: async <Result>(
    name: string,
    options: LockOptions,
    callback: (lock: { readonly name: string } | null) => Result | Promise<Result>,
  ): Promise<Result | undefined> => {
    const current = held.get(name);
    if (current !== undefined) {
      if (options.ifAvailable === true) return callback(null);
      if (options.steal !== true) throw new Error("the fake locks do not queue a request");
      held.delete(name);
      current.end(new DOMException("the lock was stolen", "AbortError"));
    }
    const { promise, resolve, reject } = Promise.withResolvers<Result | undefined>();
    const mine: Holder = { end: reject };
    held.set(name, mine);
    void Promise.resolve()
      .then(() => callback({ name }))
      .then(resolve, reject)
      .finally(() => {
        if (held.get(name) === mine) held.delete(name);
      });
    return promise;
  },
};

/** The page has `navigator.locks` from now on; `removeLocks` takes it away and lets every lock go. */
export const installLocks = (): void => {
  held.clear();
  Object.defineProperty(navigator, "locks", { value: locks, configurable: true });
};

export const removeLocks = (): void => {
  held.clear();
  Reflect.deleteProperty(navigator, "locks");
};

/**
 * A window that holds the lock of `name` and never lets go (a tab the browser froze). Resolves once it holds it;
 * `release` lets it go, as the tab closing does.
 */
export const holdLock = async (name: string): Promise<{ readonly release: () => void }> => {
  const { promise: forever, resolve: release } = Promise.withResolvers<void>();
  const { promise: holding, resolve: begun } = Promise.withResolvers<void>();
  // the lock is taken from this window (`steal`): its request ends with an AbortError, which is the end that is wanted
  void locks
    .request(name, { ifAvailable: true }, () => {
      begun();
      return forever;
    })
    .catch(() => undefined);
  await holding;
  return { release };
};
