/**
 * The Web Locks API (`navigator.locks`) as far as the app asks of it, for a page that has none (jsdom): `request(name,
 * callback)`, and with `{ ifAvailable } | { steal } | { signal }`. The lock is held until the callback's promise ends.
 * `ifAvailable` calls the callback with `null` while another holds it; `steal` takes it from the holder, whose own
 * `request` then ends with an `AbortError` while its callback goes on, as in a browser; any other request waits its turn,
 * until its `signal` aborts. The real API is proved in a real browser (`test/support/browser.ts`).
 */

interface Holder {
  readonly end: (reason: DOMException) => void;
}

const held = new Map<string, Holder>();
/* the requests waiting their turn for each name, the first to come first */
const queued = new Map<string, Array<() => void>>();

interface LockOptions {
  readonly ifAvailable?: boolean;
  readonly steal?: boolean;
  readonly signal?: AbortSignal;
}

type Callback<Result> = (lock: { readonly name: string } | null) => Result | Promise<Result>;

const take = <Result>(name: string, callback: Callback<Result>): Promise<Result> => {
  const { promise, resolve, reject } = Promise.withResolvers<Result>();
  const mine: Holder = { end: reject };
  held.set(name, mine);
  void Promise.resolve()
    .then(() => callback({ name }))
    .then(resolve, reject)
    .finally(() => {
      if (held.get(name) !== mine) return;
      held.delete(name);
      queued.get(name)?.shift()?.();
    });
  return promise;
};

const waitTurn = <Result>(
  name: string,
  callback: Callback<Result>,
  signal: AbortSignal | undefined,
): Promise<Result> => {
  const { promise, resolve, reject } = Promise.withResolvers<Result>();
  const queue = queued.get(name) ?? [];
  queued.set(name, queue);
  const turn = (): void => {
    signal?.removeEventListener("abort", leave);
    resolve(take(name, callback));
  };
  const leave = (): void => {
    queue.splice(queue.indexOf(turn), 1);
    reject(signal?.reason);
  };
  signal?.addEventListener("abort", leave, { once: true });
  queue.push(turn);
  return promise;
};

const locks = {
  request: <Result>(
    name: string,
    first: LockOptions | Callback<Result>,
    second?: Callback<Result>,
  ): Promise<Result> => {
    const options = typeof first === "function" ? {} : first;
    const callback = (typeof first === "function" ? first : second) as Callback<Result>;
    const current = held.get(name);
    if (current === undefined) return take(name, callback);
    if (options.ifAvailable === true) return Promise.resolve().then(() => callback(null));
    if (options.steal !== true) return waitTurn(name, callback, options.signal);
    held.delete(name);
    current.end(new DOMException("the lock was stolen", "AbortError"));
    return take(name, callback);
  },
};

/** The page has `navigator.locks` from now on; `removeLocks` takes it away and lets every lock go. */
export const installLocks = (): void => {
  held.clear();
  queued.clear();
  Object.defineProperty(navigator, "locks", { value: locks, configurable: true });
};

export const removeLocks = (): void => {
  held.clear();
  queued.clear();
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
