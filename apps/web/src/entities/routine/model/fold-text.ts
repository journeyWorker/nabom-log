import { m } from "~/shared/i18n/index.ts";

/**
 * What the folded line over the axis says of the routines (C-645): `루틴 1/2`, the done and the routines that have an
 * occurrence on the day; a sticker on a routine with no weekday is `+1` beside it, and when there is only that `루틴 +1`.
 * Nothing when the day has no routine to say.
 */
export const routineFoldText = (count: {
  readonly done: number;
  readonly total: number;
  readonly extra: number;
}): string | undefined => {
  if (count.total + count.extra === 0) return undefined;
  if (count.total === 0) return m.day_fold_routines_extra_only({ extra: count.extra });
  if (count.extra > 0) return m.day_fold_routines_extra(count);
  return m.day_fold_routines({ done: count.done, total: count.total });
};
