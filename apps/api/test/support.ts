import { signInAs, type StartedApi, testNow } from "../../../tools/test-support/api.ts";
import type { AnswerOf } from "./answers.ts";

/** A UUIDv7 made now: what a device or the CLI makes for each command. */
let tick = 0;

/** Each call is a millisecond later than the last, so ids sort in the order they were made, as a device's do. */
export const uuid7 = (at = testNow() + tick++): string => {
  const time = at.toString(16).padStart(12, "0");
  const random = crypto.randomUUID().replaceAll("-", "");
  return `${time.slice(0, 8)}-${time.slice(8)}-7${random.slice(0, 3)}-8${random.slice(3, 6)}-${random.slice(6, 18)}`;
};

export const itemId = (): string => `itm_${uuid7()}`;
export const inviteId = (): string => `inv_${uuid7()}`;

export interface Body<Data = unknown> {
  readonly ok: boolean;
  /** What a success answers (`AnswerOf`); a failure has none. */
  readonly data: Data;
  readonly error: {
    readonly code: string;
    readonly field?: string;
    readonly message: string;
    readonly retryable: boolean;
    readonly details?: { readonly reason: string };
  };
  readonly meta: {
    readonly requestId: string;
    readonly head?: number;
    readonly scopes?: ReadonlyArray<string>;
  };
}

export interface Reply<Data = unknown> {
  readonly status: number;
  readonly body: Body<Data>;
}

export interface Caller {
  /** A write: `Idempotency-Key` is made unless one is given. */
  write<Method extends "POST" | "PATCH" | "DELETE", const Path extends string>(
    method: Method,
    path: Path,
    input?: unknown,
    key?: string,
  ): Promise<Reply<AnswerOf<Method, Path>>>;
  /** A read with conditions. */
  query<const Path extends string>(
    path: Path,
    input?: unknown,
    search?: string,
  ): Promise<Reply<AnswerOf<"QUERY", Path>>>;
  get<const Path extends string>(path: Path): Promise<Reply<AnswerOf<"GET", Path>>>;
}

/** Calls the API as the person whose session cookie this is (none: nobody signed in). */
export const as = (
  api: StartedApi,
  cookie?: string,
  headers: Record<string, string> = {},
): Caller => {
  const send = async <Data>(
    method: string,
    path: string,
    init: { body?: unknown; key?: string } = {},
  ) => {
    const response = await fetch(`${api.url}${path}`, {
      method,
      headers: {
        ...(cookie === undefined ? {} : { cookie }),
        ...(init.body === undefined ? {} : { "content-type": "application/json" }),
        ...(init.key === undefined ? {} : { "idempotency-key": init.key }),
        ...headers,
      },
      ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
    });
    return { status: response.status, body: await response.json<Body<Data>>() };
  };
  return {
    write: (method, path, input, key = uuid7()) => send(method, path, { body: input, key }),
    query: (path, input = {}, search = "") => send("QUERY", `${path}${search}`, { body: input }),
    get: (path) => send("GET", path),
  };
};

export const MONTH = { where: { on: { $gte: "2026-11-01", $lte: "2026-11-30" } } };

/** A person of the app of their own: invited by the operator and signed in, so a test's rows are nobody else's. */
export const person = async (
  api: StartedApi,
  boss: string,
  name: string,
): Promise<{ readonly id: string; readonly cookie: string }> => {
  const email = `${name}@example.com`;
  await as(api, boss).write("POST", "/v1/invites", { id: inviteId(), email });
  const id = `usr_${name}`;
  return { id, cookie: await signInAs(api.db, { id, email }) };
};

/**
 * Writes `copies` more rows of a table like the one there is, with what `changed` names for the n-th (from 1): for a
 * test of what happens past many rows, which would otherwise spend its time asking for each.
 */
export const copyRows = (
  api: StartedApi,
  table: string,
  row: Readonly<Record<string, unknown>> | null,
  copies: number,
  changed: (n: number) => Readonly<Record<string, unknown>>,
) => {
  if (row === null) throw new Error(`no row of ${table} to copy`);
  return api.db.batch(
    Array.from({ length: copies }, (_, at) => {
      const next = { ...row, ...changed(at + 1) };
      const columns = Object.keys(next);
      return api.db
        .prepare(
          `INSERT INTO ${table} (${columns.map((column) => `"${column}"`).join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`,
        )
        .bind(...columns.map((column) => next[column]));
    }),
  );
};

/** The journal of a person, in order: what the tests read to see that a fact was recorded. */
export const journalOf = async (
  api: StartedApi,
  owner: string,
): Promise<ReadonlyArray<{ readonly type: string; readonly cause: string | null }>> =>
  (
    await api.db
      .prepare("SELECT type, cause FROM journal WHERE owner = ? ORDER BY seq")
      .bind(owner)
      .all<{ type: string; cause: string | null }>()
  ).results;

export const TODAY = "2026-11-25";

/** Who the journal of a person says made each change, in order: the person, or the number of a token. */
export const actorsOf = async (api: StartedApi, owner: string): Promise<ReadonlyArray<string>> =>
  (
    await api.db
      .prepare("SELECT actor FROM journal WHERE owner = ? ORDER BY seq")
      .bind(owner)
      .all<{ actor: string }>()
  ).results.map((row) => row.actor);
