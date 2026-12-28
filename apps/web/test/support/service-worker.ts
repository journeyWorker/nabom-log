/**
 * A browser's service worker, to the extent a build's `sw.js` needs one: the built file (and the script it
 * imports) is run in a `vm` context whose `self` has what a worker has (`caches`, `clients`, `registration`,
 * `skipWaiting`, `importScripts`, `fetch`), and the events a browser sends it (`install`, `activate`, `fetch`,
 * `message`) are dispatched. The network is a stand-in that answers from the build's files and, for the server's paths,
 * with a marked answer; it can be cut. Nothing here knows what the worker is meant to do: it only is the browser.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";

const ORIGIN = "https://nabom.test";

/** A worker's `Request`: an address that is not whole is taken from where the worker is (`/sw.js`), as a browser does. */
class WorkerRequest extends Request {
  constructor(input: RequestInfo | URL, init?: RequestInit) {
    super(typeof input === "string" ? new URL(input, `${ORIGIN}/sw.js`).href : input, init);
  }
}

type Listener = (event: object) => void;

/** One of the browser's caches: entries by the full address of the request, answered with a copy. */
class FakeCache {
  readonly entries = new Map<string, Response>();

  put = async (request: RequestInfo | URL, response: Response): Promise<void> => {
    this.entries.set(new WorkerRequest(request).url, response);
  };

  match = async (
    request: RequestInfo | URL,
    options: { readonly ignoreSearch?: boolean } = {},
  ): Promise<Response | undefined> => {
    const wanted = new URL(new WorkerRequest(request).url);
    for (const [url, response] of this.entries) {
      const held = new URL(url);
      const same =
        options.ignoreSearch === true
          ? held.origin + held.pathname === wanted.origin + wanted.pathname
          : url === wanted.href;
      if (same) return response.clone();
    }
    return undefined;
  };

  keys = async (): Promise<ReadonlyArray<Request>> =>
    [...this.entries.keys()].map((url) => new WorkerRequest(url));

  delete = async (request: RequestInfo | URL): Promise<boolean> =>
    this.entries.delete(new WorkerRequest(request).url);
}

/** The caches of a device: they outlive the worker, one that was cut and one of an older build alike. */
export type DeviceCaches = Map<string, FakeCache>;
export const emptyCaches = (): DeviceCaches => new Map();

/** The scope of the worker, which the names of its caches end with. */
export const SCOPE = `${ORIGIN}/`;

/** The device already has these files in the cache `name`, by their paths. */
export const keepIn = async (
  caches: DeviceCaches,
  name: string,
  paths: ReadonlyArray<string>,
): Promise<void> => {
  const held = caches.get(name) ?? new FakeCache();
  caches.set(name, held);
  for (const path of paths) await held.put(`${ORIGIN}${path}`, new Response("kept before"));
};

/** What a request came to: the worker answered it, or it went on to the network as the browser does when the worker does not. */
export interface Answered {
  readonly by: "worker" | "network";
  readonly response: Response;
}

export interface Worker {
  /** The browser installs the worker, and waits for it to finish. */
  install(): Promise<void>;
  /** The browser activates the worker, and waits for it to finish. */
  activate(): Promise<void>;
  /** The page asks the worker something with `postMessage`. */
  message(data: unknown): void;
  /** A request the page makes; `navigate` is the address bar or a link. Rejects as the browser does when the network is cut and nothing answered. */
  request(
    url: string,
    options?: { readonly method?: string; readonly navigate?: boolean },
  ): Promise<Answered>;
  /** The path of every request that is in any cache, without the revision a precache adds to its address. */
  cached(): ReadonlyArray<string>;
  /** The addresses the network was asked for, in order. */
  readonly asked: ReadonlyArray<string>;
  /** How many times the worker took over the page at once (`skipWaiting`). */
  readonly skipped: () => number;
  /** How many times the worker claimed the open pages. */
  readonly claimed: () => number;
  /** The connection comes and goes. */
  online(on: boolean): void;
  /** From here on the server answers a file of the build this way (a failure, a page in its place). */
  answers(path: string, answer: () => Response): void;
  /** From here on no request is answered before what `until` gives for its path is over. */
  holds(until: (path: string) => Promise<void>): void;
}

/** A path of the build's files to the file, or none. */
const fileOf = (dist: string, pathname: string): Buffer | undefined => {
  const name = pathname === "/" ? "index.html" : pathname.slice(1);
  if (name.includes("..")) return undefined;
  try {
    return readFileSync(join(dist, name));
  } catch {
    // failure-policy: a path the build has no file for is a 404 of the stand-in network, not an error of the test
    return undefined;
  }
};

/** The events a worker is sent: the runtime asks `instanceof FetchEvent`, so they are classes of the worker's scope. */
class ExtendableEvent {}
class FetchEvent extends ExtendableEvent {}

const SERVER_PATH = /^\/(v1|api|mcp)(\/|$)/;

/** The stand-in network: the build's files, the server's answer for its paths, and nothing when it is cut. */
const networkOf =
  (
    dist: string,
    state: {
      on: boolean;
      asked: Array<string>;
      readonly answers: Map<string, () => Response>;
      hold: (path: string) => Promise<void>;
    },
  ) =>
  async (input: RequestInfo | URL): Promise<Response> => {
    const request = new WorkerRequest(input);
    state.asked.push(request.url);
    if (!state.on) throw new TypeError("the network is cut");
    const { pathname } = new URL(request.url);
    await state.hold(pathname);
    if (SERVER_PATH.test(pathname))
      return Response.json({ ok: true, data: "from the server" }, { status: 200 });
    const answer = state.answers.get(pathname);
    if (answer !== undefined) return answer();
    const file = fileOf(dist, pathname);
    return file === undefined
      ? new Response("not found", { status: 404 })
      : new Response(file as BufferSource, {
          status: 200,
          headers: pathname.endsWith(".json") ? { "Content-Type": "application/json" } : {},
        });
  };

/** A request as the browser makes it; a navigation is a request whose `mode` is `navigate`, which a script cannot construct. */
const requestFor = (url: string, method: string, navigate: boolean): Request => {
  const request = new WorkerRequest(new URL(url, ORIGIN), { method });
  if (!navigate) return request;
  return new Proxy(request, {
    get: (target, property) => {
      if (property === "mode") return "navigate";
      const value: unknown = Reflect.get(target, property, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
};

/**
 * Starts the worker of the build in `dist` on a device with the caches `stores`: its script is read and run, no event has
 * reached it yet. A turn of the event loop passes first, as it does before a browser sends the first event.
 */
export const startWorker = async (
  dist: string,
  stores: DeviceCaches = emptyCaches(),
): Promise<Worker> => {
  const listeners = new Map<string, Array<Listener>>();
  const net = {
    on: true,
    asked: [] as Array<string>,
    answers: new Map<string, () => Response>(),
    hold: async (_path: string): Promise<void> => {},
  };
  let skipped = 0;
  let claimed = 0;

  const scope = {
    ExtendableEvent,
    FetchEvent,
    URL,
    URLSearchParams,
    Request: WorkerRequest,
    Response,
    Headers,
    TextEncoder,
    TextDecoder,
    AbortController,
    console,
    setTimeout,
    clearTimeout,
    queueMicrotask,
    fetch: networkOf(dist, net),
    location: new URL(`${ORIGIN}/sw.js`),
    registration: { scope: SCOPE },
    clients: {
      claim: async () => {
        claimed += 1;
      },
      matchAll: async () => [],
    },
    skipWaiting: async () => {
      skipped += 1;
    },
    caches: {
      open: async (name: string) => {
        const held = stores.get(name) ?? new FakeCache();
        stores.set(name, held);
        return held;
      },
      keys: async () => [...stores.keys()],
      delete: async (name: string) => stores.delete(name),
      has: async (name: string) => stores.has(name),
      match: async (request: RequestInfo | URL) => {
        for (const held of stores.values()) {
          const found = await held.match(request);
          if (found !== undefined) return found;
        }
        return undefined;
      },
    },
    addEventListener: (type: string, listener: Listener) => {
      listeners.set(type, [...(listeners.get(type) ?? []), listener]);
    },
    importScripts: (...urls: ReadonlyArray<string>) => {
      for (const url of urls) {
        const { pathname } = new URL(url, ORIGIN);
        vm.runInContext(readFileSync(join(dist, pathname.slice(1)), "utf8"), context, {
          filename: pathname,
        });
      }
    },
  };
  const context = vm.createContext({ ...scope });
  vm.runInContext("this.self = this", context);
  vm.runInContext(readFileSync(join(dist, "sw.js"), "utf8"), context, { filename: "sw.js" });
  await new Promise<void>((done) => setImmediate(done));

  /** An event the worker may keep the browser waiting for (`waitUntil`) or answer with (`respondWith`). */
  const dispatch = async (
    type: string,
    event: object,
  ): Promise<{ readonly answer: Promise<Response> | undefined }> => {
    const waiting: Array<Promise<unknown>> = [];
    let answer: Promise<Response> | undefined;
    const full = Object.assign(type === "fetch" ? new FetchEvent() : new ExtendableEvent(), event, {
      type,
      waitUntil: (work: Promise<unknown>) => void waiting.push(work),
      respondWith: (response: Promise<Response>) => {
        answer = Promise.resolve(response);
      },
    });
    for (const listener of listeners.get(type) ?? []) listener(full);
    await Promise.all(waiting);
    return { answer };
  };

  return {
    install: async () => {
      await dispatch("install", {});
    },
    activate: async () => {
      await dispatch("activate", {});
    },
    message: (data) => {
      listeners.get("message")?.forEach((listener) => listener({ data }));
    },
    request: async (url, options = {}) => {
      const request = requestFor(url, options.method ?? "GET", options.navigate === true);
      const { answer } = await dispatch("fetch", {
        request,
        clientId: "",
        resultingClientId: "",
        preloadResponse: Promise.resolve(undefined),
      });
      // a request the worker leaves alone goes to the network, as the browser does
      if (answer === undefined) return { by: "network", response: await scope.fetch(request.url) };
      return { by: "worker", response: await answer };
    },
    cached: () =>
      [...stores.values()]
        .flatMap((held) => [...held.entries.keys()])
        .map((url) => new URL(url).pathname),
    get asked() {
      return net.asked;
    },
    skipped: () => skipped,
    claimed: () => claimed,
    online: (on) => {
      net.on = on;
    },
    answers: (path, answer) => void net.answers.set(path, answer),
    holds: (until) => {
      net.hold = until;
    },
  };
};
