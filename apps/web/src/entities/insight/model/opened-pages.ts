/** The months whose 이 달의 한 장 was opened on this device: the one movement of the page is for the first opening. */
import { useEffect, useState } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { YearMonth } from "~/shared/lib/dates.ts";

interface Opened {
  readonly months: ReadonlyArray<YearMonth>;
  readonly remember: (month: YearMonth) => void;
}

const useOpened = create<Opened>()(
  persist(
    (set) => ({
      months: [],
      remember: (month) =>
        set((state) =>
          state.months.includes(month) ? state : { months: [...state.months, month] },
        ),
    }),
    { name: "nabom.insight.opened.v1", version: 1 },
  ),
);

/** Whether this is the first time the month's page is opened here; the month is remembered as opened. */
export const useFirstOpening = (month: YearMonth): boolean => {
  const [first] = useState(() => !useOpened.getState().months.includes(month));
  useEffect(() => useOpened.getState().remember(month), [month]);
  return first;
};
