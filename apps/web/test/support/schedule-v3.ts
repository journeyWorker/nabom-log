/**
 * What the tests of the v3 writes share: the mock server that runs the server's own rules, the overlay that draws the
 * same writes before the server has them, and the two compared (`both`).
 */
import { implementations } from "../../mocks/operations.ts";
import type { Outcome } from "../../mocks/outcome.ts";
import { itemView } from "../../mocks/schedule.ts";
import { resetState, type MockState } from "../../mocks/store.ts";
import { applyPending } from "~/entities/plan-item/model/overlay.ts";
import { loadRepeatDays } from "~/entities/plan-item/model/repeat-days.ts";
import type { Snapshot } from "~/entities/plan-item/model/snapshot.ts";
import type { Occurrence, PlanItem } from "~/shared/api/index.ts";
import { addDays, todayOf } from "~/shared/lib/dates.ts";
import type { OutboxRow } from "~/shared/outbox/index.ts";

/* as the app has it once its first screen is drawn */
await loadRepeatDays();

export const today = todayOf();
export const tomorrow = addDays(today, 1);
export const later = addDays(today, 3);

export type Write = readonly [operation: string, input: object];

/** What the mock server answers a write or a read: the plans it made and the ranges it touched. */
export const outcomeOf = (state: MockState, [operation, input]: Write): Outcome => {
  const implementation = implementations[operation];
  if (implementation === undefined) throw new Error(`the mock has no ${operation}`);
  return implementation(state, input as never);
};
export const answer = (state: MockState, write: Write): unknown => outcomeOf(state, write).data;

export const row = ([operation, input]: Write, at: number): OutboxRow => ({
  key: `k${at}`,
  owner: "u",
  operation,
  input,
  createdAt: at,
});

export const byId = (a: { id: string }, b: { id: string }): number => a.id.localeCompare(b.id);

/** The rows the server holds, as the calendar reads them. */
export const itemsOf = (state: MockState): ReadonlyArray<PlanItem> =>
  state.items.map(itemView).toSorted(byId);

/** The occurrences the server's rules make from `from` to `to`, as the calendar reads them. */
export const occurrencesOf = (
  state: MockState,
  from: string,
  to: string,
): ReadonlyArray<Occurrence> =>
  (answer(state, ["plan-series.expand", { from, to }]) as { items: ReadonlyArray<Occurrence> })
    .items;

export const context = { today, from: today, to: addDays(today, 40) };

/**
 * The server and the overlay do the same writes on the same rows: `setup` is on the server already (the screen read it),
 * `writes` are what the person did since. The overlay's plans are those over the rows read before `writes`.
 */
export const both = (setup: ReadonlyArray<Write>, writes: ReadonlyArray<Write>) => {
  const state = resetState(today, true);
  for (const write of setup) answer(state, write);
  const before: Snapshot = {
    items: itemsOf(state),
    occurrences: occurrencesOf(state, today, context.to).toSorted((a, b) =>
      `${a.seriesId}/${a.originalDate}`.localeCompare(`${b.seriesId}/${b.originalDate}`),
    ),
    series: [],
  };
  for (const write of writes) answer(state, write);
  const shown = applyPending(before, writes.map(row), context);
  return {
    before,
    shown: { ...shown, items: shown.items.toSorted(byId) },
    server: itemsOf(state),
    serverOccurrences: occurrencesOf(state, today, context.to),
    state,
  };
};

export const create = (id: string, title: string, extra: object = {}): Write => [
  "plan-items.create",
  { id, title, category: "todo", placement: { kind: "date", on: tomorrow }, ...extra },
];
export const someday = (id: string, title: string, extra: object = {}): Write => [
  "plan-items.create",
  { id, title, category: "todo", placement: { kind: "someday" }, ...extra },
];
export const event = (id: string, title: string, on = later): Write => [
  "plan-items.create",
  { id, title, category: "anniversary", placement: { kind: "date", on } },
];
export const plan = (id: string, title: string, extra: object = {}): Write => [
  "plan-items.create",
  { id, title, category: "appointment", placement: { kind: "date", on: later }, ...extra },
];
