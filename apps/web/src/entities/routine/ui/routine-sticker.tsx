import type { RoutineColor } from "@nabom/domain";
import { StickerDisc, type StickerCategory } from "~/shared/ui/art/index.ts";

/** The five colors of a routine are the five of the category stickers (docs/design/system/tokens.md). */
const CATEGORY: Readonly<Record<RoutineColor, StickerCategory>> = {
  green: "todo",
  coral: "appointment",
  yellow: "anniversary",
  blue: "important",
  purple: "fixed",
};

/** A routine's round sticker in its color: the die-cut disc of the calendar, at any size. */
export function RoutineDot({
  color,
  size = 20,
  className,
}: {
  readonly color: RoutineColor;
  readonly size?: number;
  readonly className?: string;
}) {
  return <StickerDisc category={CATEGORY[color]} size={size} className={className} />;
}
