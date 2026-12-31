/**
 * What the screen shows is the server's answer with the writes that have not gone yet applied on top, by the same
 * rules the server decides by: each waiting write is a `RoutineCommand` that `@nabom/domain`'s `decideRoutine`
 * accepts or refuses, and its events are folded by `evolveRoutines`. A write the rule refuses changes nothing here (the
 * server refuses it too and the view returns to its answer); a write the server's answer already holds changes nothing
 * a second time (the rule accepts it with no events).
 */
import {
  decideRoutine,
  evolveRoutines,
  restKey,
  RoutineColor,
  type RestRow,
  type RoutineCommand,
  type RoutineState,
  type RoutineWorld,
  type StickerState,
} from "@nabom/domain";
import { Option, Schema } from "effect";
import type { OutboxRow } from "~/shared/outbox/index.ts";

type Input = Readonly<Record<string, unknown>>;

/* a row's input is what the device's store kept: a part its Schema cannot read counts as not written */
const decodeInput = Schema.decodeUnknownOption(Schema.Record(Schema.String, Schema.Unknown));
const decodeColor = Schema.decodeUnknownOption(RoutineColor);
const decodeWeekdays = Schema.decodeUnknownOption(Schema.Array(Schema.Finite));
const decodeIds = Schema.decodeUnknownOption(Schema.Array(Schema.String));

const worldOf = (
  routines: ReadonlyArray<RoutineState>,
  rests: ReadonlyArray<RestRow>,
  stickers: ReadonlyArray<StickerState>,
): RoutineWorld => ({
  routines: new Map(routines.map((row) => [row.id, row])),
  rests: new Map(rests.map((row) => [restKey(row.restId, row.routineId), row])),
  stickers: new Map(stickers.map((row) => [row.id, row])),
});

const text = (input: Input, key: string): string => String(input[key]);
const optionalText = (input: Input, key: string): string | undefined =>
  typeof input[key] === "string" ? input[key] : undefined;

/** The command a waiting write is, or nothing for a write of another plugin. */
const commandOf = (row: OutboxRow): RoutineCommand | undefined => {
  const input: Input = Option.getOrElse(decodeInput(row.input), () => ({}));
  const today = text(input, "today");
  switch (row.operation) {
    case "routines.create": {
      const color = Option.getOrUndefined(decodeColor(input["color"]));
      const days = Option.getOrUndefined(decodeWeekdays(input["days"]));
      if (color === undefined || days === undefined) return undefined;
      return {
        kind: "add",
        id: text(input, "id"),
        name: text(input, "name"),
        color,
        days,
        today,
      };
    }
    case "routines.update": {
      const name = optionalText(input, "name");
      const color = Option.getOrUndefined(decodeColor(input["color"]));
      const days = Option.getOrUndefined(decodeWeekdays(input["days"]));
      return {
        kind: "revise",
        id: text(input, "id"),
        ...(name === undefined ? {} : { name }),
        ...(color === undefined ? {} : { color }),
        ...(days === undefined ? {} : { days }),
        today,
      };
    }
    case "routines.archive":
      return { kind: "archive", id: text(input, "id"), today };
    case "routines.reorder": {
      const order = Option.getOrUndefined(decodeIds(input["order"]));
      return order === undefined ? undefined : { kind: "reorder", order, today };
    }
    case "stickers.create":
      return {
        kind: "place-sticker",
        id: text(input, "id"),
        routineId: text(input, "routineId"),
        on: text(input, "on"),
        today,
      };
    case "stickers.delete":
      return { kind: "remove-sticker", id: text(input, "id") };
    case "rest-periods.create": {
      const to = optionalText(input, "to");
      const reviewOn = optionalText(input, "reviewOn");
      const routines = Option.getOrUndefined(decodeIds(input["routines"]));
      if (routines === undefined) return undefined;
      return {
        kind: "start-rest",
        id: text(input, "id"),
        routines,
        from: text(input, "from"),
        ...(to === undefined ? {} : { to }),
        ...(reviewOn === undefined ? {} : { reviewOn }),
        today,
      };
    }
    case "rest-periods.end":
      return { kind: "end-rest", id: text(input, "id"), today };
    case "rest-periods.extend":
      return {
        kind: "extend-rest",
        id: text(input, "id"),
        reviewOn: text(input, "reviewOn"),
        today,
      };
    default:
      return undefined;
  }
};

/** The rows after the waiting writes, oldest first. */
export const applyPending = (
  routines: ReadonlyArray<RoutineState>,
  rests: ReadonlyArray<RestRow>,
  stickers: ReadonlyArray<StickerState>,
  pending: ReadonlyArray<OutboxRow>,
): RoutineWorld =>
  pending.reduce(
    (world, row) => {
      const command = commandOf(row);
      if (command === undefined) return world;
      const decision = decideRoutine(world, command);
      return decision.refused ? world : decision.events.reduce(evolveRoutines, world);
    },
    worldOf(routines, rests, stickers),
  );
