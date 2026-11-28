import { useState } from "react";
import type { LocalDate } from "~/shared/lib/dates.ts";

/** The days whose band was opened out (`N개 더`), for as long as the app is open: coming back from a plan's page, the band is as it was left. */
const opened = new Set<LocalDate>();

/** Whether the band of `date` is opened out, and the way to open it out or fold it again. */
export function useBandOpen(date: LocalDate): readonly [boolean, (open: boolean) => void] {
  const [all, setAll] = useState(() => opened.has(date));
  const [seen, setSeen] = useState(date);
  if (seen !== date) {
    setSeen(date);
    setAll(opened.has(date));
  }
  return [
    all,
    (open) => {
      if (open) opened.add(date);
      else opened.delete(date);
      setAll(open);
    },
  ];
}
