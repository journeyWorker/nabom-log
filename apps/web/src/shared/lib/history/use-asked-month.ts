import { useRouter } from "@tanstack/react-router";
import { isYearMonth, monthOf, todayOf, type YearMonth } from "../dates.ts";

/** The month a location asks for: `?m=`, or this month without one. */
export const monthAskedBy = ({ search }: { readonly search: object }): YearMonth => {
  const { m } = search as { readonly m?: unknown };
  return typeof m === "string" && isYearMonth(m) ? m : monthOf(todayOf());
};

/**
 * The month the screen is on its way to (`?m=` of the address the router was last asked for; this month without one), for
 * a step from one month to the next: a step counted from the month that is drawn asks for the same month again when the
 * move before it is not drawn yet. It is read at the press and the address is its only record, so a back, a refused move
 * or a swipe leaves nothing old behind.
 */
export function useAskedMonth(): () => YearMonth {
  const router = useRouter();
  return () => monthAskedBy(router.latestLocation);
}
