import type { EmotionState } from "@nabom/domain";
import { motion, useAnimate, useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";
import { EmotionFace, emotionTint } from "~/entities/day-record/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { Button, Choice, ChoiceGroup } from "~/shared/ui/index.ts";
import { FACE_LAYOUT } from "./face-layout.ts";

/** How far the big face is dragged sideways, in px, before the next or the one before comes. */
const DRAG_TURN = 48;

/**
 * The emotion's step: one big face in its colour with its name, and under it a row of the small faces. The big face is
 * swiped (or the small one pressed, or an arrow key pressed on the row) and the one in the middle changes: it springs in
 * its new place, the tile takes the emotion's colour, a short vibration is given on a device that has one, and while it
 * rests it breathes (4s). The row reads `설렘, 9개 중 3번째`. `pressed` counts the presses of `이 감정으로` (the page's
 * button): each makes the face press and spring back before it flies to the head of the next step. Motion reduced:
 * the face is swapped by opacity and nothing breathes or flies.
 */
export function MoodStep({
  choices,
  selectedId,
  pressed,
  onSelect,
  onManage,
  onClear,
}: {
  readonly choices: ReadonlyArray<EmotionState>;
  readonly selectedId: string;
  readonly pressed: number;
  readonly onSelect: (id: string) => void;
  readonly onManage: () => void;
  /** Takes the day's emotion off (only when the day has one). */
  readonly onClear?: (() => void) | undefined;
}) {
  const reduce = useReducedMotion() === true;
  const index = Math.max(
    0,
    choices.findIndex((emotion) => emotion.id === selectedId),
  );
  const current = choices[index];
  const row = useRef<HTMLDivElement>(null);
  const [scope, animate] = useAnimate<HTMLSpanElement>();

  /* the small face in the middle is brought into the row's view when the choice changes (never the page) */
  useEffect(() => {
    row.current
      ?.querySelector<HTMLElement>("[data-checked]")
      ?.scrollIntoView?.({ inline: "center", block: "nearest" });
  }, [selectedId]);

  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    navigator.vibrate?.(8);
  }, [selectedId]);

  useEffect(() => {
    if (pressed > 0 && !reduce)
      void animate(
        scope.current,
        { scale: [1, 0.9, 1.08, 1] },
        { duration: 0.16, ease: "easeOut" },
      );
  }, [pressed, reduce, animate, scope]);

  if (current === undefined) return null;
  const turn = (by: -1 | 1): void => {
    const to = choices[index + by];
    if (to !== undefined) onSelect(to.id);
  };

  return (
    <section
      aria-label={m.record_step_mood()}
      className="flex flex-1 flex-col items-center gap-5 py-2"
    >
      <motion.div
        drag={reduce ? false : "x"}
        dragDirectionLock
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={0.3}
        dragSnapToOrigin
        onDragEnd={(_event, info) => {
          if (info.offset.x <= -DRAG_TURN) turn(1);
          else if (info.offset.x >= DRAG_TURN) turn(-1);
        }}
        className="flex w-full touch-pan-y justify-center"
      >
        <div
          data-slot="mood-tile"
          style={{ backgroundColor: emotionTint(current) }}
          className="flex size-60 items-center justify-center rounded-group transition-colors duration-200 motion-reduce:transition-none"
        >
          <motion.span layoutId={reduce ? undefined : FACE_LAYOUT} className="block rounded-full">
            <span ref={scope} className="block">
              <motion.span
                key={current.id}
                initial={reduce ? { opacity: 0 } : { scale: 0.82, opacity: 0.6 }}
                animate={
                  reduce
                    ? { opacity: 1, transition: { duration: 0.1 } }
                    : {
                        scale: 1,
                        opacity: 1,
                        transition: { type: "spring", stiffness: 420, damping: 22 },
                      }
                }
                className="block"
              >
                <motion.span
                  animate={reduce ? undefined : { scale: [1, 1.04, 1] }}
                  transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
                  className="block"
                >
                  <EmotionFace emotion={current} size={160} decorative />
                </motion.span>
              </motion.span>
            </span>
          </motion.span>
        </div>
      </motion.div>
      <p aria-hidden className="text-title font-bold">
        {current.name}
      </p>
      <ChoiceGroup
        aria-label={m.record_mood_group()}
        value={current.id}
        onValueChange={(next) => {
          if (typeof next === "string") onSelect(next);
        }}
        className="w-full"
      >
        <div
          ref={row}
          className="flex w-full items-center gap-2 overflow-x-auto px-1 py-2 [scrollbar-width:none]"
        >
          {choices.map((emotion, place) => (
            <Choice
              key={emotion.id}
              value={emotion.id}
              aria-label={m.record_face_option({
                name: emotion.name,
                total: choices.length,
                n: place + 1,
              })}
              className="flex shrink-0 items-center justify-center rounded-full p-0.5 ring-offset-2 ring-offset-background data-checked:ring-2 data-checked:ring-primary"
            >
              <EmotionFace emotion={emotion} size={52} decorative />
            </Choice>
          ))}
          <Button
            variant="ghost"
            size="touch"
            className="shrink-0 px-3 text-label text-muted-foreground"
            onClick={onManage}
          >
            {m.record_manage()}
          </Button>
        </div>
      </ChoiceGroup>
      {onClear !== undefined && (
        <Button
          variant="ghost"
          size="touch"
          className="px-3 text-label text-muted-foreground"
          onClick={onClear}
        >
          {m.record_unchoose()}
        </Button>
      )}
    </section>
  );
}
