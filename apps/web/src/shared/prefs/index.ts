/** The device's view settings: the only zustand store. Setters are synchronous and the persist key carries a version. */
import { create } from "zustand";
import { persist } from "zustand/middleware";

interface Prefs {
  /** The install guide was closed on this device. */
  readonly installDismissed: boolean;
  /** Periods (`w:2026-11-22`, `m:2026-11`) whose suggestion card was already shown here. */
  readonly suggestShown: ReadonlyArray<string>;
  /** The plans (an item's id, or `<series>/<day>`) whose heat, cold or ultraviolet line was closed on this device. */
  readonly outdoorClosed: ReadonlyArray<string>;
  readonly dismissInstall: () => void;
  readonly markSuggestShown: (period: string) => void;
  readonly closeOutdoor: (key: string) => void;
}

export const usePrefs = create<Prefs>()(
  persist(
    (set) => ({
      installDismissed: false,
      suggestShown: [],
      outdoorClosed: [],
      dismissInstall: () => set({ installDismissed: true }),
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
