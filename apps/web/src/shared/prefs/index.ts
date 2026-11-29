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
  /** `괜찮아요` was said to the offer of notifications on this device: it is not asked again (the settings turn them on). */
  readonly notifyAsked: boolean;
  /** The newest refused record the person has seen on the list of them: the red warning in the head is for what is newer. */
  readonly rejectedSeen: number;
  readonly dismissInstall: () => void;
  readonly askedNotify: () => void;
  readonly markSuggestShown: (period: string) => void;
  readonly closeOutdoor: (key: string) => void;
  readonly markRejectedSeen: (newest: number) => void;
}

export const usePrefs = create<Prefs>()(
  persist(
    (set) => ({
      installDismissed: false,
      suggestShown: [],
      outdoorClosed: [],
      notifyAsked: false,
      rejectedSeen: 0,
      markRejectedSeen: (newest) =>
        set((state) => (newest > state.rejectedSeen ? { rejectedSeen: newest } : state)),
      dismissInstall: () => set({ installDismissed: true }),
      askedNotify: () => set({ notifyAsked: true }),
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
