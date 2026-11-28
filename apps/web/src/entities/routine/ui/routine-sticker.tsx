import type { RoutineColor, StickerKind } from "@nabom/domain";
import { AcornSticker, StickerDisc, type StickerCategory } from "~/shared/ui/art/index.ts";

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

/**
 * A routine's sticker as it is stuck: the disc in the routine's color on a day it was planned, the acorn on a day it
 * was not (a bonus, D9 and D13).
 */
export function RoutineSticker({
  color,
  kind,
  size = 28,
  className,
}: {
  readonly color: RoutineColor;
  readonly kind: StickerKind;
  readonly size?: number;
  readonly className?: string;
}) {
  return kind === "more" ? (
    <AcornSticker size={size} className={className} />
  ) : (
    <RoutineDot color={color} size={size} className={className} />
  );
}
