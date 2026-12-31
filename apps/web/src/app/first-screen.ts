import type { AnyRouter } from "@tanstack/react-router";
import { Duration } from "effect";
import { afterDelay } from "~/shared/runtime/index.ts";

/** Runs `then` once the first screen of this open has been drawn, in a task of its own: what the screen does not need is loaded there. */
export const afterFirstScreen = (router: AnyRouter, then: () => void): void => {
  const stop = router.subscribe("onRendered", () => {
    stop();
    afterDelay(Duration.zero, then);
  });
};
