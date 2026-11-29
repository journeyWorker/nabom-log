import type { StripLine } from "../model/derive.ts";
import { RoutineSticker } from "./routine-sticker.tsx";
import { m } from "~/shared/i18n/index.ts";
import { StickerSlot } from "~/shared/ui/art/index.ts";
import { Pressable } from "~/shared/ui/index.ts";
import { StickerPresence, StickerStick, tiltOf } from "~/shared/ui/motion/index.ts";
import { useJustChanged } from "../model/use-just-changed.ts";

/** The one diameter of a routine's mark, as the schedule's rows have it; the press area around it is the 44px `size-target`. */
const MARK = 28;

/**
 * One routine of the line over the axis: its circle (44px to press) with its name under it. The circle is the dotted
 * place or the sticker (the acorn when the day was not one it was planned for); a press sticks it or takes it off and
 * asks nothing. A routine that rests on the day is a still mark that takes no press. On a day that has not come the
 * circle is the dotted place and does not take a press.
 */
export function RoutineMark({
  line,
  locked,
  onToggle,
}: {
  readonly line: StripLine;
  /** The day has not come: nothing is stuck. */
  readonly locked: boolean;
  readonly onToggle: (line: StripLine) => void;
}) {
  const { routine, sticker, resting } = line;
  const stuck = sticker !== undefined;
  const landed = useJustChanged(stuck) && stuck;
  const bonus = sticker?.kind === "more";
  const label = resting
    ? m.routine_row_resting({ name: routine.name })
    : (bonus ? m.routine_row_more : stuck ? m.routine_row_done : m.routine_row_open)({
        name: routine.name,
      });
  return (
    <li className="shrink-0">
      <Pressable
        aria-label={label}
        disabled={locked || resting}
        onClick={() => onToggle(line)}
        className="group flex w-16 flex-col items-center rounded-chip disabled:opacity-40"
      >
        <span className="flex size-target items-center justify-center">
          <span className="grid size-mark place-items-center transition-transform duration-75 ease-out group-active:scale-92 motion-reduce:transition-none *:col-start-1 *:row-start-1">
            {resting ? (
              <span
                aria-hidden
                className="flex size-mark items-center justify-center rounded-full bg-tile text-caption font-medium text-muted-foreground"
              >
                {m.routine_rest_mark()}
              </span>
            ) : (
              <>
                {!stuck && <StickerSlot size={MARK} />}
                <StickerPresence show={stuck}>
                  <StickerStick tilt={tiltOf(sticker?.id ?? routine.id)} play={landed}>
                    <RoutineSticker
                      color={routine.color}
                      kind={sticker?.kind ?? "planned"}
                      size={MARK}
                      className={bonus ? undefined : "rounded-full shadow-raised"}
                    />
                  </StickerStick>
                </StickerPresence>
              </>
            )}
          </span>
        </span>
        <span
          aria-hidden
          title={routine.name}
          className="-mt-1 line-clamp-2 w-full px-1 text-center text-caption leading-4 break-words text-muted-foreground"
        >
          {routine.name}
        </span>
      </Pressable>
    </li>
  );
}
