import { Pressable } from "~/shared/ui/index.ts";
import type { Category } from "~/shared/api/index.ts";
import type { Entry } from "~/entities/plan-item/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { formatShort } from "~/shared/lib/dates.ts";
import { euro } from "~/shared/lib/josa.ts";
import { AcornSticker, PenArrow, StickerDisc, StickerSlot } from "~/shared/ui/art/index.ts";
import { PenArrowDraw, StickerPresence, StickerStick } from "~/shared/ui/motion/index.ts";

/** The one diameter of a row's mark; the press area around it is the 44px `size-target`. */
const MARK = 28;
/** The arrow stays inside the mark's 28px column. */
const ARROW_WIDTH = MARK;

const AREA = "flex size-target shrink-0 items-center justify-center";

/** Where a postponed plan went, for a screen reader. */
export const destinationOf = (entry: Entry): string =>
  entry.movedTo?.kind === "date" ? formatShort(entry.movedTo.on) : m.common_someday();

/** 안함 is a dotted place, 함 is the category's sticker; one tap changes between them and nothing asks first. */
export function ToggleMark({
  entry,
  tilt,
  stick,
  onToggle,
  mark,
}: {
  readonly entry: Entry;
  readonly tilt: number;
  /** This render is the one where the row became 함: the sticker lands. */
  readonly stick: boolean;
  readonly onToggle: () => void;
  /** The sticker's colour when it is not the plan's category (a block that is done is the green of 함). */
  readonly mark?: Category;
}) {
  const done = entry.state === "done";
  return (
    <Pressable
      aria-label={(done ? m.day_row_done : m.day_row_open)({ title: entry.title })}
      onClick={onToggle}
      className="group flex size-target shrink-0 items-center justify-center rounded-full"
    >
      <span className="grid size-mark place-items-center transition-transform duration-75 ease-out group-active:scale-92 motion-reduce:transition-none *:col-start-1 *:row-start-1">
        {!done && <StickerSlot size={MARK} />}
        <StickerPresence show={done}>
          <StickerStick tilt={tilt} play={stick}>
            <StickerDisc
              category={mark ?? entry.category}
              size={MARK}
              className="rounded-full shadow-raised"
            />
          </StickerStick>
        </StickerPresence>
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
export function BonusMark({ entry }: { readonly entry: Entry }) {
  return (
    <span role="img" aria-label={`${entry.title}, ${m.day_early()}`} className={AREA}>
      <AcornSticker size={MARK} />
    </span>
  );
}
