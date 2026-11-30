import { useEffect, useState } from "react";
import { cx } from "../lib/classes/index.ts";
import { Skeleton } from "./skeleton.tsx";

/** How long the place waits before it is drawn: what is read from this device answers in a few milliseconds, and a skeleton that came and went in them is a blink. */
const DRAWN_AFTER_MS = 150;

/**
 * The place of something that is read from this device before the screen can be drawn (a draft of what was typed): it
 * holds its room from the first frame and draws the skeleton only if the wait is a wait. `className` is the room it
 * holds, as a skeleton's is.
 */
export function LocalWait({ className }: { readonly className: string }) {
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setDrawn(true), DRAWN_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);
  return <Skeleton aria-hidden className={cx(className, !drawn && "invisible")} />;
}
