import { encodeCursor, parseQuery, type Scalar, RoutineSpec } from "@nabom/contract";
import { decideRoutine, type RoutineCommand } from "@nabom/domain";
import type { Plugin } from "@nabom/kernel";
import { Effect, Layer } from "effect";
import { AckSink } from "../ports/ack.ts";
import { keyOf, viaOf } from "../ports/key.ts";
import { Routine } from "../ports/routine.ts";
import { RoutineStore, type RoutineWritten } from "../ports/routine-store.ts";
import { DayStarts } from "../ports/day-starts.ts";
import { checkToday } from "../today.ts";
import { loadRoutinesFor } from "./load.ts";
import { routineFailureOf } from "./refusals.ts";

const registry = RoutineSpec.collections.routines.query;
const stickerRegistry = RoutineSpec.collections.stickers.query;
const restRegistry = RoutineSpec.collections["rest-periods"].query;

/** The `routine` plugin: routines, stickers and days off. */
export const routine = (): Plugin<"routine", Routine, RoutineStore | DayStarts> => ({
  id: "routine",
  ports: [{ spec: RoutineSpec, tag: Routine }],
  layer: Layer.effect(
    Routine,
    Effect.gen(function* () {
      const store = yield* RoutineStore;
      const days = yield* DayStarts;

      /** One command: the rule decides on the rows it loaded, the store writes it once, the acknowledgement is recorded. */
      const run = Effect.fn("Routine.run")(function* (
        call: Parameters<typeof keyOf>[0],
        method: string,
        input: unknown,
        subject: string,
        command: RoutineCommand,
      ) {
        const sink = yield* AckSink;
        const key = yield* keyOf(call);
        const written: RoutineWritten = yield* store
          .write(viaOf(call, { owner: call.principal.id, method, key, input }), (reader) =>
            Effect.gen(function* () {
              // see `schedule/plugin.ts`: after the store has looked for the key
              if ("today" in command) yield* checkToday(days, call.principal.id, command.today);
              yield* loadRoutinesFor(reader, command);
              return decideRoutine(reader.snapshot(), command);
            }),
          )
          .pipe(
            Effect.catchTag("RoutineRefused", (refused) =>
              Effect.fail(routineFailureOf(refused.reason, subject)),
            ),
          );
        sink.record({ head: written.head, scopes: written.scopes });
        return written;
      });

      const routineOf = (written: RoutineWritten, id: string) => {
        const found = written.routines.find((each) => each.id === id);
        return found === undefined
          ? Effect.die(new Error(`the write left no routine ${id} to answer with`))
          : Effect.succeed(found);
      };
      const stickerOf = (written: RoutineWritten, id: string) => {
        const found = written.stickers.find((each) => each.id === id);
        return found === undefined
          ? Effect.die(new Error(`the write left no sticker ${id} to answer with`))
          : Effect.succeed(found);
      };

      return Routine.of({
        "routines.list": Effect.fn("Routine.list")(function* (call, input) {
          const parsed = yield* Effect.fromResult(
            parseQuery(registry, {
              ...input,
              sort: input.sort ?? [{ field: "order", dir: "asc" }],
            }),
          );
          const rows = yield* store.listRoutines(call.principal.id, parsed, parsed.limit + 1);
          const items = rows.slice(0, parsed.limit);
          const last = items.at(-1);
          if (rows.length <= parsed.limit || last === undefined) return { items };
          const values: ReadonlyArray<Scalar> = [...parsed.sort.map(() => last.order), last.id];
          return { items, nextCursor: encodeCursor(parsed.digest, values) };
        }),
        "routines.create": Effect.fn("Routine.create")(function* (call, input) {
          const written = yield* run(call, "routines.create", input, input.id, {
            kind: "add",
            id: input.id,
            name: input.name,
            color: input.color,
            days: input.days,
            today: input.today,
          });
          return yield* routineOf(written, input.id);
        }),
        "routines.update": Effect.fn("Routine.update")(function* (call, input) {
          const written = yield* run(call, "routines.update", input, input.id, {
            kind: "revise",
            id: input.id,
            ...(input.name === undefined ? {} : { name: input.name }),
            ...(input.color === undefined ? {} : { color: input.color }),
            ...(input.days === undefined ? {} : { days: input.days }),
            today: input.today,
          });
          return yield* routineOf(written, input.id);
        }),
        "routines.archive": Effect.fn("Routine.archive")(function* (call, input) {
          const written = yield* run(call, "routines.archive", input, input.id, {
            kind: "archive",
            id: input.id,
            today: input.today,
          });
          return yield* routineOf(written, input.id);
        }),
        "routines.reorder": Effect.fn("Routine.reorder")(function* (call, input) {
          const written = yield* run(call, "routines.reorder", input, "order", {
            kind: "reorder",
            order: input.order,
            today: input.today,
          });
          // the order kept: the one sent, with the routines it left out after them
          return {
            order: written.routines
              .filter((each) => each.archivedFrom === undefined)
              .toSorted((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1))
              .map((each) => each.id),
          };
        }),
        "stickers.list": Effect.fn("Routine.listStickers")(function* (call, input) {
          const parsed = yield* Effect.fromResult(
            parseQuery(stickerRegistry, {
              ...input,
              sort: input.sort ?? [{ field: "on", dir: "asc" }],
            }),
          );
          const rows = yield* store.listStickers(call.principal.id, parsed, parsed.limit + 1);
          const items = rows.slice(0, parsed.limit);
          const last = items.at(-1);
          if (rows.length <= parsed.limit || last === undefined) return { items };
          const values: ReadonlyArray<Scalar> = [...parsed.sort.map(() => last.on), last.id];
          return { items, nextCursor: encodeCursor(parsed.digest, values) };
        }),
        "stickers.create": Effect.fn("Routine.createSticker")(function* (call, input) {
          const written = yield* run(call, "stickers.create", input, input.routineId, {
            kind: "place-sticker",
            id: input.id,
            routineId: input.routineId,
            on: input.on,
            today: input.today,
          });
          return yield* stickerOf(written, input.id);
        }),
        "stickers.delete": Effect.fn("Routine.deleteSticker")(function* (call, input) {
          yield* run(call, "stickers.delete", input, input.id, {
            kind: "remove-sticker",
            id: input.id,
          });
          return { id: input.id };
        }),
        "rest-periods.list": Effect.fn("Routine.listRests")(function* (call, input) {
          const parsed = yield* Effect.fromResult(
            parseQuery(restRegistry, {
              ...input,
              sort: input.sort ?? [{ field: "from", dir: "asc" }],
            }),
          );
          const rows = yield* store.listRests(call.principal.id, parsed, parsed.limit + 1);
          const items = rows.slice(0, parsed.limit);
          const last = items.at(-1);
          if (rows.length <= parsed.limit || last === undefined) return { items };
          const values: ReadonlyArray<Scalar> = [
            ...parsed.sort.map(() => last.from),
            last.restId,
            last.routineId,
          ];
          return { items, nextCursor: encodeCursor(parsed.digest, values) };
        }),
        "rest-periods.create": Effect.fn("Routine.createRest")(function* (call, input) {
          const written = yield* run(call, "rest-periods.create", input, input.id, {
            kind: "start-rest",
            id: input.id,
            routines: input.routines,
            from: input.from,
            ...(input.to === undefined ? {} : { to: input.to }),
            ...(input.reviewOn === undefined ? {} : { reviewOn: input.reviewOn }),
            today: input.today,
          });
          return { items: written.rests.filter((row) => row.restId === input.id) };
        }),
        "rest-periods.end": Effect.fn("Routine.endRest")(function* (call, input) {
          const written = yield* run(call, "rest-periods.end", input, input.id, {
            kind: "end-rest",
            id: input.id,
            today: input.today,
          });
          return { items: written.rests.filter((row) => row.restId === input.id) };
        }),
        "rest-periods.extend": Effect.fn("Routine.extendRest")(function* (call, input) {
          const written = yield* run(call, "rest-periods.extend", input, input.id, {
            kind: "extend-rest",
            id: input.id,
            reviewOn: input.reviewOn,
            today: input.today,
          });
          return { items: written.rests.filter((row) => row.restId === input.id) };
        }),
      });
    }),
  ),
});
