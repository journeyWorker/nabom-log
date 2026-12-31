import { Duration } from "effect";
import { useIsPresent } from "motion/react";
import { useEffect, useState } from "react";
import { afterDelay } from "../runtime/index.ts";
import { Fade } from "./motion/fade.tsx";
import { Skeleton } from "./skeleton.tsx";

/** How long the place waits before it is drawn: what is read from this device answers in a few milliseconds, and a skeleton that came and went in them is a blink. */
const DRAWN_AFTER = Duration.millis(150);

/**
 * The place of something that is read from this device before the screen can be drawn (a draft of what was typed): it
 * holds its room from the first frame and draws the skeleton only if the wait is a wait. `className` is the room it
 * holds, as a skeleton's is.
 */
export function LocalWait({ className }: { readonly className: string }) {
  const [drawn, setDrawn] = useState(false);
  const present = useIsPresent();
  useEffect(() => {
    if (!present || drawn) return undefined;
    return afterDelay(DRAWN_AFTER, () => setDrawn(true));
  }, [drawn, present]);
  return (
    <Fade face={drawn && "waiting"} className={`${className} [&>div]:size-full`}>
      <Skeleton aria-hidden className="size-full rounded-[inherit]" />
    </Fade>
  );
}
