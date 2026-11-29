import {
  Day,
  DayRule,
  type RestRow,
  type RoutineState,
  RoutineColor,
  RoutineName,
  type StickerState,
} from "@nabom/domain";
import { Effect, Schema } from "effect";
import type { restPeriods, routines, stickers } from "./schema/routine.ts";

export type RoutineRow = typeof routines.$inferInsert;
export type RestPeriodRow = typeof restPeriods.$inferInsert;
export type StickerRow = typeof stickers.$inferInsert;

const MaybeDay = Schema.NullOr(Day);
const RoutineColumns = Schema.Struct({
  id: Schema.String,
  name: RoutineName,
  color: RoutineColor,
  position: Schema.Int,
  createdOn: Day,
  dayRules: Schema.fromJsonString(Schema.Array(DayRule)),
  archivedFrom: MaybeDay,
});
const RestColumns = Schema.Struct({
  restId: Schema.String,
  routineId: Schema.String,
  startsOn: Day,
  endsOn: MaybeDay,
  reviewOn: MaybeDay,
});
const StickerColumns = Schema.Struct({
  id: Schema.String,
  routineId: Schema.String,
  on: Day,
});

const decodeRoutine = Schema.decodeUnknownEffect(RoutineColumns);
const decodeRest = Schema.decodeUnknownEffect(RestColumns);
const decodeSticker = Schema.decodeUnknownEffect(StickerColumns);
const encodeRules = Schema.encodeSync(Schema.fromJsonString(Schema.Array(DayRule)));

/** The routine a stored row holds. A row whose columns do not read is the store failing, not a routine. */
export const routineOfRow = (row: unknown) =>
  Effect.map(decodeRoutine(row), (r): RoutineState => ({
    id: r.id,
    name: r.name,
    color: r.color,
    order: r.position,
    createdOn: r.createdOn,
    dayRules: r.dayRules,
    ...(r.archivedFrom === null ? {} : { archivedFrom: r.archivedFrom }),
  }));

export const restOfRow = (row: unknown) =>
  Effect.map(decodeRest(row), (r): RestRow => ({
    restId: r.restId,
    routineId: r.routineId,
    from: r.startsOn,
    ...(r.endsOn === null ? {} : { to: r.endsOn }),
    ...(r.reviewOn === null ? {} : { reviewOn: r.reviewOn }),
  }));

export const stickerOfRow = (row: unknown) =>
  Effect.map(decodeSticker(row), (r): StickerState => ({
    id: r.id,
    routineId: r.routineId,
    on: r.on,
  }));

export const rowOfRoutine = (owner: string, state: RoutineState): RoutineRow => ({
  owner,
  id: state.id,
  name: state.name,
  color: state.color,
  position: state.order,
  createdOn: state.createdOn,
  dayRules: encodeRules(state.dayRules),
  archivedFrom: state.archivedFrom ?? null,
});

export const rowOfRest = (owner: string, state: RestRow): RestPeriodRow => ({
  owner,
  restId: state.restId,
  routineId: state.routineId,
  startsOn: state.from,
  endsOn: state.to ?? null,
  reviewOn: state.reviewOn ?? null,
});

export const rowOfSticker = (owner: string, state: StickerState): StickerRow => ({
  owner,
  id: state.id,
  routineId: state.routineId,
  on: state.on,
  /* the column stays and is never read: dropping it is a later chore of its own (routine-anyday F6) */
  kind: "planned",
});
