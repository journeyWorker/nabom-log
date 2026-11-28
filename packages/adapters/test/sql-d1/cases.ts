/**
 * The eight scenarios of `app.commit` (`.canon/specs/kind=feature/area=app/commit.feature`) as plain Effect programs over
 * a `D1Database`. The local suite runs them on miniflare's D1 and `tools/remote-suite` runs the same module on the real
 * one, so this file imports nothing of node or of the test runner. Every case uses owners of its own (random ids), so the
 * append-only journal never needs a cleanup, and takes its time from a fixed `Clock` it provides to `commit`.
 */
import { D1Client } from "@effect/sql-d1/D1Client";
import { TrialItemAddedData } from "@nabom/domain";
import { InputInvalid } from "@nabom/kernel";
import { Cause, Clock, Effect, Result, Schema } from "effect";
import { commit, SqlD1 } from "../../src/index.ts";
import { causeMessage } from "../../src/sql-d1/errors.ts";

export class CaseFailure extends Schema.TaggedError<CaseFailure>()("CaseFailure", {
  message: Schema.String,
}) {}

/** One scenario: its name starts with the scenario id; `run` answers a line of what it measured, or fails. */
export interface Case {
  readonly name: string;
  readonly run: (db: D1Database) => Effect.Effect<string, unknown>;
}

export interface CaseReport {
  readonly name: string;
  readonly ok: boolean;
  readonly ms: number;
  readonly detail: string;
}

const check = (ok: boolean, message: string): Effect.Effect<void, CaseFailure> =>
  ok ? Effect.void : Effect.fail(new CaseFailure({ message }));

const DAY = 86_400_000;
/** The server's "now" of every case: the Clock `commit` reads says this unless a case moves it. */
const BASE = Date.UTC(2026, 10, 25, 12, 0, 0);

const clockAt = (ms: number): Clock.Clock => ({
  currentTimeMillisUnsafe: () => ms,
  currentTimeMillis: Effect.succeed(ms),
  currentTimeNanosUnsafe: () => BigInt(ms) * 1_000_000n,
  currentTimeNanos: Effect.succeed(BigInt(ms) * 1_000_000n),
  monotonicTimeNanosUnsafe: () => 0n,
  monotonicTimeNanos: Effect.succeed(0n),
  sleep: () => Effect.void,
});

const hex = (bytes: number): string =>
  Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");

/** A UUIDv7 made at `ms` (RFC 9562): 48 bits of time, version 7, variant 10, the rest random. */
const keyAt = (ms: number): string => {
  const time = ms.toString(16).padStart(12, "0");
  const random = hex(10);
  const variant = "89ab".charAt(Number.parseInt(random.charAt(0), 16) % 4);
  return `${time.slice(0, 8)}-${time.slice(8)}-7${random.slice(1, 4)}-${variant}${random.slice(4, 7)}-${random.slice(7, 19)}`;
};

const newOwner = (): string => `own_${hex(8)}`;

const ItemResult = Schema.Struct({ itemId: Schema.String });
const encodePayload = Schema.encodeEffect(Schema.fromJsonString(TrialItemAddedData));

interface AddInput {
  readonly name: string;
  readonly on: string;
}

/** What a plan did: how many times `commit` called it. A retry from the top calls it again. */
interface Counter {
  plans: number;
}

/** One `trial-items.add` command: an event and an insert into the projection, at the server time `nowMs`. */
const add = (
  owner: string,
  key: string,
  input: AddInput,
  nowMs: number,
  counter: Counter = { plans: 0 },
  extraStatements: ReadonlyArray<{
    readonly sql: string;
    readonly params: ReadonlyArray<unknown>;
  }> = [],
) =>
  commit({
    owner,
    port: "trial/Trial",
    method: "trial-items.add",
    key,
    input,
    result: ItemResult,
    plan: () =>
      Effect.gen(function* () {
        counter.plans += 1;
        const itemId = `tri_${hex(8)}`;
        const payload = yield* encodePayload({
          name: input.name,
          on: input.on,
          status: "open",
        }).pipe(Effect.orDie);
        return {
          events: [
            {
              id: `evt_${hex(8)}`,
              type: "trial/ItemAdded" as const,
              subject: { kind: "trial-item", id: itemId },
              occurredAt: input.on,
              actor: owner,
              schemaVersion: 1,
              payload,
            },
          ],
          statements: [
            {
              sql: 'INSERT INTO trial_items (id, name, "on", status) VALUES (?, ?, ?, ?)',
              params: [itemId, input.name, input.on, "open"],
            },
            ...extraStatements,
          ],
          result: { itemId },
        };
      }),
  }).pipe(Effect.provideService(Clock.Clock, clockAt(nowMs)));

const rowsOf = <A extends object>(sql: string, params: ReadonlyArray<unknown>) =>
  Effect.gen(function* () {
    const client = yield* D1Client;
    return yield* client.unsafe<A>(sql, params);
  }).pipe(Effect.orDie);

const countOf = (sql: string, params: ReadonlyArray<unknown>) =>
  rowsOf<{ n: number }>(sql, params).pipe(Effect.map((rows) => rows[0]?.n ?? -1));

const journalCount = (owner: string) =>
  countOf("SELECT count(*) AS n FROM journal WHERE owner = ?", [owner]);
const idempotencyCount = (owner: string) =>
  countOf("SELECT count(*) AS n FROM idempotency WHERE owner = ?", [owner]);

const seqsOf = (owner: string) =>
  rowsOf<{ seq: number }>("SELECT seq FROM journal WHERE owner = ? ORDER BY seq", [owner]).pipe(
    Effect.map((rows) => rows.map((row) => row.seq)),
  );

/** The failure of an effect that has to fail; an effect that succeeds is a failed case. */
const failure = <A, E, R>(effect: Effect.Effect<A, E, R>, what: string) =>
  effect.pipe(
    Effect.result,
    Effect.flatMap((result) =>
      Result.isFailure(result)
        ? Effect.succeed(result.failure)
        : Effect.fail(new CaseFailure({ message: `${what} succeeded, it had to fail` })),
    ),
  );

const tagOf = (error: unknown): string =>
  typeof error === "object" && error !== null && "_tag" in error
    ? String(error._tag)
    : String(error);

const journalRow = (owner: string, seq: number, id: string) =>
  Effect.gen(function* () {
    const client = yield* D1Client;
    return client.unsafe(
      "INSERT INTO journal (owner, seq, id, module, type, subject_kind, subject_id, occurred_at, recorded_at, actor, schema_version, cause, payload) VALUES (?, ?, ?, 'trial', 'trial/ItemAdded', 'trial-item', ?, NULL, ?, ?, 1, NULL, '{}')",
      [owner, seq, id, id, BASE, owner],
    );
  });

const definition = (name: string, body: Effect.Effect<string, unknown, D1Client>): Case => ({
  name,
  run: (db) => body.pipe(Effect.provide(SqlD1(db))),
});

const input = { name: "산책", on: "2026-11-25" } as const;

/**
 * One `trial-items.add` command at the real time with a random owner and a fresh key: the write whose CPU time the
 * remote suite measures (`POST /commit-once`). It builds its D1 client layer per call, as a request would.
 */
export const commitOnce = (db: D1Database) =>
  Effect.gen(function* () {
    const now = yield* Clock.currentTimeMillis;
    return yield* add(newOwner(), keyAt(now), input, now);
  }).pipe(Effect.provide(SqlD1(db)));

export const cases: ReadonlyArray<Case> = [
  definition(
    "app.commit.01: 같은 key로 다시 보낸 command는 저장된 결과를 받고 한 번만 적용된다",
    Effect.gen(function* () {
      const owner = newOwner();
      const key = keyAt(BASE);
      const counter: Counter = { plans: 0 };
      const first = yield* add(owner, key, input, BASE, counter);
      const again = yield* add(owner, key, input, BASE + 1000, counter);
      yield* check(again.itemId === first.itemId, "the retry did not get the stored result");
      yield* check(
        counter.plans === 1,
        `the command was planned ${counter.plans} times, once was due`,
      );
      yield* check(
        (yield* journalCount(owner)) === 1,
        "the journal does not hold exactly one event",
      );
      yield* check(
        (yield* idempotencyCount(owner)) === 1,
        "there is not exactly one idempotency record",
      );
      return "one event, the retry answered with the stored result without running the plan";
    }),
  ),
  definition(
    "app.commit.02: 같은 key에 다른 입력은 OPERATION_REUSED로 거절된다",
    Effect.gen(function* () {
      const owner = newOwner();
      const key = keyAt(BASE);
      yield* add(owner, key, input, BASE);
      const counter: Counter = { plans: 0 };
      const error = yield* failure(
        add(owner, key, { name: "독서", on: "2026-11-25" }, BASE, counter),
        "reuse of a key",
      );
      yield* check(
        tagOf(error) === "OperationReused",
        `refused with ${tagOf(error)}, not OperationReused`,
      );
      yield* check(counter.plans === 0, "the other input was planned");
      yield* check((yield* journalCount(owner)) === 1, "something more was written to the journal");
      yield* check(
        (yield* idempotencyCount(owner)) === 1,
        "something more was written to the idempotency table",
      );
      return "OperationReused, nothing more written";
    }),
  ),
  definition(
    "app.commit.03: 같은 key의 동시 요청은 하나만 적용되고 나머지는 저장된 결과를 받는다",
    Effect.gen(function* () {
      const owner = newOwner();
      const key = keyAt(BASE);
      const counter: Counter = { plans: 0 };
      const results = yield* Effect.forEach(
        Array.from({ length: 5 }, () => 0),
        () => add(owner, key, input, BASE, counter),
        { concurrency: "unbounded" },
      );
      const ids = new Set(results.map((result) => result.itemId));
      yield* check(ids.size === 1, `the five callers got ${ids.size} different results`);
      yield* check(
        (yield* journalCount(owner)) === 1,
        "the journal does not hold exactly one event",
      );
      yield* check(
        (yield* idempotencyCount(owner)) === 1,
        "there is not exactly one idempotency record",
      );
      return `5 parallel callers, one event, one result; the plan ran ${counter.plans} times`;
    }),
  ),
  definition(
    "app.commit.04: 다른 key의 동시 요청은 재시도로 모두 적용되고 seq가 빈틈없다",
    Effect.gen(function* () {
      // The retry budget is 3 attempts. A failed attempt means another command took its `seq` after it read the head,
      // and the next attempt reads after that command, so a caller fails k times only if k other commands committed.
      // Among 3 callers a caller fails at most twice: all 3 commit. Among 5 it can fail 3 times: some may be
      // StoreUnavailable, which the contract allows; what it never allows is a gap, a duplicate or a lost write.
      const burst = (n: number) =>
        Effect.gen(function* () {
          const owner = newOwner();
          const counter: Counter = { plans: 0 };
          const results = yield* Effect.forEach(
            Array.from({ length: n }, (_, index) => index),
            (index) =>
              add(
                owner,
                keyAt(BASE + index),
                { name: `일정 ${index}`, on: "2026-11-25" },
                BASE,
                counter,
              ).pipe(Effect.result),
            { concurrency: "unbounded" },
          );
          const failures = results.filter(Result.isFailure).map((result) => tagOf(result.failure));
          const committed = n - failures.length;
          yield* check(
            failures.every((tag) => tag === "StoreUnavailable"),
            `a caller failed with ${failures.join(", ")}, only StoreUnavailable is allowed`,
          );
          const seqs = yield* seqsOf(owner);
          yield* check(
            seqs.length === committed && seqs.every((seq, index) => seq === index + 1),
            `seq is ${seqs.join(",")} for ${committed} committed commands: it has a gap or a duplicate`,
          );
          yield* check(
            (yield* idempotencyCount(owner)) === committed,
            "idempotency records and commits differ",
          );
          return { committed, plans: counter.plans };
        });
      const three = yield* burst(3);
      yield* check(
        three.committed === 3,
        `only ${three.committed} of 3 parallel commands committed`,
      );
      const five = yield* burst(5);
      return `N=3: 3 of 3 committed (${three.plans} plan runs); N=5: ${five.committed} of 5 committed, ${5 - five.committed} StoreUnavailable (${five.plans} plan runs)`;
    }),
  ),
  definition(
    "app.commit.05: batch가 중간에 실패하면 아무 행도 남지 않는다",
    Effect.gen(function* () {
      const client = yield* D1Client;
      // the batch itself: its first statement is a fresh idempotency row, its second takes a (owner, seq) that exists
      const rawOwner = newOwner();
      yield* client.batch([yield* journalRow(rawOwner, 1, `evt_${hex(8)}`)]).pipe(Effect.orDie);
      const rawKey = keyAt(BASE);
      const refused = yield* failure(
        client.batch([
          client.unsafe(
            "INSERT INTO idempotency (owner, port, method, key, input, result, committed_at) VALUES (?, 'p', 'm', ?, '{}', '{}', ?)",
            [rawOwner, rawKey, BASE],
          ),
          yield* journalRow(rawOwner, 1, `evt_${hex(8)}`),
        ]),
        "a batch whose second statement breaks a unique constraint",
      );
      yield* check(
        causeMessage(refused).includes("UNIQUE constraint failed"),
        `refused for ${causeMessage(refused)}`,
      );
      yield* check(
        (yield* idempotencyCount(rawOwner)) === 0,
        "the first statement's idempotency row stayed",
      );
      yield* check((yield* journalCount(rawOwner)) === 1, "the journal changed");
      // the same through `commit`: its projection statement (the last of its batch) takes an id that exists
      const owner = newOwner();
      const takenId = `tri_${hex(8)}`;
      const taken = {
        sql: 'INSERT INTO trial_items (id, name, "on", status) VALUES (?, ?, ?, ?)',
        params: [takenId, "있던 것", "2026-11-25", "open"],
      };
      yield* client.batch([client.unsafe(taken.sql, taken.params)]).pipe(Effect.orDie);
      const counter: Counter = { plans: 0 };
      const error = yield* failure(
        add(owner, keyAt(BASE), input, BASE, counter, [taken]),
        "a commit that breaks a unique constraint",
      );
      yield* check(
        tagOf(error) === "StoreUnavailable",
        `refused with ${tagOf(error)}, not StoreUnavailable`,
      );
      yield* check(
        counter.plans === 3,
        `the command was planned ${counter.plans} times, 3 attempts were due`,
      );
      yield* check((yield* idempotencyCount(owner)) === 0, "an idempotency row stayed");
      yield* check((yield* journalCount(owner)) === 0, "an event stayed");
      return "a refused batch leaves no idempotency row and no event; commit retried 3 times and answered StoreUnavailable";
    }),
  ),
  definition(
    "app.commit.06: 기록이 지워진 뒤 89일보다 오래된 key는 OPERATION_EXPIRED로 거절된다",
    Effect.gen(function* () {
      const owner = newOwner();
      const key = keyAt(BASE);
      yield* add(owner, key, input, BASE);
      // the cron that keeps records for 90 days has run: the record is gone, the event is not
      const client = yield* D1Client;
      yield* client.unsafe("DELETE FROM idempotency WHERE owner = ?", [owner]).pipe(Effect.orDie);
      const counter: Counter = { plans: 0 };
      const error = yield* failure(
        add(owner, key, input, BASE + 90 * DAY, counter),
        "a key older than 89 days without a record",
      );
      yield* check(
        tagOf(error) === "OperationExpired",
        `refused with ${tagOf(error)}, not OperationExpired`,
      );
      yield* check(counter.plans === 0, "the command was run");
      yield* check((yield* journalCount(owner)) === 1, "the journal changed");
      yield* check((yield* idempotencyCount(owner)) === 0, "an idempotency row was written");
      return "OperationExpired, not run, nothing written";
    }),
  ),
  definition(
    "app.commit.07: 서버보다 24시간 넘게 앞선 key는 INPUT_INVALID로 거절된다",
    Effect.gen(function* () {
      const owner = newOwner();
      const counter: Counter = { plans: 0 };
      const error = yield* failure(
        add(owner, keyAt(BASE + DAY + 1000), input, BASE, counter),
        "a key made ahead of the clock",
      );
      yield* check(error instanceof InputInvalid, `refused with ${tagOf(error)}, not InputInvalid`);
      yield* check(
        error instanceof InputInvalid && error.field === "idempotencyKey",
        "the field is not idempotencyKey",
      );
      yield* check(counter.plans === 0, "the command was run");
      yield* check((yield* journalCount(owner)) === 0, "an event was written");
      yield* check((yield* idempotencyCount(owner)) === 0, "an idempotency row was written");
      return "InputInvalid on idempotencyKey, nothing written";
    }),
  ),
  definition(
    "app.commit.08: journal의 UPDATE와 DELETE는 trigger가 거절한다",
    Effect.gen(function* () {
      const client = yield* D1Client;
      const owner = newOwner();
      yield* add(owner, keyAt(BASE), input, BASE);
      yield* add(owner, keyAt(BASE + 1), { name: "독서", on: "2026-11-25" }, BASE);
      const before = yield* rowsOf<{ seq: number; actor: string; payload: string }>(
        "SELECT seq, actor, payload FROM journal WHERE owner = ? ORDER BY seq",
        [owner],
      );
      const refuse = (statement: string, params: ReadonlyArray<unknown>, what: string) =>
        failure(client.batch([client.unsafe(statement, params)]), what).pipe(
          Effect.flatMap((error) =>
            check(
              causeMessage(error).includes("journal is append-only"),
              `${what} was refused for ${causeMessage(error)}`,
            ),
          ),
        );
      yield* refuse(
        "UPDATE journal SET payload = '{}' WHERE owner = ?",
        [owner],
        "an UPDATE of the payload",
      );
      yield* refuse(
        "UPDATE journal SET actor = 'x' WHERE owner = ?",
        [owner],
        "an UPDATE of the actor",
      );
      yield* refuse("DELETE FROM journal WHERE owner = ?", [owner], "a DELETE");
      const after = yield* rowsOf<{ seq: number; actor: string; payload: string }>(
        "SELECT seq, actor, payload FROM journal WHERE owner = ? ORDER BY seq",
        [owner],
      );
      yield* check(
        after.length === 2 &&
          after.every(
            (row, index) =>
              row.payload === before[index]?.payload && row.actor === before[index]?.actor,
          ),
        "the journal rows changed",
      );
      // the two paths ADR 0004 lets through, each with its marker row written first in the same batch
      const marker = (sql: string, params: ReadonlyArray<unknown>) => client.unsafe(sql, params);
      yield* refuse(
        "UPDATE journal SET actor = 'x' WHERE owner = ? AND seq = 2",
        [owner],
        "an UPDATE of the actor without a marker",
      );
      const erased = yield* failure(
        client.batch([
          marker("INSERT INTO erasures (owner, seq, requested_by, at) VALUES (?, 2, 'test', ?)", [
            owner,
            BASE,
          ]),
          marker("UPDATE journal SET actor = 'x' WHERE owner = ? AND seq = 2", [owner]),
        ]),
        "an UPDATE of another column next to an erasure marker",
      );
      yield* check(
        causeMessage(erased).includes("journal is append-only"),
        "the marker let another column change",
      );
      yield* check(
        (yield* countOf("SELECT count(*) AS n FROM erasures WHERE owner = ?", [owner])) === 0,
        "the refused batch left its marker",
      );
      yield* client
        .batch([
          marker("INSERT INTO erasures (owner, seq, requested_by, at) VALUES (?, 2, 'test', ?)", [
            owner,
            BASE,
          ]),
          marker("UPDATE journal SET payload = '' WHERE owner = ? AND seq = 2", [owner]),
        ])
        .pipe(Effect.orDie);
      const cleared = yield* rowsOf<{ payload: string }>(
        "SELECT payload FROM journal WHERE owner = ? AND seq = 2",
        [owner],
      );
      yield* check(cleared[0]?.payload === "", "the erasure did not clear the payload");
      yield* client
        .batch([
          marker("INSERT INTO purges (owner, at) VALUES (?, ?)", [owner, BASE]),
          marker("DELETE FROM journal WHERE owner = ?", [owner]),
        ])
        .pipe(Effect.orDie);
      yield* check((yield* journalCount(owner)) === 0, "the purge did not delete the journal rows");
      return "UPDATE and DELETE refused with 'journal is append-only' and the rows unchanged; the erasure and purge marker paths pass";
    }),
  ),
];

/** Runs one case and reports it: a failed or died case is a report with `ok: false`, never a thrown error. */
export const runCase = (item: Case, db: D1Database): Effect.Effect<CaseReport> =>
  Effect.gen(function* () {
    const started = yield* Clock.currentTimeMillis;
    const outcome = yield* item.run(db).pipe(
      Effect.matchCause({
        onSuccess: (detail) => ({ ok: true, detail }),
        onFailure: (cause) => ({ ok: false, detail: Cause.pretty(cause) }),
      }),
    );
    const ended = yield* Clock.currentTimeMillis;
    return { name: item.name, ok: outcome.ok, ms: ended - started, detail: outcome.detail };
  });
