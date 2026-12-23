import { useNavigate, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import type { LocalDate } from "~/shared/lib/dates.ts";
import { openDayAnew } from "~/shared/lib/day-place.ts";
import { stepWeek } from "./week.ts";

/** The week changes this same surface. Unseat the old rows on release instead of holding them for a document snapshot. */
export function useDayTurn(date: LocalDate, today: LocalDate) {
  const navigate = useNavigate();
  const router = useRouter();
  const [leaving, setLeaving] = useState<LocalDate>();
  if (leaving !== undefined && leaving !== date) setLeaving(undefined);
  /* the day the app is on its way to (the address the router was last asked for): the drawn `date` lags it until the move
     is drawn, and a press in that while counts from where the last one goes */
  const asked = (): LocalDate => {
    const day = /^\/day(?:\/([^/]+))?/.exec(router.latestLocation.pathname);
    return day === null ? date : (day[1] ?? today);
  };
  const goTo = (target: LocalDate): void => {
    if (target === asked()) return;
    /* back to the day still drawn, before the other one was: its rows are not turned away */
    setLeaving(target === date ? undefined : date);
    openDayAnew(target);
    void navigate(
      target === today
        ? { to: "/day", replace: true, viewTransition: false }
        : { to: "/day/$date", params: { date: target }, replace: true, viewTransition: false },
    );
  };
  const step = (by: -1 | 1): void => goTo(stepWeek(asked(), by));
  return { turning: leaving === date, onGo: goTo, onStep: step };
}
