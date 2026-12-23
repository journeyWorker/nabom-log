import type { AnyRouter } from "@tanstack/react-router";
import { loadRepeatDays } from "~/entities/plan-item/index.ts";
import { loadAhead } from "~/shared/pwa/index.ts";

/**
 * Loads, once the first screen is drawn, what the app needs only when the person does something: the library that
 * counts a repeat's days (`repeat-days.ts`). It is there before the person has written a repeat.
 */
export const loadAfterFirstScreen = (router: AnyRouter): void => {
  const stop = router.subscribe("onRendered", () => {
    stop();
    // failure-policy: what could not be loaded ahead is asked for again when the app opens with a repeat waiting; until then a repeat is drawn on its first day
    void loadAhead(loadRepeatDays, () => router.state.isLoading).catch(() => undefined);
  });
};
