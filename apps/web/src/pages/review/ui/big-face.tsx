import type { EmotionState } from "@nabom/domain";
import { Duration } from "effect";
import { AnimatePresence, motion, useIsPresent } from "motion/react";
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { EmotionFace } from "~/entities/day-record/index.ts";
import { cn } from "~/shared/lib/classes/index.ts";
import { afterDelay } from "~/shared/runtime/index.ts";
import { DURATIONS, EASES, useReducedMotion } from "~/shared/ui/motion/index.ts";

/** The big face in its tile: 160 of the tile's 208px, whatever height the tile has (D132). */
const FACE_IN_TILE = "size-[calc(var(--tile)*10/13)]";

/** How long the face before goes on standing at the longest, from when the name beside it became another's. */
const PICTURE_WAIT = Duration.millis(500);

/**
 * The big face of the emotion's step, filling a grid cell. Another emotion's face is drawn unseen over the one standing
 * and takes its place only once its picture can be drawn, so the face before does not leave a busy phone's tile empty
 * (`motion.md`: 새 그림과 옛 그림이 같은 칸에서 교차). The face before then stays until the new one is seen: each fade
 * runs on its own off the main thread, and a busy phone can start the new one a frame after the old one is gone. A
 * picture that cannot be opened takes the place at once. The face before waits for a picture `PICTURE_WAIT` at the
 * longest, counted from when the wait began however many are pressed past, and not at all once its emotion is gone from
 * `choices`.
 */
export function BigFace({
  choices,
  current,
}: {
  readonly choices: ReadonlyArray<EmotionState>;
  readonly current: EmotionState;
}) {
  const reduce = useReducedMotion();
  /* `inTime`: its picture was drawn or could not be as it took the place, so the crossfade alone fades it (the
     picture's own fade is a second clock, which can start a frame after the face before has gone). `under`: the face
     that stays whole beneath this one until this one is seen */
  const [standing, setStanding] = useState<{
    readonly id: string;
    readonly inTime: boolean;
    readonly under?: string | undefined;
  }>({ id: current.id, inTime: false });
  const listed = (id: string | undefined) => choices.find((emotion) => emotion.id === id);
  const before = standing.id === current.id ? undefined : listed(standing.id);
  const waiting = before !== undefined;
  // the emotion that stood is gone from the list, or the one pressed is still whole beneath: nothing to wait for
  if ((!waiting && standing.id !== current.id) || standing.under === current.id)
    setStanding({ id: current.id, inTime: false });
  const takePlace = (inTime: boolean): void =>
    setStanding((was) => ({ id: current.id, inTime, under: was.under ?? was.id }));

  // the one asked for when the time is up, not when the wait began
  const giveUp = useEffectEvent(() => takePlace(false));
  useEffect(() => {
    if (!waiting) return undefined;
    return afterDelay(PICTURE_WAIT, giveUp);
  }, [waiting, standing.id]);

  return (
    <AnimatePresence initial={false} custom={reduce}>
      {[listed(standing.under), before, current]
        .filter((emotion) => emotion !== undefined)
        .map((emotion) => (
          <Face
            key={emotion.id}
            emotion={emotion}
            reduce={reduce}
            incoming={waiting && emotion.id === current.id}
            arriving={standing.under !== undefined && emotion.id === standing.id}
            quiet={standing.inTime && emotion.id === standing.id}
            onSettled={() => takePlace(true)}
            onSeen={() => setStanding(({ id, inTime }) => ({ id, inTime }))}
          />
        ))}
    </AnimatePresence>
  );
}

/**
 * One face of the tile. While `incoming` it is not seen, and it says when its picture can be drawn, or cannot be. While
 * `arriving` it says when it is first seen, so that the face beneath it may go.
 */
function Face({
  emotion,
  reduce,
  incoming,
  arriving,
  quiet,
  onSettled,
  onSeen,
}: {
  readonly emotion: EmotionState;
  readonly reduce: boolean;
  readonly incoming: boolean;
  readonly arriving: boolean;
  readonly quiet: boolean;
  readonly onSettled: () => void;
  readonly onSeen: () => void;
}) {
  const present = useIsPresent();
  const face = useRef<HTMLSpanElement>(null);
  const [settled, setSettled] = useState(false);
  // an emoji has no picture to wait for
  useLayoutEffect(() => {
    if (face.current?.querySelector("img") === null) setSettled(true);
  }, []);
  useEffect(() => {
    if (present && incoming && settled) onSettled();
  }, [present, incoming, settled, onSettled]);
  const seen = useEffectEvent(onSeen);
  const watched = present && arriving;
  useEffect(() => {
    if (!watched) return undefined;
    let frame = requestAnimationFrame(function look() {
      // what this thread reads of the fade is never ahead of what the screen draws of it
      if (face.current !== null && Number(getComputedStyle(face.current).opacity) > 0) seen();
      else frame = requestAnimationFrame(look);
    });
    return () => cancelAnimationFrame(frame);
  }, [watched]);

  const unseen = reduce ? { opacity: 0 } : { scale: 0.82, opacity: 0 };
  return (
    <motion.span
      ref={face}
      initial={unseen}
      animate={
        incoming
          ? unseen
          : {
              // `scale: 1` when reduced too: a face added before the setting was turned on has the small one to leave
              scale: 1,
              opacity: 1,
              transition: {
                scale: reduce ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 22 },
                opacity: {
                  duration: reduce ? DURATIONS.fast : DURATIONS.base,
                  ease: EASES.enter,
                },
              },
            }
      }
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
      /* the picture's `load` and `error` come up to here; `ImageFade` asked for its `decode` first */
      onLoad={(event) => {
        if (event.target instanceof HTMLImageElement)
          // failure-policy: a picture that cannot be decoded is settled too; `ImageFade` says what it shows
          void event.target
            .decode()
            .catch(() => undefined)
            .then(() => setSettled(true));
      }}
      onError={() => setSettled(true)}
      className={cn("col-start-1 row-start-1 block", quiet && "[&_img]:transition-none!")}
    >
      <motion.span
        animate={reduce ? { scale: 1 } : { scale: [1, 1.04, 1] }}
        transition={reduce ? { duration: 0 } : { duration: 4, repeat: Infinity, ease: "easeInOut" }}
        className="block"
      >
        <EmotionFace emotion={emotion} size={160} decorative className={FACE_IN_TILE} />
      </motion.span>
    </motion.span>
  );
}
