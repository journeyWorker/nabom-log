import type { RoutineCommand } from "@nabom/domain";
import type { StoreFailed } from "@nabom/kernel";
import { Effect } from "effect";
import type { RoutineReader } from "../ports/routine-store.ts";

/** Loads the rows a command decides on: the routine it names, its stickers around the day the change begins, its days off. */
export const loadRoutinesFor = (
  reader: RoutineReader,
  command: RoutineCommand,
): Effect.Effect<void, StoreFailed> =>
  Effect.gen(function* () {
    switch (command.kind) {
      case "add":
      case "reorder":
        return yield* reader.routines;
      case "revise":
      case "archive":
        yield* reader.routine(command.id);
        return yield* reader.stickers(command.id, command.today);
      case "place-sticker":
        yield* reader.routine(command.routineId);
        yield* reader.routineRests(command.routineId);
        yield* reader.sticker(command.id);
        return yield* reader.stickers(command.routineId, command.on, command.on);
      case "remove-sticker":
        return yield* reader.sticker(command.id);
      case "start-rest":
        yield* reader.rest(command.id);
        for (const routineId of command.routines) {
          yield* reader.routine(routineId);
          yield* reader.stickers(routineId, command.from, command.to);
        }
        return;
      case "end-rest": {
        yield* reader.rest(command.id);
        for (const row of reader.snapshot().rests.values())
          if (row.restId === command.id) yield* reader.stickers(row.routineId, command.today);
        return;
      }
      case "extend-rest":
        return yield* reader.rest(command.id);
      default:
        command satisfies never;
    }
  });
