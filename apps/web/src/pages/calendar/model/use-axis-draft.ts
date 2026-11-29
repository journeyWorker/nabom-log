import { useCallback } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { LocalDate } from "~/shared/lib/dates.ts";

/** The block of a new plan on the axis while its title is being written: where it stands and what is written. */
export interface AxisDraft {
  readonly start: number;
  readonly end: number;
  readonly title: string;
}

interface Stored {
  readonly day: LocalDate | undefined;
  readonly draft: AxisDraft | undefined;
  readonly put: (day: LocalDate, draft: AxisDraft | undefined) => void;
}

/**
 * The one new block being written, kept in the tab's session storage: a window that is folded or unfolded, or a page that
 * the browser draws anew, finds the block and its title as they were (what is written in a field is never lost to the
 * window changing shape). It is the block of one day; another day's block is not shown on this one.
 */
const useStored = create<Stored>()(
  persist(
    (set) => ({
      day: undefined,
      draft: undefined,
      put: (day, draft) => set({ day: draft === undefined ? undefined : day, draft }),
    }),
    { name: "nabom.axis-draft.v1", version: 1, storage: createJSONStorage(() => sessionStorage) },
  ),
);

/** The day's new block, when it has one, and the way to change or take it away (`undefined`). */
export function useAxisDraft(
  day: LocalDate,
): readonly [AxisDraft | undefined, (next: AxisDraft | undefined) => void] {
  const draft = useStored((state) => (state.day === day ? state.draft : undefined));
  const set = useCallback(
    (next: AxisDraft | undefined) => useStored.getState().put(day, next),
    [day],
  );
  return [draft, set];
}
