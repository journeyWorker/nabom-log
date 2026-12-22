import type { EmotionState } from "@nabom/domain";
import { AnimatePresence, motion, useIsPresent } from "motion/react";
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { EmotionFace } from "~/entities/day-record/index.ts";
import { cn } from "~/shared/lib/classes/index.ts";
import { DURATIONS, EASES, useReducedMotion } from "~/shared/ui/motion/index.ts";

/** The big face in its tile: 160 of the tile's 208px, whatever height the tile has (D132). */
const FACE_IN_TILE = "size-[calc(var(--tile)*10/13)]";

/** ms the face before goes on standing at the longest, from when the name beside it became another's. */
const PICTURE_WAIT = 500;

/**
 * The big face of the emotion's step, filling a grid cell. Another emotion's face is drawn unseen over the one standing
 * and takes its place only once its picture can be drawn, so the face before does not leave a busy phone's tile empty
 * (`motion.md`: 새 그림과 옛 그림이 같은 칸에서 교차). A picture that cannot be opened takes the place at once. The face
 * before stands `PICTURE_WAIT` at the longest, counted from when the wait began however many are pressed past, and not
 * at all once its emotion is gone from `choices`.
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
     picture's own fade is a second clock, which can start a frame after the face before has gone) */
  const [standing, setStanding] = useState({ id: current.id, inTime: false });
  const before =
    standing.id === current.id ? undefined : choices.find((emotion) => emotion.id === standing.id);
  const waiting = before !== undefined;
  // the emotion that stood is gone from the list: there is no face to hold the next one back for
  if (!waiting && standing.id !== current.id) setStanding({ id: current.id, inTime: false });

  // the one asked for when the time is up, not when the wait began
  const giveUp = useEffectEvent(() => setStanding({ id: current.id, inTime: false }));
  useEffect(() => {
    if (!waiting) return undefined;
    const late = setTimeout(giveUp, PICTURE_WAIT);
    return () => clearTimeout(late);
  }, [waiting, standing.id]);

  return (
    <AnimatePresence initial={false} custom={reduce}>
      {(before === undefined ? [current] : [before, current]).map((emotion) => (
        <Face
          key={emotion.id}
          emotion={emotion}
          reduce={reduce}
          incoming={waiting && emotion.id === current.id}
          quiet={standing.inTime && emotion.id === standing.id}
          onSettled={() => setStanding({ id: emotion.id, inTime: true })}
        />
      ))}
    </AnimatePresence>
  );
}

/** One face of the tile. While `incoming` it is not seen, and it says when its picture can be drawn, or cannot be. */
function Face({
  emotion,
  reduce,
  incoming,
  quiet,
  onSettled,
}: {
  readonly emotion: EmotionState;
  readonly reduce: boolean;
  readonly incoming: boolean;
  readonly quiet: boolean;
  readonly onSettled: () => void;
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

  const unseen = reduce ? { opacity: 0 } : { scale: 0.82, opacity: 0 };
  return (
    <motion.span
      ref={face}
      initial={unseen}
      animate={
        incoming
          ? unseen
          : {
              ...(reduce ? {} : { scale: 1 }),
              opacity: 1,
              transition: {
                ...(reduce ? {} : { scale: { type: "spring", stiffness: 420, damping: 22 } }),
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
