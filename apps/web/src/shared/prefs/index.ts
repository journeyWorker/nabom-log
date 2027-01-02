/** The device's view settings: the only zustand store. Setters are synchronous and the persist key carries a version. */
import { create } from "zustand";
import { persist } from "zustand/middleware";

/** How the day tab shows a day on this device (D100): its plans as one list, or its hours (`시간표`). A device that never chose one opens the list. */
export type DayView = "list" | "timetable";

interface Prefs {
  /** The install guide was closed on this device. */
  readonly installDismissed: boolean;
  /** Periods (`w:2026-11-22`, `m:2026-11`) whose suggestion card was already shown here. */
  readonly suggestShown: ReadonlyArray<string>;
  /** The plans (an item's id, or `<series>/<day>`) whose heat, cold or ultraviolet line was closed on this device. */
  readonly outdoorClosed: ReadonlyArray<string>;
  /** `괜찮아요` was said to the offer of notifications on this device: it is not asked again (the settings turn them on). */
  readonly notifyAsked: boolean;
  /**
   * Who turned the notifications on on this device, by their id, and `""` once they were turned off here; none on a
   * device that has not said. It is the device's and stays as a login ends: the address the browser still has is the one
   * of the person who turned them on, and is not given for another who signs in.
   */
  readonly notifyOwner: string | undefined;
  /** The newest refused record the person has seen on the list of them: the red warning in the head is for what is newer. */
  readonly rejectedSeen: number;
  /** The view the day was last shown in here: the day opens in it again, another day and a reopened app too. */
  readonly dayView: DayView;
  readonly dismissInstall: () => void;
  readonly askedNotify: () => void;
  readonly setNotifyOwner: (owner: string | undefined) => void;
  readonly markSuggestShown: (period: string) => void;
  readonly closeOutdoor: (key: string) => void;
  readonly markRejectedSeen: (newest: number) => void;
  readonly setDayView: (view: DayView) => void;
}

export const usePrefs = create<Prefs>()(
  persist(
    (set) => ({
      installDismissed: false,
      suggestShown: [],
      outdoorClosed: [],
      notifyAsked: false,
      notifyOwner: undefined,
      rejectedSeen: 0,
      dayView: "list",
      markRejectedSeen: (newest) =>
        set((state) => (newest > state.rejectedSeen ? { rejectedSeen: newest } : state)),
      dismissInstall: () => set({ installDismissed: true }),
      askedNotify: () => set({ notifyAsked: true }),
      setNotifyOwner: (notifyOwner) => set({ notifyOwner }),
      setDayView: (dayView) => set({ dayView }),
      closeOutdoor: (key) =>
        set((state) =>
          state.outdoorClosed.includes(key)
            ? state
            : { outdoorClosed: [...state.outdoorClosed.slice(-99), key] },
        ),
      markSuggestShown: (period) =>
        set((state) =>
          state.suggestShown.includes(period)
            ? state
            : { suggestShown: [...state.suggestShown.slice(-11), period] },
        ),
    }),
    { name: "nabom.prefs.v1", version: 1 },
  ),
);
