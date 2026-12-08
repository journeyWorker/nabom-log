/**
 * The real API answering the web's own requests: the app's adapters over a D1 and an R2 that miniflare starts, in this
 * process (`tools/test-support/api.ts`, the harness `apps/api/test` runs its own tests on). The paths the web writes are
 * relative, so a request is given the server's address and the cookie of the person the test acts as. Nothing of the
 * server is imitated: a rule the server has is the rule the test meets. A test of a screen over the mock server uses
 * `serveMock()` (`support/server.ts`) instead; one file uses one of the two.
 *
 * This is for a test that runs in Node (`// @vitest-environment node`): the harness starts workerd.
 *
 * The harness is loaded by a dynamic import on purpose, not a static one: it is typed for the Worker (`D1Database`,
 * `R2Bucket`) and drags the API's sources into the type-check, while the web project is checked with the browser's
 * types (`apps/web/tsconfig.json`; the Workers' types clash with them in `mocks/` and `src/`). The few things a test
 * here uses of it are named by `Harness` below.
 */
import { afterAll, beforeAll } from "vite-plus/test";
import { uuidv7 } from "~/shared/lib/ids.ts";
import { installFetchXhr } from "./fetch-xhr.ts";

/** What a web test uses of the harness's `StartedApi`. */
export interface RealApi {
  readonly url: string;
  readonly db: unknown;
  readonly media: {
    list(options: {
      readonly prefix: string;
    }): Promise<{ readonly objects: ReadonlyArray<{ readonly key: string }> }>;
  };
  /** Every unfinished job to its end: what the Workflows do between requests. */
  advanceAll(): Promise<number>;
  close(): Promise<void>;
}

interface Harness {
  startApi(): Promise<RealApi>;
  /** The instant the app in process believes it is (a fixed day of 2026): what an id's time must be near. */
  testNow(): number;
  signInAs(db: unknown, person: { readonly id: string; readonly email: string }): Promise<string>;
}

const HARNESS = new URL("../../../../tools/test-support/api.ts", import.meta.url).href;

/** A person of the app: who the server knows by `id`, and the session the web would hold. */
export interface Person {
  readonly id: string;
  readonly cookie: string;
}

export const serveRealApi = () => {
  let harness: Harness | undefined;
  let started: RealApi | undefined;
  let operator: string | undefined;
  let signedInAs: string | undefined;
  const unpatched = globalThis.fetch;
  let restoreXhr: (() => void) | undefined;

  const api = (): RealApi => {
    if (started === undefined) throw new Error("the real API is started in beforeAll");
    return started;
  };

  beforeAll(async () => {
    // dynamic on purpose: a static import puts the Worker-typed API sources into the web project's type-check (see above)
    harness = (await import(/* @vite-ignore */ HARNESS)) as Harness;
    started = await harness.startApi();
    operator = await harness.signInAs(started.db, {
      id: "usr_operator",
      email: "boss@example.com",
    });
    globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
      if (typeof input !== "string" || !input.startsWith("/")) return unpatched(input, init);
      const headers = new Headers(init?.headers);
      if (signedInAs !== undefined) headers.set("cookie", signedInAs);
      return unpatched(`${api().url}${input}`, { ...init, headers });
    }) as typeof fetch;
    restoreXhr = installFetchXhr();
  });

  afterAll(async () => {
    restoreXhr?.();
    globalThis.fetch = unpatched;
    await started?.close();
  });

  /* an id or a key a device makes carries the time it was made; the server refuses one from far ahead of its own clock,
     and its clock is the harness's fixed instant, not today's: so ids are made at that instant */
  const serverNow = (): number => (harness as Harness).testNow();

  return {
    api,
    /** A client-made id (`pho_<uuidv7>`) as the server in process will take it. */
    id: (prefix: string): string => `${prefix}_${uuidv7(serverNow())}`,
    /** An `Idempotency-Key` as the server in process will take it. */
    key: (): string => uuidv7(serverNow()),
    /** A person the operator invited and who is signed in, as `<name>@example.com`. */
    person: async (name: string): Promise<Person> => {
      const email = `${name}@example.com`;
      const invited = await unpatched(`${api().url}/v1/invites`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "idempotency-key": uuidv7(serverNow()),
          cookie: operator ?? "",
        },
        body: JSON.stringify({ id: `inv_${uuidv7(serverNow())}`, email }),
      });
      if (invited.status !== 200) throw new Error(`the invite was refused: ${invited.status}`);
      const id = `usr_${name}`;
      return { id, cookie: await (harness as Harness).signInAs(api().db, { id, email }) };
    },
    /** From here on the web's requests are this person's. */
    actAs: (person: Person): void => {
      signedInAs = person.cookie;
    },
  };
};
