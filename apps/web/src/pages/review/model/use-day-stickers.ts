import { useMemo } from "react";
import type { RoutineColor, StickerKind } from "@nabom/domain";
import {
  bonusOn,
  countedOn,
  datedEntries,
  rowsOn,
  usePlanSnapshot,
} from "~/entities/plan-item/index.ts";
import { dayLines, useRoutineData } from "~/entities/routine/index.ts";
import type { Category } from "~/shared/api/index.ts";
import { monthOf, type LocalDate } from "~/shared/lib/dates.ts";

/** One sticker of the day, in the order it is laid out: a plan's, a routine's, or an acorn (a bonus). */
export type DaySticker =
  | { readonly key: string; readonly kind: "plan"; readonly category: Category }
  | {
      readonly key: string;
      readonly kind: "routine";
      readonly color: RoutineColor;
      readonly sticker: StickerKind;
    }
  | { readonly key: string; readonly kind: "acorn" };

export interface DayStickers {
  /** Every read it stands on has an answer (or cannot have one): the flow knows whether the day had a sticker. */
  readonly settled: boolean;
  readonly stickers: ReadonlyArray<DaySticker>;
}

/**
 * What was stuck on the day: the plans done on it (a sticker in their category), the routines stuck, and the acorns
 * (plans done early for a later day, a routine stuck on a day it was not planned for). The plans and the routines are
 * the same reads the day's page makes, so asking here costs no request.
 */
export function useDayStickers(date: LocalDate): DayStickers {
  const plans = usePlanSnapshot(date, date);
  const routines = useRoutineData(monthOf(date));
  const planStickers = useMemo((): ReadonlyArray<DaySticker> => {
    const all = datedEntries(plans.snapshot);
    const done = countedOn(rowsOn(all, date), date).filter((entry) => entry.state === "done");
    return [
      ...done.map((entry): DaySticker => ({
        key: entry.key,
        kind: "plan",
        category: entry.category,
      })),
      ...bonusOn(all, date).map((entry): DaySticker => ({
        key: `${entry.key}/acorn`,
        kind: "acorn",
      })),
    ];
  }, [plans.snapshot, date]);
  const routineStickers = useMemo(
    (): ReadonlyArray<DaySticker> =>
      routines.status === "success"
        ? dayLines(routines.data, date).flatMap(({ routine, sticker }): ReadonlyArray<DaySticker> =>
            sticker === undefined
              ? []
              : sticker.kind === "more"
                ? [{ key: sticker.id, kind: "acorn" }]
                : [
                    {
                      key: sticker.id,
                      kind: "routine",
                      color: routine.color,
                      sticker: sticker.kind,
                    },
                  ],
          )
        : [],
    [routines.status, routines.data, date],
  );
  const stickers = useMemo(
    () => [...planStickers, ...routineStickers],
    [planStickers, routineStickers],
  );
  return { settled: plans.status !== "pending" && routines.status !== "pending", stickers };
}
