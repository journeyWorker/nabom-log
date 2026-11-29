import { monthOfDay } from "./calendar.ts";
import { isBonus, type OverrideState, type PlanItemState } from "./schedule/state.ts";

/**
 * The acorns of a month: a plan or an occurrence of a repeat done before its day counts in the month it was done in. It
 * is in no plan's denominator (ADR 0005 decision 4). A routine's sticker is never an acorn (D68).
 */
export const bonusCount = (
  items: ReadonlyArray<PlanItemState>,
  overrides: ReadonlyArray<OverrideState>,
  month: string,
): number =>
  overrides.filter(
    (override) =>
      override.excluded !== true &&
      override.outcome === "done" &&
      override.doneOn !== undefined &&
      override.doneOn < override.originalDate &&
      monthOfDay(override.doneOn) === month,
  ).length +
  items.filter(
    (item) => isBonus(item) && item.doneOn !== undefined && monthOfDay(item.doneOn) === month,
  ).length;
