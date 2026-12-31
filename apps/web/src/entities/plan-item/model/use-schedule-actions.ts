/**
 * The writes a person makes on the schedule, each a named operation put on the device and sent by the outbox. The
 * screen already shows the result (the overlay applies the waiting write), so none of these waits for the server.
 */
import {
  monthlyRrule,
  type ItemParent,
  type PlaceChange,
  type Timed,
  type When,
} from "@nabom/domain";
import { Duration, Effect } from "effect";
import { useMemo } from "react";
import { useSync } from "~/shared/sync/index.ts";
import type { Entry } from "./entry.ts";
import type { Category, Placement, PlanItem } from "~/shared/api/index.ts";
import { formatShort, partsOf, todayOf, type LocalDate } from "~/shared/lib/dates.ts";
import { euro } from "~/shared/lib/josa.ts";
import { newId } from "~/shared/lib/ids.ts";
import { m } from "~/shared/i18n/index.ts";
import { type BrowserOperationError, runBrowser, tryPromise } from "~/shared/runtime/index.ts";
import { showToast } from "~/shared/ui/index.ts";
import { Event, telemetry } from "~/shared/telemetry/index.ts";

/**
 * What a plan is besides its words and its day: a time or several days (all day when left out), a note, and where it is.
 * A place of no characters takes the place off a plan, `outdoor: false` the mark.
 */
export interface PlanDetails {
  readonly when?: When;
  readonly memo?: string;
  readonly place?: PlaceChange;
  readonly outdoor?: boolean;
}

/** A to-do with no day as a list draws it: what the overlay needs to draw the plan that is made when it is checked. */
export type SomedayCheck = Pick<PlanItem, "id" | "title" | "category"> &
  Partial<Pick<PlanItem, "memo" | "place" | "outdoor" | "parent" | "chainRoot">>;

/** The to-do as the screen had it, on the list of those with no day: what the overlay draws it from while the write waits. */
const seenOf = (item: SomedayCheck): PlanItem => ({
  ...item,
  placement: { kind: "someday" },
  outcome: "open",
});

/** The line under a to-do that was left as done today stays this long (D-brief todo-tab F3). */
const CHECKED_TOAST = Duration.seconds(4);

export interface ScheduleActions {
  /** `parent`: the plan or event a to-do hangs on (only a to-do hangs). `id`: the id it gets, when the screen needs it (to take it back). */
  readonly add: (
    input: {
      id?: string;
      title: string;
      category: Category;
      on: LocalDate;
      parent?: ItemParent;
    } & PlanDetails,
  ) => Promise<boolean>;
  /** A repeat that begins on `start`, by the rule `rrule`; all day when `when` is left out. */
  readonly addSeries: (input: {
    /** The series' own id, when the screen needs it (to take it back). */
    id?: string;
    title: string;
    category: Category;
    start: LocalDate;
    rrule: string;
    when?: typeof Timed.Type;
  }) => Promise<boolean>;
  readonly addToSomeday: (input: {
    title: string;
    category: Category;
    memo?: string;
    place?: PlaceChange;
    outdoor?: boolean;
    parent?: ItemParent;
  }) => Promise<boolean>;
  /**
   * A plan on one day becomes the first occurrence of a repeat every month, on the day it is on: one write the server
   * decides whole (it takes the plan away, makes the rule and lets go of the to-dos that hung on it).
   */
  readonly repeatMonthly: (entry: Entry) => Promise<boolean>;
  readonly toggle: (entry: Entry) => Promise<boolean>;
  /**
   * A to-do with no day is checked: it is done (D69). The server writes it as done on today, in one write, in no day's plan
   * (a bonus), which the screen does not say: the line stays in its place as a done line. A toast offers 되돌리기, which
   * gives the to-do back to the list.
   */
  readonly checkSomeday: (item: SomedayCheck) => Promise<boolean>;
  /** Takes the check of a to-do with no day back (what 되돌리기 of {@link checkSomeday} does): it is on the list again. */
  readonly uncheckSomeday: (item: SomedayCheck) => Promise<boolean>;
  /** Hangs a to-do on a plan or an event, or on another one (it is moved). */
  readonly attach: (item: SomedayCheck, parent: ItemParent) => Promise<boolean>;
  /** Lets a to-do go of the plan it hangs on: it stays where it is. */
  readonly detach: (item: SomedayCheck) => Promise<boolean>;
  /** The time a plan that is done really took, on its day: the end is after the start. What was planned stays. */
  readonly recordTime: (entry: Entry, time: { start: string; end: string }) => Promise<boolean>;
  /**
   * Changes a plan in place. A new `on` is the day of the plan itself (no trace is left, a postponement is `postpone`);
   * the day it was pressed goes with it, which the rule asks for. `memo: ""` takes the note off, `all day` the time.
   */
  readonly update: (
    id: string,
    patch: { title?: string; category?: Category; on?: LocalDate } & PlanDetails,
  ) => Promise<boolean>;
  readonly remove: (id: string) => Promise<boolean>;
  /** Postpones the row to a day or to 언젠가; a toast offers 되돌리기 for 6 seconds. */
  readonly postpone: (entry: Entry, to: Placement) => Promise<boolean>;
  readonly cancelPostpone: (entry: Entry) => Promise<boolean>;
  /** Ends a repeat from today on; `all` takes it back whole, as if it had never been made (what 되돌리기 of a repeat just written does). */
  readonly removeSeries: (seriesId: string, scope?: "all") => Promise<boolean>;
  readonly excludeOccurrence: (entry: Entry) => Promise<boolean>;
  /** A plan waiting in 언젠가 goes to a day, at a time when `when` is given; `seen` is the plan as the screen had it. */
  readonly promote: (
    id: string,
    to: LocalDate,
    options?: {
      quiet?: boolean;
      /** The id the plan gets on its day, when the screen needs to know it (to change it after). */
      newId?: string;
      when?: typeof Timed.Type;
      seen?: PlanItem;
    },
  ) => Promise<boolean>;
  readonly promoteMany: (ids: ReadonlyArray<string>, to: LocalDate) => Promise<boolean>;
}

export const useScheduleActions = (): ScheduleActions => {
  const { write } = useSync();
  return useMemo(() => {
    const run = <A>(effect: Effect.Effect<A, BrowserOperationError>): Promise<A> =>
      runBrowser(
        effect.pipe(Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause))),
      );

    /** `correction`: the undo of a toast pressed at once, which the journal keeps apart from a change of mind. */
    const revert = (entry: Entry, correction: boolean): Promise<boolean> =>
      entry.ref.kind === "item"
        ? write("plan-items.revert-move", { id: entry.ref.id, correction })
        : write("occurrences.revert-move", {
            seriesId: entry.ref.seriesId,
            date: entry.ref.date,
            correction,
          });

    const postpone = (entry: Entry, to: Placement): Promise<boolean> =>
      run(
        Effect.gen(function* () {
          const newItem = newId("itm");
          const today = todayOf();
          const sent = yield* tryPromise(() =>
            entry.ref.kind === "item"
              ? write("plan-items.move", { id: entry.ref.id, newId: newItem, to, today })
              : write("occurrences.move", {
                  seriesId: entry.ref.seriesId,
                  date: entry.ref.date,
                  newId: newItem,
                  to,
                  today,
                }),
          );
          if (sent)
            telemetry.track(Event.PlanPostponed, {
              is_repeat: entry.ref.kind !== "item",
              target_placement: to.kind,
            });
          if (sent)
            showToast({
              message:
                to.kind === "date"
                  ? m.day_postponed_toast({ to: formatShort(to.on), ro: euro(formatShort(to.on)) })
                  : m.day_postponed_someday_toast(),
              action: { label: m.common_undo(), onClick: () => void revert(entry, true) },
            });
          return sent;
        }),
      );

    const promoteEffect = (
      id: string,
      to: LocalDate,
      options: { quiet?: boolean; when?: typeof Timed.Type; seen?: PlanItem; newId?: string } = {},
    ) =>
      Effect.gen(function* () {
        const sent = yield* tryPromise(() =>
          write("plan-items.move", {
            id,
            newId: options.newId ?? newId("itm"),
            to: { kind: "date", on: to },
            ...(options.when === undefined ? {} : { when: options.when }),
            today: todayOf(),
            ...(options.seen === undefined ? {} : { seen: options.seen }),
          }),
        );
        if (sent) telemetry.track(Event.TodoPlaced, { has_time: options.when !== undefined });
        if (sent && options.quiet !== true)
          showToast({
            message: m.someday_promoted_toast({ to: formatShort(to) }),
            action: {
              label: m.common_undo(),
              onClick: () => void write("plan-items.revert-move", { id, correction: true }),
            },
          });
        return sent;
      });

    const promote = (
      id: string,
      to: LocalDate,
      options: { quiet?: boolean; when?: typeof Timed.Type; seen?: PlanItem; newId?: string } = {},
    ): Promise<boolean> => run(promoteEffect(id, to, options));

    return {
      add: ({ id, title, category, on, when, memo, place, outdoor, parent }) =>
        write("plan-items.create", {
          id: id ?? newId("itm"),
          title,
          category,
          placement: { kind: "date", on },
          ...(when === undefined || when.kind === "allDay" ? {} : { when }),
          ...(memo === undefined || memo === "" ? {} : { memo }),
          ...(place === undefined || place.text.trim() === "" ? {} : { place }),
          ...(outdoor === true ? { outdoor } : {}),
          ...(parent === undefined ? {} : { parent }),
        }),
      addSeries: ({ id, title, category, start, rrule, when }) =>
        write("plan-series.create", {
          id: id ?? newId("ser"),
          title,
          category,
          rrule,
          start,
          ...(when === undefined ? {} : { when }),
        }),
      addToSomeday: ({ title, category, memo, place, outdoor, parent }) =>
        write("plan-items.create", {
          id: newId("itm"),
          title,
          category,
          placement: { kind: "someday" },
          ...(memo === undefined || memo === "" ? {} : { memo }),
          ...(place === undefined || place.text.trim() === "" ? {} : { place }),
          ...(outdoor === true ? { outdoor } : {}),
          ...(parent === undefined ? {} : { parent }),
        }),
      repeatMonthly: (entry) =>
        entry.ref.kind === "item"
          ? write("plan-items.repeat", {
              id: entry.ref.id,
              seriesId: newId("ser"),
              rrule: monthlyRrule(partsOf(entry.on).day),
            })
          : Promise.resolve(false),
      toggle: (entry) => {
        const today = todayOf();
        if (entry.ref.kind === "item")
          return entry.state === "done"
            ? write("plan-items.reopen", { id: entry.ref.id })
            : write("plan-items.complete", { id: entry.ref.id, today });
        const ref = { seriesId: entry.ref.seriesId, date: entry.ref.date };
        return entry.state === "done"
          ? write("occurrences.reopen", ref)
          : write("occurrences.complete", { ...ref, today });
      },
      checkSomeday: (item) =>
        run(
          Effect.gen(function* () {
            const sent = yield* tryPromise(() =>
              write("plan-items.complete", {
                id: item.id,
                today: todayOf(),
                seen: seenOf(item),
              }),
            );
            if (sent)
              showToast({
                message: m.someday_checked_toast(),
                timeout: Duration.toMillis(CHECKED_TOAST),
                action: {
                  label: m.common_undo(),
                  onClick: () => void write("plan-items.reopen", { id: item.id }),
                },
              });
            return sent;
          }),
        ),
      uncheckSomeday: (item) => write("plan-items.reopen", { id: item.id }),
      attach: (item, parent) =>
        write("plan-items.attach", { id: item.id, parent, seen: seenOf(item) }),
      detach: (item) => write("plan-items.detach", { id: item.id, seen: seenOf(item) }),
      recordTime: (entry, { start, end }) =>
        entry.ref.kind === "item"
          ? write("plan-items.record-time", { id: entry.ref.id, start, end })
          : write("occurrences.record-time", {
              seriesId: entry.ref.seriesId,
              date: entry.ref.date,
              start,
              end,
            }),
      update: (id, { on, ...patch }) =>
        write("plan-items.update", {
          id,
          ...patch,
          ...(on === undefined ? {} : { placement: { kind: "date", on }, today: todayOf() }),
        }),
      remove: (id) => write("plan-items.delete", { id }),
      postpone,
      cancelPostpone: (entry) => revert(entry, false),
      removeSeries: (seriesId, scope) =>
        write("plan-series.delete", {
          id: seriesId,
          today: todayOf(),
          ...(scope === undefined ? {} : { scope }),
        }),
      excludeOccurrence: (entry) =>
        entry.ref.kind === "occurrence"
          ? write("occurrences.exclude", { seriesId: entry.ref.seriesId, date: entry.ref.date })
          : Promise.resolve(false),
      promote,
      promoteMany: (ids, to) =>
        run(
          Effect.gen(function* () {
            const results = yield* Effect.all(
              ids.map((id) => promoteEffect(id, to, { quiet: true })),
              { concurrency: "unbounded" },
            );
            const count = results.filter(Boolean).length;
            if (count > 0)
              showToast({
                message: m.suggest_moved_toast({ count, to: formatShort(to) }),
                action: {
                  label: m.common_undo(),
                  onClick: () => {
                    for (const id of ids)
                      void write("plan-items.revert-move", { id, correction: true });
                  },
                },
              });
            return count > 0;
          }),
        ),
    };
  }, [write]);
};
