import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { characters } from "~/shared/brand/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { Button, Card, CardContent, CardFooter } from "~/shared/ui/index.ts";

/**
 * The scene that covers the day when its last plan is checked (once a day): a `Card` with Ttottungi and what he saw, in a
 * line, and the way into the look back in its foot. Under 600px the scene covers the whole page; from 600px it covers the
 * day's column and the card is 480px at most. On a day whose emotion is already left there is one button, `닫기`; otherwise
 * `오늘 어땠는지 적기` and `나중에`. What is behind it is inert (the page puts that on it), and Esc closes it.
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
  const reduce = useReducedMotion() === true;
  const [leaving, setLeaving] = useState(false);
  useEffect(() => primary.current?.focus(), []);
  /* it does not cover the check at once: the sticker is seen to stick and burst (about 300ms), then the scene fades in over 150ms, and fades out over 100ms */
  const leave = (then: () => void): void => {
    if (reduce) return then();
    setLeaving(true);
    window.setTimeout(then, 100);
  };
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0 }}
      animate={
        leaving
          ? { opacity: 0, transition: { duration: 0.1, ease: "easeIn" } }
          : {
              opacity: 1,
              transition: { duration: reduce ? 0 : 0.15, delay: reduce ? 0 : 0.3, ease: "easeOut" },
            }
      }
      data-slot="done-scene"
      role="dialog"
      aria-modal="true"
      aria-label={text}
      onKeyDown={(event) => {
        if (event.key === "Escape") leave(onClose);
      }}
      className="absolute inset-0 z-40 flex items-center justify-center bg-background px-page"
    >
      <Card className="w-full max-w-[480px] text-center">
        <CardContent className="flex flex-col items-center gap-6 pt-6">
          <img src={characters.ttottungi.jump} alt="" draggable={false} className="h-40 w-auto" />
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
