import { Pressable } from "~/shared/ui/index.ts";
import { KindCircle, type Entry } from "~/entities/plan-item/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { formatShort } from "~/shared/lib/dates.ts";
import { euro } from "~/shared/lib/josa.ts";
import { AcornSticker, PenArrow } from "~/shared/ui/art/index.ts";
import { PenArrowDraw } from "~/shared/ui/motion/index.ts";

/** The one diameter of a row's mark; the press area around it is the 44px `size-target`. */
const MARK = 28;
/** The arrow stays inside the mark's 28px column. */
const ARROW_WIDTH = MARK;

const AREA = "flex size-target shrink-0 items-center justify-center";

/** Where a postponed plan went, for a screen reader. */
export const destinationOf = (entry: Entry): string =>
  entry.movedTo?.kind === "date" ? formatShort(entry.movedTo.on) : m.common_someday();

/** The kind's circle is there from the first and 함 sticks the green sticker on it; one tap changes between them and nothing asks first. */
export function ToggleMark({
  entry,
  tilt,
  stick,
  onDrawn,
  onToggle,
}: {
  readonly entry: Entry;
  readonly tilt: number;
  /** The row has just become 함: the sticker lands as it is first drawn. */
  readonly stick: boolean;
  /** The sticker is on the page. */
  readonly onDrawn?: (() => void) | undefined;
  readonly onToggle: () => void;
}) {
  const done = entry.state === "done";
  return (
    <Pressable
      aria-label={(done ? m.day_row_done : m.day_row_open)({ title: entry.title })}
      onClick={onToggle}
      className="group flex size-target shrink-0 items-center justify-center rounded-full"
    >
      <span className="grid size-mark place-items-center transition-transform duration-75 ease-out group-active:scale-92 motion-reduce:transition-none">
        <KindCircle
          category={entry.category}
          size={MARK}
          done={done}
          landing={{ tilt, play: stick, onDrawn }}
        />
      </span>
    </Pressable>
  );
}

/**
 * 미룸: the pen arrow, never pressed. A row that was already postponed when the page opened shows it drawn; the row
 * that became postponed just now draws it (shaft, then the two strokes of the head), and erases it when the
 * postponement is cancelled.
 */
export function PostponedMark({
  entry,
  variant,
  animated,
  erasing,
}: {
  readonly entry: Entry;
  readonly variant: 0 | 1 | 2;
  readonly animated: boolean;
  readonly erasing: boolean;
}) {
  const destination = destinationOf(entry);
  return (
    <span
      role="img"
      aria-label={m.day_row_postponed({
        title: entry.title,
        to: destination,
        ro: euro(destination),
      })}
      className={AREA}
    >
      {animated ? (
        <PenArrowDraw variant={variant} draw={!erasing} width={ARROW_WIDTH} />
      ) : (
        <PenArrow variant={variant} size={ARROW_WIDTH} />
      )}
    </span>
  );
}

/** A plan done before its day: the acorn, and the row opens its detail. */
export function BonusMark({
  entry,
  onDrawn,
}: {
  readonly entry: Entry;
  /** The acorn is on the page: a row that became 함 as it became this is drawn, and no sticker drops for it later. */
  readonly onDrawn: () => void;
}) {
  return (
    <span ref={onDrawn} role="img" aria-label={`${entry.title}, ${m.day_early()}`} className={AREA}>
      <AcornSticker size={MARK} />
    </span>
  );
}
