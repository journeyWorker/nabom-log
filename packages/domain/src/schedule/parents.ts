import { evolve } from "./evolve.ts";
import type { ScheduleEvent } from "./events.ts";
import { hasOccurrence } from "./occurrence-rules.ts";
import { type Refusal } from "./decision.ts";
import { faceOf, overrideKey, type PlanItemState, type World } from "./state.ts";
import {
  type Category,
  type ItemParent,
  kindOf,
  MAX_CHILDREN,
  parentKey,
  parentOfKey,
} from "./values.ts";

/** The plan or event a to-do would hang on, as the rows say it is now. */
export interface FoundParent {
  /** The parent as it is kept: the first plan of its chain, or one day of a repeat. */
  readonly parent: ItemParent;
  readonly key: string;
  readonly category: Category;
  /** Whether it hangs on something itself: it may not, a to-do hangs one level down. */
  readonly hangs: boolean;
}

const spanEnd = (item: Pick<PlanItemState, "when">): { readonly to?: string } =>
  item.when?.kind === "span" ? { to: item.when.to } : {};

/** Whether a day of a repeat is an occurrence that is there: made by its rule (or kept), and not taken out. */
export const occurrenceStands = (world: World, seriesId: string, date: string): boolean => {
  const series = world.series.get(seriesId);
  if (series === undefined) return false;
  const override = world.overrides.get(overrideKey(seriesId, date));
  return hasOccurrence(series, date, override) && override?.excluded !== true;
};

/** The plan a to-do would hang on, or `parent-missing` when the rows hold no such plan (discarded, or a day the repeat does not make). */
export const findParent = (world: World, wanted: ItemParent): FoundParent | Refusal => {
  const key =
    wanted.kind === "item"
      ? (world.items.get(wanted.id)?.chainRoot ?? undefined)
      : parentKey(wanted);
  if (key === undefined) return "parent-missing";
  const parent = parentOfKey(key);
  if (parent.kind === "occurrence") {
    const series = world.series.get(parent.seriesId);
    if (series === undefined || !occurrenceStands(world, parent.seriesId, parent.originalDate))
      return "parent-missing";
    const face = faceOf(
      series,
      parent.originalDate,
      world.overrides.get(overrideKey(parent.seriesId, parent.originalDate)),
    );
    return { parent, key, category: face.category, hangs: false };
  }
  const end = [...world.items.values()].find(
    (item) => item.chainRoot === key && item.movedTo === undefined,
  );
  if (end === undefined) return "parent-missing";
  return { parent, key, category: end.category, hangs: end.parent !== undefined };
};

/** The to-dos that hang on a key: every plan of theirs (a postponed one leaves a trace that hangs too). */
export const hangingOn = (world: World, key: string): ReadonlyArray<PlanItemState> =>
  [...world.items.values()].filter(
    (item) => item.parent !== undefined && parentKey(item.parent) === key,
  );

/**
 * Why a to-do cannot hang on a plan, or nothing when it can: only a to-do hangs and only a plan or an event is hung on,
 * one level, never on itself, at most fifty on one plan. `child` is the to-do's category and the first of its chain.
 */
export const hangRefusal = (
  world: World,
  child: { readonly category: Category; readonly chainRoot: string | undefined },
  found: FoundParent,
): Refusal | undefined => {
  if (kindOf(child.category) !== "todo") return "bad-parent";
  if (kindOf(found.category) === "todo" || found.hangs) return "bad-parent";
  if (child.chainRoot === found.key) return "bad-parent";
  const others = hangingOn(world, found.key).filter(
    (item) => item.movedTo === undefined && item.chainRoot !== child.chainRoot,
  );
  return others.length >= MAX_CHILDREN ? "too-many-children" : undefined;
};

/** A to-do let go of what it hung on. */
export const detached = (item: PlanItemState): ScheduleEvent | undefined =>
  item.parent === undefined
    ? undefined
    : {
        type: "schedule/ItemDetached",
        subject: { kind: "plan-item", id: item.id },
        occurredAt: item.placement.kind === "date" ? item.placement.on : undefined,
        data: {
          was: item.parent,
          ...(item.placement.kind === "date" ? { on: item.placement.on, ...spanEnd(item) } : {}),
        },
      };

/** The events that let go every to-do hanging on a key: its plan is gone. */
export const detachAll = (world: World, key: string): ReadonlyArray<ScheduleEvent> =>
  hangingOn(world, key).flatMap((item) => detached(item) ?? []);

/**
 * After the events of a change to a repeat, the to-dos that hung on a day it no longer makes are let go: the plan they
 * hung on is not there any more.
 */
export const detachOrphans = (
  world: World,
  seriesId: string,
  events: ReadonlyArray<ScheduleEvent>,
): ReadonlyArray<ScheduleEvent> => {
  const after = events.reduce(evolve, world);
  return [...world.items.values()].flatMap((item) =>
    item.parent?.kind === "occurrence" &&
    item.parent.seriesId === seriesId &&
    !occurrenceStands(after, seriesId, item.parent.originalDate)
      ? (detached(item) ?? [])
      : [],
  );
};
