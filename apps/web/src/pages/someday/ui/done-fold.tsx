import { m } from "~/shared/i18n/index.ts";
import { cx } from "~/shared/lib/classes/index.ts";
import { IconChevronRight } from "~/shared/ui/art/index.ts";
import { Pressable } from "~/shared/ui/index.ts";
import { MotionRow } from "~/shared/ui/motion/index.ts";
import { TILE } from "./tile-group.tsx";

/**
 * `해낸 것 N개` at the end of 언젠가's lines, shut: the to-dos done on earlier visits stay out of the way of the ones still
 * waiting, and a press opens them in 200ms under it (a circle there takes one back). The to-dos done in this visit are not
 * here: they stay in their own places, where the circle was pressed.
 */
export function DoneFold({
  count,
  open,
  onToggle,
}: {
  readonly count: number;
  readonly open: boolean;
  readonly onToggle: () => void;
}) {
  return (
    <MotionRow className={`${TILE} bg-tile`}>
      <Pressable
        aria-expanded={open}
        onClick={onToggle}
        className="flex min-h-row w-full items-center gap-2 rounded-none px-4 text-left text-label text-muted-foreground transition-colors duration-instant ease-out hover:bg-card/50 focus-visible:ring-inset motion-reduce:transition-none"
      >
        <IconChevronRight
          size={20}
          className={cx(
            "transition-transform duration-base ease-out motion-reduce:transition-none",
            open && "rotate-90",
          )}
        />
        {m.someday_done_fold({ count })}
      </Pressable>
    </MotionRow>
  );
}
