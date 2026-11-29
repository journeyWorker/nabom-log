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
import { useMemo } from "react";
import posthog from "posthog-js";
import { posthogEnabled } from "~/routes/__root.tsx";
import { useSync } from "~/shared/sync/index.ts";
import type { Entry } from "./entry.ts";
import type { Category, Placement, PlanItem } from "~/shared/api/index.ts";
import { formatShort, partsOf, todayOf, type LocalDate } from "~/shared/lib/dates.ts";
import { euro } from "~/shared/lib/josa.ts";
import { newId } from "~/shared/lib/ids.ts";
import { m } from "~/shared/i18n/index.ts";
import { showToast } from "~/shared/ui/index.ts";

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
const CHECKED_TOAST_MS = 4000;

export interface ScheduleActions {
  /** `parent`: the plan or event a to-do hangs on (only a to-do hangs). */
  readonly add: (
    input: { title: string; category: Category; on: LocalDate; parent?: ItemParent } & PlanDetails,
  ) => Promise<boolean>;
  /** A repeat that begins on `start`, by the rule `rrule`; all day when `when` is left out. */
  readonly addSeries: (input: {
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
  readonly removeSeries: (seriesId: string) => Promise<boolean>;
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
    /** `correction`: the undo of a toast pressed at once, which the journal keeps apart from a change of mind. */
    const revert = (entry: Entry, correction: boolean): Promise<boolean> =>
      entry.ref.kind === "item"
        ? write("plan-items.revert-move", { id: entry.ref.id, correction })
        : write("occurrences.revert-move", {
            seriesId: entry.ref.seriesId,
            date: entry.ref.date,
            correction,
          });

    const postpone = async (entry: Entry, to: Placement): Promise<boolean> => {
      const newItem = newId("itm");
      const today = todayOf();
      const sent =
        entry.ref.kind === "item"
          ? await write("plan-items.move", { id: entry.ref.id, newId: newItem, to, today })
          : await write("occurrences.move", {
              seriesId: entry.ref.seriesId,
              date: entry.ref.date,
              newId: newItem,
              to,
              today,
            });
      if (sent) {
        if (posthogEnabled)
          posthog.capture("plan_item_postponed", {
            target: to.kind,
            is_recurring: entry.ref.kind === "occurrence",
          });
        showToast({
          message:
            to.kind === "date"
              ? m.day_postponed_toast({ to: formatShort(to.on), ro: euro(formatShort(to.on)) })
              : m.day_postponed_someday_toast(),
          action: { label: m.common_undo(), onClick: () => void revert(entry, true) },
        });
      }
      return sent;
    };

    const promote = async (
      id: string,
      to: LocalDate,
      options: { quiet?: boolean; when?: typeof Timed.Type; seen?: PlanItem; newId?: string } = {},
    ): Promise<boolean> => {
      const sent = await write("plan-items.move", {
        id,
        newId: options.newId ?? newId("itm"),
        to: { kind: "date", on: to },
        ...(options.when === undefined ? {} : { when: options.when }),
        today: todayOf(),
        ...(options.seen === undefined ? {} : { seen: options.seen }),
      });
      if (sent && options.quiet !== true)
        showToast({
          message: m.someday_promoted_toast({ to: formatShort(to) }),
          action: {
            label: m.common_undo(),
            onClick: () => void write("plan-items.revert-move", { id, correction: true }),
          },
        });
      return sent;
    };

    return {
      add: async ({ title, category, on, when, memo, place, outdoor, parent }) => {
        const sent = await write("plan-items.create", {
          id: newId("itm"),
          title,
          category,
          placement: { kind: "date", on },
          ...(when === undefined || when.kind === "allDay" ? {} : { when }),
          ...(memo === undefined || memo === "" ? {} : { memo }),
          ...(place === undefined || place.text.trim() === "" ? {} : { place }),
          ...(outdoor === true ? { outdoor } : {}),
          ...(parent === undefined ? {} : { parent }),
        });
        if (sent && posthogEnabled) posthog.capture("plan_item_created", { placement: "date" });
        return sent;
      },
      addSeries: async ({ title, category, start, rrule, when }) => {
        const sent = await write("plan-series.create", {
          id: newId("ser"),
          title,
          category,
          rrule,
          start,
          ...(when === undefined ? {} : { when }),
        });
        if (sent && posthogEnabled) posthog.capture("plan_series_created");
        return sent;
      },
      addToSomeday: async ({ title, category, memo, place, outdoor, parent }) => {
        const sent = await write("plan-items.create", {
          id: newId("itm"),
          title,
          category,
          placement: { kind: "someday" },
          ...(memo === undefined || memo === "" ? {} : { memo }),
          ...(place === undefined || place.text.trim() === "" ? {} : { place }),
          ...(outdoor === true ? { outdoor } : {}),
          ...(parent === undefined ? {} : { parent }),
        });
        if (sent && posthogEnabled) posthog.capture("plan_item_created", { placement: "someday" });
        return sent;
      },
      repeatMonthly: (entry) =>
        entry.ref.kind === "item"
          ? write("plan-items.repeat", {
              id: entry.ref.id,
              seriesId: newId("ser"),
              rrule: monthlyRrule(partsOf(entry.on).day),
            })
          : Promise.resolve(false),
      toggle: async (entry) => {
        const today = todayOf();
        const sent =
          entry.ref.kind === "item"
            ? entry.state === "done"
              ? await write("plan-items.reopen", { id: entry.ref.id })
              : await write("plan-items.complete", { id: entry.ref.id, today })
            : entry.state === "done"
              ? await write("occurrences.reopen", { seriesId: entry.ref.seriesId, date: entry.ref.date })
              : await write("occurrences.complete", {
                  seriesId: entry.ref.seriesId,
                  date: entry.ref.date,
                  today,
                });
        if (sent && entry.state !== "done" && posthogEnabled)
          posthog.capture("plan_item_completed", { is_recurring: entry.ref.kind === "occurrence" });
        return sent;
      },
      checkSomeday: async (item) => {
        const sent = await write("plan-items.complete", {
          id: item.id,
          today: todayOf(),
          seen: seenOf(item),
        });
        if (sent) {
          if (posthogEnabled) posthog.capture("plan_item_completed", { is_recurring: false });
          showToast({
            message: m.someday_checked_toast(),
            timeout: CHECKED_TOAST_MS,
            action: {
              label: m.common_undo(),
              onClick: () => void write("plan-items.reopen", { id: item.id }),
            },
          });
        }
        return sent;
      },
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
      removeSeries: (seriesId) => write("plan-series.delete", { id: seriesId, today: todayOf() }),
      excludeOccurrence: (entry) =>
        entry.ref.kind === "occurrence"
          ? write("occurrences.exclude", { seriesId: entry.ref.seriesId, date: entry.ref.date })
          : Promise.resolve(false),
      promote,
      promoteMany: async (ids, to) => {
        const results = await Promise.all(ids.map((id) => promote(id, to, { quiet: true })));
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
      },
    };
  }, [write]);
};
