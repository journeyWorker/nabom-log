import type { EmotionState } from "@nabom/domain";
import { AnimatePresence, motion, useAnimate } from "motion/react";
import { useEffect, useRef } from "react";
import { EmotionFace, EmotionName, emotionTint } from "~/entities/day-record/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { IconPen } from "~/shared/ui/art/index.ts";
import { useLandscapeWindow, useWindowClass } from "~/shared/lib/window/index.ts";
import { Button, ChoiceCard, ChoiceGroup, Pressable } from "~/shared/ui/index.ts";
import { FACE_LAYOUT } from "./face-layout.ts";
import { DURATIONS, EASES, Fade, useReducedMotion } from "~/shared/ui/motion/index.ts";

/** How far the big face is dragged sideways, in px, before the next or the one before comes. */
const DRAG_TURN = 48;

/** The big face in its tile: 160 of the tile's 208px, whatever height the tile has (D132). */
const FACE_IN_TILE = "size-[calc(var(--tile)*10/13)]";

/**
 * The emotion's step: one big face in its colour with its name, and under it every emotion as a card with its face and
 * its name (Avara's `radio-button`, icon-cards: the chosen one is `selected-mark`), four to a row at every width (C-8 of
 * the design review of 2026.12.02-7; with the sixteen the app gives, `감정 관리` stands alone on a fifth row, as it does
 * for some counts of the person's own: emotion-more-2 F1), and `감정 관리` as the
 * last cell of the faces (evening-review F3: at the end of the faces): a cell of the same size, drawn as a way and not a
 * choice (no face of its own, a dashed edge, the pen and the quiet ink), so it is always the faces' last cell; in a window
 * that is short for it the big face gives up height for the faces (D132), and with up to five rows of them (nineteen emotions) `감정 관리` is in
 * sight above the button at the foot, unscrolled (QA 2026.12.02-7 P3-2). The big face is
 * swiped (or the small one pressed, or an arrow key pressed on the row) and the one in the middle changes: it springs in
 * its new place, the tile takes the emotion's colour, a short vibration is given on a device that has one, and while it
 * rests it breathes (4s). The row reads `설렘, 9개 중 3번째`. `pressed` counts the presses of `이 감정으로` (the page's
 * button): each makes the face press and spring back before it flies to the head of the next step. Motion reduced:
 * the new face stands in the old one's place at once, and nothing breathes or flies.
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
  const reduce = useReducedMotion();
  /* a wide window lower than it is wide (a tablet on its side, a desktop): the big face and its name stand left of the
     faces, whose five rows and `감정 관리` then fit under the head (단두대 #153, D134). The window's own height decides it,
     the keyboard not counted, so nothing is laid out anew while a keyboard comes or goes; phones and an open fold keep the
     big face over the faces (D132) */
  const windowClass = useWindowClass();
  const side = useLandscapeWindow() && windowClass.size === "expanded" && windowClass.columns > 1;
  const index = Math.max(
    0,
    choices.findIndex((emotion) => emotion.id === selectedId),
  );
  const current = choices[index];
  const [scope, animate] = useAnimate<HTMLSpanElement>();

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
  const clear = (
    <Fade
      inline
      face={onClear !== undefined && "clear"}
      className={side ? undefined : "col-start-3 justify-self-end"}
    >
      <Button
        variant="ghost"
        size="touch"
        className="px-3 text-label text-muted-foreground"
        onClick={onClear}
      >
        {m.record_unchoose()}
      </Button>
    </Fade>
  );
  const turn = (by: -1 | 1): void => {
    const to = choices[index + by];
    if (to !== undefined) onSelect(to.id);
  };

  return (
    <section
      aria-label={m.record_step_mood()}
      className={
        side
          ? "flex flex-1 items-start justify-center gap-4 py-2"
          : "flex flex-1 flex-col items-center py-2"
      }
    >
      <div className={side ? "flex w-52 shrink-0 flex-col items-center gap-5 pt-2" : "contents"}>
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
          /* the big face takes the height the step leaves it (D132), at every width: this is a size container that grows
           into what is left of the page above the bar of `이 감정으로`, and the tile is that height, at most its full
           208px and at least 96px, so the five rows of faces and `감정 관리` stand whole above the bar from a phone 844px
           tall and on an open fold (859×870, QA 2026.12.03-9 P2-1). The page is laid out on the window without the
           keyboard (`keyboardFree` of the page): a keyboard of the line, still going as this step is drawn, changes nothing
           here (P2-2) */
          className={
            side
              ? "flex w-full touch-pan-y justify-center [--tile:13rem]"
              : "flex max-h-52 min-h-24 w-full flex-1 basis-0 touch-pan-y justify-center [container-type:size] [--tile:clamp(6rem,100cqh,13rem)]"
          }
        >
          <div
            data-slot="mood-tile"
            style={{ backgroundColor: emotionTint(current) }}
            className="flex size-(--tile) items-center justify-center rounded-group transition-colors duration-200 motion-reduce:transition-none"
          >
            <motion.span layoutId={reduce ? undefined : FACE_LAYOUT} className="block rounded-full">
              {/* Keep both faces in the same grid cell until the older face has faded. */}
              <span ref={scope} className="grid">
                <AnimatePresence initial={false} custom={reduce}>
                  <motion.span
                    key={current.id}
                    initial={reduce ? { opacity: 0 } : { scale: 0.82, opacity: 0 }}
                    animate={{
                      ...(reduce ? {} : { scale: 1 }),
                      opacity: 1,
                      transition: {
                        ...(reduce
                          ? {}
                          : { scale: { type: "spring", stiffness: 420, damping: 22 } }),
                        opacity: {
                          duration: reduce ? DURATIONS.fast : DURATIONS.base,
                          ease: EASES.enter,
                        },
                      },
                    }}
                    variants={{
                      leave: (reduced: boolean) => ({
                        opacity: 0,
                        transition: {
                          duration: reduced ? DURATIONS.instant : DURATIONS.fast,
                          ease: EASES.exit,
                        },
                      }),
                    }}
                    exit="leave"
                    className="col-start-1 row-start-1 block"
                  >
                    <motion.span
                      animate={reduce ? { scale: 1 } : { scale: [1, 1.04, 1] }}
                      transition={
                        reduce
                          ? { duration: 0 }
                          : { duration: 4, repeat: Infinity, ease: "easeInOut" }
                      }
                      className="block"
                    >
                      <EmotionFace
                        emotion={current}
                        size={160}
                        decorative
                        className={FACE_IN_TILE}
                      />
                    </motion.span>
                  </motion.span>
                </AnimatePresence>
              </span>
            </motion.span>
          </div>
        </motion.div>
        {/* D136: Reserve the same row with or without a saved emotion so the grid does not move. */}
        <div
          className={
            side
              ? "contents"
              : "grid min-h-target w-full grid-cols-[1fr_minmax(0,2fr)_1fr] items-center gap-2"
          }
        >
          <Fade inline face={current.id} className="col-start-2 text-center text-title font-bold">
            <span aria-hidden>
              <EmotionName name={current.name} />
            </span>
          </Fade>
          {clear}
        </div>
      </div>
      <ChoiceGroup
        aria-label={m.record_mood_group()}
        value={current.id}
        onValueChange={(next) => {
          if (typeof next === "string") onSelect(next);
        }}
        className={side ? "min-w-0 flex-1" : "mt-5 w-full"}
      >
        <div className="grid w-full grid-cols-4 gap-2 px-1 py-2">
          {choices.map((emotion, place) => (
            <ChoiceCard
              key={emotion.id}
              value={emotion.id}
              aria-label={m.record_face_option({
                name: emotion.name,
                total: choices.length,
                n: place + 1,
              })}
              icon={<EmotionFace emotion={emotion} size={44} decorative />}
              label={<EmotionName name={emotion.name} />}
            />
          ))}
          {/* the arrow keys go round the faces only; Tab goes on from the chosen face to this cell */}
          <Pressable
            onClick={onManage}
            className="flex min-w-0 flex-col items-center justify-start gap-1 rounded-surface border border-dashed border-border px-1 py-2 text-muted-foreground transition-transform duration-instant ease-out active:scale-[0.97] motion-reduce:transition-none"
          >
            <span aria-hidden className="flex size-11 items-center justify-center">
              <IconPen size={24} />
            </span>
            <span className="w-full truncate text-center text-label">{m.record_manage()}</span>
          </Pressable>
        </div>
      </ChoiceGroup>
    </section>
  );
}
