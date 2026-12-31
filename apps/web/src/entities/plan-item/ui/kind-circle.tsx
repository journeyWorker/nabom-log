import type { ReactNode } from "react";
import type { Category } from "~/shared/api/index.ts";
import { cx } from "~/shared/lib/classes/index.ts";
import {
  IconKindAnniversary,
  IconKindAppointment,
  IconKindFixed,
  IconKindImportant,
  IconKindTodo,
  StickerDisc,
  type ArtProps,
} from "~/shared/ui/art/index.ts";
import { StickerPresence, StickerStick } from "~/shared/ui/motion/index.ts";
import { DONE_STICKER } from "./done-sticker.tsx";

const ICON: Record<Category, (props: ArtProps) => ReactNode> = {
  todo: IconKindTodo,
  appointment: IconKindAppointment,
  anniversary: IconKindAnniversary,
  important: IconKindImportant,
  fixed: IconKindFixed,
};

/** The pale face of the kind, its ring, and the ink its drawing is in (D71): written whole so the classes are found. */
const LOOK: Record<Category, string> = {
  todo: "bg-kind-todo-soft text-kind-todo-ink ring-kind-todo-mark",
  appointment: "bg-kind-appointment-soft text-kind-appointment-ink ring-kind-appointment-mark",
  anniversary: "bg-kind-anniversary-soft text-kind-anniversary-ink ring-kind-anniversary-mark",
  important: "bg-kind-important-soft text-kind-important-ink ring-kind-important-mark",
  fixed: "bg-kind-fixed-soft text-kind-fixed-ink ring-kind-fixed-mark",
};

/** Up to this diameter (px) the circle has no drawing, only the face and the ring: the mark of a calendar's cell (20px). */
const FLAT_UP_TO = 20;
/** What the green sticker of a done plan is, of the circle: it is stuck on the circle's lower right and the kind still reads. */
const STICKER_SHARE = 0.72;

/**
 * The circle of a plan, a to-do or an event (D71): it is filled from the first, with the pale face of its kind and the
 * kind's drawing, so a line tells what it is before it is done. Done, the green sticker (`DONE_STICKER`) is stuck over its
 * lower right, and the kind is read from what shows beside it. The press area around it (44px) is the caller's: this is
 * the drawing, `size` px across. `landing` is the sticker's tilt, and whether it drops now (the press that made it done).
 */
export function KindCircle({
  category,
  size = 28,
  done = false,
  landing,
  className,
}: {
  readonly category: Category;
  readonly size?: number;
  readonly done?: boolean;
  readonly landing?: {
    readonly tilt: number;
    readonly play: boolean;
    readonly onDrawn?: (() => void) | undefined;
  };
  readonly className?: string;
}) {
  const Drawing = ICON[category];
  const sticker = Math.round(size * STICKER_SHARE);
  return (
    <span
      data-slot="kind-circle"
      data-kind={category}
      data-done={done ? "" : undefined}
      style={{ width: size, height: size }}
      className={cx(
        "relative inline-flex shrink-0 items-center justify-center rounded-full ring-inset",
        size <= FLAT_UP_TO ? "ring-1" : "ring-2",
        LOOK[category],
        className,
      )}
    >
      {size > FLAT_UP_TO && <Drawing size={Math.round(size * 0.58)} />}
      <span className="absolute right-0 bottom-0 inline-flex">
        {landing === undefined ? (
          done && (
            <StickerDisc
              category={DONE_STICKER}
              size={sticker}
              className="rounded-full shadow-raised"
            />
          )
        ) : (
          <StickerPresence show={done}>
            <StickerStick tilt={landing.tilt} play={landing.play} onDrawn={landing.onDrawn}>
              <StickerDisc
                category={DONE_STICKER}
                size={sticker}
                className="rounded-full shadow-raised"
              />
            </StickerStick>
          </StickerPresence>
        )}
      </span>
    </span>
  );
}
