import type { DayLine } from "../model/derive.ts";
import { RoutineSticker } from "./routine-sticker.tsx";
import { m } from "~/shared/i18n/index.ts";
import { openerProps } from "~/shared/lib/opener-focus.ts";
import { StickerSlot } from "~/shared/ui/art/index.ts";
import { ListRow, Pressable } from "~/shared/ui/index.ts";
import { StickerPresence, StickerStick, tiltOf } from "~/shared/ui/motion/index.ts";
import { useJustChanged } from "../model/use-just-changed.ts";
import { BonusMoment } from "./bonus-moment.tsx";

/** The one diameter of a row's mark, as the schedule's rows have it; the press area around it is the 44px `size-target`. */
const MARK = 28;

/**
 * One routine on a day, in the grammar of a schedule's row: the circle (44px to press) is its dotted place or its
 * sticker (the acorn when the day was not one it was planned for) and a press sticks it or takes it off, asking
 * nothing; the name and the `>` at the end of the row are one button that opens the routine to change. On a day that
 * has not come the circle is the dotted place and does not take a press.
 */
export function RoutineRow({
  line,
  moment,
  locked,
  onToggle,
  onOpen,
}: {
  readonly line: DayLine;
  /** 똥구리 is beside this row's acorn. */
  readonly moment: boolean;
  /** The day has not come: nothing is stuck. */
  readonly locked: boolean;
  readonly onToggle: (line: DayLine) => void;
  readonly onOpen: (line: DayLine) => void;
}) {
  const { routine, sticker } = line;
  const stuck = sticker !== undefined;
  const landed = useJustChanged(stuck) && stuck;
  const bonus = sticker?.kind === "more";
  return (
    <li className="relative border-b border-border">
      <div className="relative isolate flex min-h-row items-center">
        <Pressable
          aria-label={(bonus
            ? m.routine_row_more
            : stuck
              ? m.routine_row_done
              : m.routine_row_open)({
            name: routine.name,
          })}
          disabled={locked}
          onClick={() => onToggle(line)}
          className="group flex size-target shrink-0 items-center justify-center rounded-full"
        >
          <span className="grid size-mark place-items-center transition-transform duration-75 ease-out group-active:scale-92 motion-reduce:transition-none *:col-start-1 *:row-start-1">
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
          </span>
        </Pressable>
        {/* the name, its tag and the way on are one button: a tap, a keyboard and a reader all open the routine */}
        <ListRow
          {...openerProps(routine.id)}
          aria-label={m.routine_open_routine({ name: routine.name })}
          onClick={() => onOpen(line)}
          spread
          className="min-w-0 flex-1 px-1"
          title={
            <span title={routine.name} className="min-w-0 truncate text-body">
              {routine.name}
            </span>
          }
          trailing={
            bonus ? (
              <span className="hand shrink-0 text-body text-pen">{m.routine_more_title()}</span>
            ) : undefined
          }
        />
      </div>
      <BonusMoment show={moment} />
    </li>
  );
}
