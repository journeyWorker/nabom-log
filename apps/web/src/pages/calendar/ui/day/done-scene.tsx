import { DURATIONS, EASES, ImageFade } from "~/shared/ui/motion/index.ts";
import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { characters } from "~/shared/brand/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { cn } from "~/shared/lib/classes/index.ts";
import { useLayerEntry } from "~/shared/lib/history/index.ts";
import { Button, Card, CardContent, CardFooter } from "~/shared/ui/index.ts";

/**
 * The scene that covers the day when its last plan is checked (once a day): a `Card` with the squirrel and what it saw, in a
 * line, and the way into the look back in its foot. Under 600px the scene covers the whole page; from 600px it covers the
 * day's column and the card is 480px at most. On a day whose emotion is already left there is one button, `닫기`; otherwise
 * `돌아보기` (the door's one name, as the date line's) and `나중에`. What is behind it is inert (the page puts that on it),
 * and Esc and the browser's and the phone's back close it (it is a layer: `useLayerEntry`). It is drawn once the checked
 * row's sticker has stuck and burst (`useDoneScene`), so it fades in over 150ms from its first frame. A button or Esc
 * fades it out over 100ms, one way out at a time: while it fades nothing in it takes a press. The back closes it at once,
 * whatever was fading: the back is the last word, and the scene's entry is already passed.
 */
export function DoneScene({
  text,
  written,
  onWrite,
  onClose,
}: {
  readonly text: string;
  /** The day's emotion is already left. */
  readonly written: boolean;
  readonly onWrite: () => void;
  readonly onClose: () => void;
}) {
  const primary = useRef<HTMLButtonElement>(null);
  const [leaving, setLeaving] = useState(false);
  /* the way out that was taken: the timer of its fade, which the back and the scene's end cancel, and whether its end has
     run. The scene is taken away by the page after that end, not in it: a back that lands in between finds it still
     there, and closes nothing more */
  const going = useRef<{ timer: number | undefined; ended: boolean } | undefined>(undefined);
  useEffect(() => primary.current?.focus(), []);
  useEffect(() => () => window.clearTimeout(going.current?.timer), []);
  /* the one end of the scene, whichever way out asks for it first */
  const end = (then: () => void): void => {
    if (going.current?.ended === true) return;
    window.clearTimeout(going.current?.timer);
    going.current = { timer: undefined, ended: true };
    then();
  };
  /* the sticker was seen to stick before it is drawn (`useDoneScene`): it fades in over 150ms, and out over 100ms */
  const leave = (then: () => void): void => {
    if (going.current !== undefined) return;
    going.current = {
      timer: window.setTimeout(() => end(then), DURATIONS.instant * 1000),
      ended: false,
    };
    setLeaving(true);
  };
  useLayerEntry(true, () => leave(onClose));
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={
        leaving
          ? { opacity: 0, transition: { duration: DURATIONS.instant, ease: EASES.exit } }
          : {
              opacity: 1,
              transition: { duration: DURATIONS.fast, ease: EASES.enter },
            }
      }
      data-slot="done-scene"
      role="dialog"
      aria-modal="true"
      aria-label={text}
      onKeyDown={(event) => {
        if (event.key === "Escape") leave(onClose);
      }}
      className={cn(
        "absolute inset-0 z-40 flex items-center justify-center bg-background px-margin",
        leaving && "pointer-events-none",
      )}
    >
      <Card className="w-full max-w-[480px] text-center">
        <CardContent className="flex flex-col items-center gap-6 pt-6">
          <ImageFade
            src={characters.squirrel.jump}
            alt=""
            draggable={false}
            className="h-40 w-auto"
          />
          <p className="text-title font-bold">{text}</p>
        </CardContent>
        <CardFooter className="flex-col items-stretch">
          <Button
            ref={primary}
            size="primary"
            className="w-full"
            onClick={() => leave(written ? onClose : onWrite)}
          >
            {written ? m.common_close() : m.day_done_write()}
          </Button>
          {!written && (
            <Button variant="ghost" size="touch" className="w-full" onClick={() => leave(onClose)}>
              {m.day_done_later()}
            </Button>
          )}
        </CardFooter>
      </Card>
    </motion.div>
  );
}
