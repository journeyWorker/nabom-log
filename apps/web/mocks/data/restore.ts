/**
 * What a restore does on the mock server, with the server's own rules: a file is read as `ImportedBundle`, each of its
 * CloudEvents becomes the fact it was (`factOfCloudEvent`), `planRestore` says for each whether it is added, already
 * there or left out and why (decisions D21: nothing is merged or overwritten).
 * Applying folds the added facts over the rows with the plugins' own `evolve*`.
 */
import {
  CloudEvent,
  decodeRecordEvent,
  decodeRoutineEvent,
  decodeEvent as decodeScheduleEvent,
  evolve,
  evolveRecord,
  evolveRoutines,
  factOfCloudEvent,
  ImportedBundle,
  overrideKey,
  planRestore,
  restKey,
  type RecordWorld,
  type RestoredFact,
  type RestoreVerdict,
  type RoutineWorld,
  type World,
} from "@nabom/domain";
import { Result, Schema } from "effect";
import type { MockState } from "../types.ts";
import { basisOf, OWNER } from "./journal.ts";

const decodeJson = Schema.decodeUnknownResult(Schema.fromJsonString(Schema.Unknown));
const parseJson = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Unknown));
const decodeBundle = Schema.decodeUnknownResult(ImportedBundle);
const decodeEvents = Schema.decodeUnknownResult(Schema.Array(CloudEvent));

/** The file as a bundle: why it is not one when it is not (`format`: another name or version; `unreadable`: anything else). */
export const readBundle = (
  text: string,
): Result.Result<ImportedBundle, "format" | "unreadable"> => {
  const parsed = decodeJson(text);
  if (Result.isFailure(parsed)) return Result.fail("unreadable");
  const json = parsed.success;
  const format =
    typeof json === "object" && json !== null && "format" in json ? json.format : undefined;
  if (format !== "nabom-log/export/1") return Result.fail("format");
  const bundle = decodeBundle(json);
  return Result.isFailure(bundle) ? Result.fail("unreadable") : Result.succeed(bundle.success);
};

export interface Plan {
  readonly restored: ReadonlyArray<RestoredFact>;
  readonly verdicts: ReadonlyArray<RestoreVerdict>;
}

/** What each fact of `events` would do to the account now; a fact that does not read makes the whole file unreadable. */
export const planOf = (
  state: MockState,
  events: ReadonlyArray<CloudEvent>,
  bundleOwner: string,
  today: string,
): Result.Result<Plan, string> => {
  const restored: Array<RestoredFact> = [];
  for (const event of events) {
    const fact = factOfCloudEvent(event, bundleOwner, OWNER);
    if (Result.isFailure(fact)) return Result.fail(fact.failure);
    restored.push(fact.success);
  }
  const plan = planRestore(restored, basisOf(state, today));
  return Result.isFailure(plan)
    ? Result.fail(plan.failure)
    : Result.succeed({ restored, verdicts: plan.success.verdicts });
};

/** Counts by reason, in the order of the reasons' names, as the server sends them. */
export const countsOf = (
  verdicts: ReadonlyArray<RestoreVerdict>,
): Array<{ reason: string; count: number }> => {
  const counts = new Map<string, number>();
  for (const verdict of verdicts)
    if (verdict !== "add" && verdict !== "already")
      counts.set(verdict, (counts.get(verdict) ?? 0) + 1);
  return [...counts]
    .toSorted(([a], [b]) => (a < b ? -1 : 1))
    .map(([reason, count]) => ({ reason, count }));
};

/** The records to add, as the text the mock keeps until the restore. */
export const chunkText = (events: ReadonlyArray<CloudEvent>): string => JSON.stringify(events);

export const eventsOfChunk = (text: string): ReadonlyArray<CloudEvent> => {
  const decoded = decodeEvents(parseJson(text));
  return Result.isFailure(decoded) ? [] : decoded.success;
};

const worldsOf = (
  state: MockState,
): { schedule: World; routine: RoutineWorld; record: RecordWorld } => ({
  schedule: {
    items: new Map(state.items.map((item) => [item.id, item])),
    series: new Map(state.series.map((series) => [series.id, series])),
    overrides: new Map(
      state.overrides.map((each) => [overrideKey(each.seriesId, each.originalDate), each]),
    ),
    orders: new Map(state.orders.map((each) => [each.list, each.order])),
  },
  routine: {
    routines: new Map(state.routine.routines.map((row) => [row.id, row])),
    rests: new Map(state.routine.rests.map((row) => [restKey(row.restId, row.routineId), row])),
    stickers: new Map(state.routine.stickers.map((row) => [row.id, row])),
  },
  record: {
    emotions: new Map(state.record.emotions.map((row) => [row.id, row])),
    days: new Map(state.record.days.map((row) => [row.day, row])),
    photos: new Map(state.record.photos.map((row) => [row.id, row])),
    uploads: new Set(state.record.uploads),
  },
});

/** An occurrence nothing was recorded on has no stored row. */
const isBare = (each: MockState["overrides"][number]): boolean =>
  each.outcome === undefined &&
  each.doneOn === undefined &&
  each.excluded !== true &&
  each.movedTo === undefined;

/** Folds the added facts over the account's rows, in the file's order, and keeps the rows. */
export const foldInto = (state: MockState, added: ReadonlyArray<RestoredFact>): void => {
  let { schedule, routine, record } = worldsOf(state);
  for (const each of added) {
    if (each.module === "schedule") {
      const event = decodeScheduleEvent(each.fact);
      if (Result.isSuccess(event)) schedule = evolve(schedule, event.success);
    } else if (each.module === "routine") {
      const event = decodeRoutineEvent(each.fact);
      if (Result.isSuccess(event)) routine = evolveRoutines(routine, event.success);
    } else {
      const event = decodeRecordEvent(each.fact);
      if (Result.isSuccess(event)) record = evolveRecord(record, event.success);
    }
  }
  state.items = [...schedule.items.values()];
  state.series = [...schedule.series.values()];
  state.overrides = [...schedule.overrides.values()].filter((each) => !isBare(each));
  state.orders = [...schedule.orders].map(([list, order]) => ({ list, order }));
  state.routine = {
    routines: [...routine.routines.values()],
    rests: [...routine.rests.values()],
    stickers: [...routine.stickers.values()],
  };
  state.record.emotions = [...record.emotions.values()];
  state.record.days = [...record.days.values()];
  state.record.photos = [...record.photos.values()];
  state.head += added.length;
};
