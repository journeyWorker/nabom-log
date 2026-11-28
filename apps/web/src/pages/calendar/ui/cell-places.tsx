import { useEffect, useState } from "react";
import type { RoutineColor } from "@nabom/domain";
import { m } from "~/shared/i18n/index.ts";
import { cx } from "~/shared/lib/cx.ts";
import { AcornSticker, StickerDisc, StickerSlot } from "~/shared/ui/art/index.ts";
import { StickerStick, tiltOf } from "~/shared/ui/motion/index.ts";
import type { Dot, Slot } from "../model/slots.ts";

/** Same as `size-sticker-cell`: the art takes pixels, the box takes the token. */
const CELL = 20;
const PLACE = "flex size-sticker-cell items-center justify-center";

/** A routine's color is one of the five of the category stickers (docs/design/system/tokens.md); a dot is flat, with no white edge. */
const DOT: Readonly<Record<RoutineColor, string>> = {
  green: "bg-kind-todo-mark",
  coral: "bg-kind-appointment-mark",
  yellow: "bg-kind-anniversary-mark",
  blue: "bg-kind-important-mark",
  purple: "bg-kind-fixed-mark",
};

/** A sticker that lands once after `delay` ms (the place waits empty until then); with no delay it is simply there. */
function LandingSticker({
  slot,
  delay,
}: {
  readonly slot: Extract<Slot, { kind: "done" }>;
  readonly delay: number | undefined;
}) {
  const [waiting, setWaiting] = useState(delay !== undefined);
  useEffect(() => {
    if (delay === undefined) return;
    const timer = setTimeout(() => setWaiting(false), delay);
    return () => clearTimeout(timer);
  }, [delay]);
  if (waiting) return <StickerSlot size={CELL} />;
  return (
    <StickerStick tilt={tiltOf(slot.key)} play={delay !== undefined} burst={false}>
      <StickerDisc category={slot.category} size={CELL} />
    </StickerStick>
  );
}

/**
 * The places of one day, two by three from the top left, and `+N개` in the last when there are more; under them, on
 * one line that takes no place, a 12px dot for each routine stuck that day. Five dots overlap a little to stay on it.
 */
export function CellPlaces({
  shown,
  more,
  dots,
  delays,
}: {
  readonly shown: ReadonlyArray<Slot>;
  readonly more: number;
  readonly dots: ReadonlyArray<Dot>;
  readonly delays: ReadonlyMap<string, number>;
}) {
  return (
    <>
      <span aria-hidden className="ml-0.5 grid w-fit grid-cols-2 gap-0.5 empty:hidden">
        {shown.map((slot) => (
          <span key={slot.key} className={PLACE}>
            {slot.kind === "open" && <StickerSlot size={CELL} />}
            {slot.kind === "done" && <LandingSticker slot={slot} delay={delays.get(slot.key)} />}
            {slot.kind === "acorn" && (
              <StickerStick tilt={tiltOf(slot.key)} play={false}>
                <AcornSticker size={CELL} />
              </StickerStick>
            )}
          </span>
        ))}
        {more > 0 && (
          <span className="tabular flex h-sticker-cell items-center justify-start text-caption font-bold whitespace-nowrap text-muted-foreground">
            {m.calendar_more({ count: more })}
          </span>
        )}
      </span>
      {dots.length > 0 && (
        <span aria-hidden className={cx("ml-0.5 flex", dots.length > 4 ? "-space-x-1" : "gap-px")}>
          {dots.map((dot) => (
            <span key={dot.key} className={cx("size-3 rounded-full", DOT[dot.color])} />
          ))}
        </span>
      )}
    </>
  );
}
