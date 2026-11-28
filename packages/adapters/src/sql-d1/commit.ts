import { D1Client } from "@effect/sql-d1/D1Client";
import { isRecord } from "@nabom/contract";
import { judgeKey } from "@nabom/domain";
import {
  IdempotencyKey,
  InputInvalid,
  OperationExpired,
  OperationReused,
  StoreFailed,
  StoreUnavailable,
} from "@nabom/kernel";
import { and, eq, max } from "drizzle-orm";
import * as SQLiteD1Drizzle from "drizzle-orm/effect-d1";
import { Clock, Effect, Schema } from "effect";
import type { SqlError } from "effect/sql/SqlError";
import { causeMessage, storeFailed } from "./errors.ts";
import { idempotency, journal } from "./schema/journal.ts";

/** One write of a command that is not an event: a projection change, as the `{ sql, params }` drizzle's `toSQL()` gives. */
export interface SqlStatement {
  readonly sql: string;
  readonly params: ReadonlyArray<unknown>;
}

/**
 * An event a command makes. The journal row takes `owner` from the request and `seq` and `recordedAt` from the commit:
 * the plan does not know them. `payload` is the event's data, already encoded as JSON text with the plugin's Schema.
 */
export interface NewEvent {
  readonly id: string;
  /** `<plugin>/<Name>`: the plugin id is the journal row's `module`. */
  readonly type: `${string}/${string}`;
  readonly subject: { readonly kind: string; readonly id: string };
  readonly occurredAt?: string;
  readonly actor: string;
  readonly schemaVersion: number;
  readonly cause?: "change" | "correction";
  readonly payload: string;
}

/** What a command decided at one journal head: its events, the projection changes that go with them, and its answer. */
export interface Plan<A> {
  readonly events: ReadonlyArray<NewEvent>;
  readonly statements: ReadonlyArray<SqlStatement>;
  readonly result: A;
}

export interface CommitRequest<A, I, E> {
  /** The route the journal belongs to. */
  readonly owner: string;
  /** The key's scope with `owner`: the published port's name and the method (`trial/Trial`, `trial-items.add`). */
  readonly port: string;
  readonly method: string;
  readonly key: string;
  /** What the command was asked: two requests with one key are the same command only if their inputs are equal JSON. */
  readonly input: unknown;
  /** How the answer is stored as JSON text and read back for a retry. */
  readonly result: Schema.Codec<A, I>;
  /** Reads what it needs, decides at `head` (the owner's last `seq`, 0 for an empty journal) and returns the plan. */
  readonly plan: (head: number) => Effect.Effect<Plan<A>, E>;
}

export type CommitFailure<E> =
  | InputInvalid
  | OperationReused
  | OperationExpired
  | StoreUnavailable
  | StoreFailed
  | E;

/** A batch that a unique constraint refuses is tried again from the top this many times in all (ADR 0007 decision 4). */
export const MAX_ATTEMPTS = 3;

const encodeJson = Schema.encodeEffect(Schema.fromJsonString(Schema.Unknown));

/** The same value with every object's keys in order, so two spellings of one input are one string. */
const sorted = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(sorted);
  if (!isRecord(value)) return value;
  return Object.fromEntries(
    Object.keys(value)
      .sort()
      .map((key) => [key, sorted(value[key])]),
  );
};

/** D1 reports a unique constraint as a plain error whose text names it; `SqlError` classes it as unknown. */
const isUniqueViolation = (error: SqlError): boolean =>
  error.reason._tag === "UniqueViolation" ||
  causeMessage(error).includes("UNIQUE constraint failed");

const keyInvalid = () =>
  new InputInvalid({
    message: "the idempotency key is not a UUIDv7 in its lowercase 36-character form",
    field: "idempotencyKey",
    hint: "make one key per command and send the same key again when you retry",
  });

/**
 * The one write path (ADR 0004 decision 1, 0007 decision 3). In this order: the key's form and its clock; the stored
 * record of the key (the same input answers with the stored result, another input is `OperationReused`); a key too
 * old to run again without a record is `OperationExpired`; the owner's journal head; the plan; and one atomic D1 batch
 * of the idempotency row, the events at `head + 1…` and the projection statements. D1 has no interactive transaction,
 * so a batch that a unique constraint refuses (a retry's twin, or another command that took the same `seq`) starts over
 * from the record; after {@link MAX_ATTEMPTS} the owner's journal is `StoreUnavailable` and nothing was written. Any other
 * store failure is `StoreFailed`: whether it wrote is not known, and the same key sent again settles it.
 *
 * Time is the Effect `Clock`. The batch goes through `D1Client.batch`, the statements are drizzle's `toSQL()` output.
 */
export const commit = Effect.fn("sql-d1.commit")(function* <A, I, E>(
  request: CommitRequest<A, I, E>,
) {
  const client = yield* D1Client;
  const db = yield* SQLiteD1Drizzle.makeWithDefaults({});
  const { owner, port, method } = request;
  const key = yield* Schema.decodeEffect(IdempotencyKey)(request.key).pipe(
    Effect.mapError(keyInvalid),
  );
  const input = yield* encodeJson(sorted(request.input)).pipe(
    Effect.mapError(() => new InputInvalid({ message: "the input is not JSON", field: "input" })),
  );
  const resultJson = Schema.fromJsonString(request.result);
  const encodeResult = Schema.encodeEffect(resultJson);
  const decodeResult = Schema.decodeEffect(resultJson);

  const attempt = (n: number): Effect.Effect<A, CommitFailure<E>> =>
    Effect.gen(function* () {
      const now = yield* Clock.currentTimeMillis;
      const verdict = judgeKey(key, now);
      if (verdict === "ahead")
        return yield* new InputInvalid({
          message: "the idempotency key was made more than 24 hours ahead of the server's clock",
          field: "idempotencyKey",
          hint: "check the clock of the device that made the command",
        });

      const records = yield* db
        .select({ input: idempotency.input, result: idempotency.result })
        .from(idempotency)
        .where(
          and(
            eq(idempotency.owner, owner),
            eq(idempotency.port, port),
            eq(idempotency.method, method),
            eq(idempotency.key, key),
          ),
        )
        .limit(1)
        .pipe(Effect.mapError((error) => storeFailed("read the idempotency record", error)));
      const record = records[0];
      if (record !== undefined) {
        if (record.input !== input)
          return yield* new OperationReused({
            message: "the idempotency key was already used for a different input",
          });
        return yield* decodeResult(record.result).pipe(
          Effect.mapError((error) => storeFailed("read the stored result", error)),
        );
      }
      if (verdict === "expired")
        return yield* new OperationExpired({
          message:
            "the idempotency key is older than its record is kept and has no record: the command is not run again",
        });

      const heads = yield* db
        .select({ head: max(journal.seq) })
        .from(journal)
        .where(eq(journal.owner, owner))
        .pipe(Effect.mapError((error) => storeFailed("read the journal head", error)));
      const head = heads[0]?.head ?? 0;

      const planned = yield* request.plan(head);
      // failure-policy: a result its own Schema cannot encode is a bug of the plan, not a state of the store
      const result = yield* encodeResult(planned.result).pipe(Effect.orDie);
      const statements = [
        db
          .insert(idempotency)
          .values({ owner, port, method, key, input, result, committedAt: now })
          .toSQL(),
        ...planned.events.map((event, index) =>
          db
            .insert(journal)
            .values({
              owner,
              seq: head + 1 + index,
              id: event.id,
              module: event.type.slice(0, event.type.indexOf("/")),
              type: event.type,
              subjectKind: event.subject.kind,
              subjectId: event.subject.id,
              occurredAt: event.occurredAt ?? null,
              recordedAt: now,
              actor: event.actor,
              schemaVersion: event.schemaVersion,
              cause: event.cause ?? null,
              payload: event.payload,
            })
            .toSQL(),
        ),
        ...planned.statements,
      ];

      const written = yield* client
        .batch(statements.map((statement) => client.unsafe(statement.sql, statement.params)))
        .pipe(
          Effect.as(true),
          // failure-policy: a refused unique constraint is the contract's retry signal, not a failure
          Effect.catchIf(isUniqueViolation, () => Effect.succeed(false)),
          Effect.mapError((error) => storeFailed("write the batch", error)),
        );
      if (written) return planned.result;
      if (n >= MAX_ATTEMPTS)
        return yield* new StoreUnavailable({
          message: `the journal stayed busy for ${MAX_ATTEMPTS} attempts: nothing was written, send the command again`,
        });
      return yield* attempt(n + 1);
    });

  return yield* attempt(1);
});
