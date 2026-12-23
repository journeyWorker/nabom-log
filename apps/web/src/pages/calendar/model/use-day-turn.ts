import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import type { LocalDate } from "~/shared/lib/dates.ts";
import { openDayAnew } from "~/shared/lib/day-place.ts";

/** The week changes this same surface. Unseat the old rows on release instead of holding them for a document snapshot. */
export function useDayTurn(date: LocalDate, today: LocalDate) {
  const navigate = useNavigate();
  const [leaving, setLeaving] = useState<LocalDate>();
  if (leaving !== undefined && leaving !== date) setLeaving(undefined);
  const goTo = (target: LocalDate): void => {
    if (target === date) return;
    setLeaving(date);
    openDayAnew(target);
    void navigate(
      target === today
        ? { to: "/day", replace: true, viewTransition: false }
        : { to: "/day/$date", params: { date: target }, replace: true, viewTransition: false },
    );
  };
  return { turning: leaving === date, goTo };
}
