import { useEffect, useState } from "react";
import type { RoutineColor } from "@nabom/domain";
import { m } from "~/shared/i18n/index.ts";
import { cx } from "~/shared/lib/cx.ts";
import { KindCircle } from "~/entities/plan-item/index.ts";
import { AcornSticker } from "~/shared/ui/art/index.ts";
import { StickerStick, tiltOf } from "~/shared/ui/motion/index.ts";
import type { Dot, Slot, TitleLine } from "../model/slots.ts";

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

/** The kind's circle of a done plan whose green sticker lands once after `delay` ms (until then it waits as open); with no delay it is simply done. */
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
  return (
    <KindCircle
      category={slot.category}
      size={CELL}
      done={!waiting}
      landing={{ tilt: tiltOf(slot.key), play: delay !== undefined }}
    />
  );
}

/**
 * The places of one day, two by three from the top left, and `+N개` in the last when there are more: each is the kind's
 * circle at 20px, only its face and ring (D71), with the green sticker over it once done; under them, on
 * one line that takes no place, a 12px dot for each routine stuck that day. Five dots overlap a little to stay on it.
 */
export function CellPlaces({
  shown,
  more,
  titles,
  titlesMore,
  dots,
  delays,
}: {
  /** What a wide cell (96px and over) writes instead of the places: the titles, a line each. */
  readonly titles: ReadonlyArray<TitleLine>;
  readonly titlesMore: number;
  readonly shown: ReadonlyArray<Slot>;
  readonly more: number;
  readonly dots: ReadonlyArray<Dot>;
  readonly delays: ReadonlyMap<string, number>;
}) {
  return (
    <>
      {titles.length > 0 && (
        <span
          aria-hidden
          className="ml-0.5 hidden w-full min-w-0 flex-col gap-0.5 @[96px]/cell:flex"
        >
          {titles.map((line) => (
            <span
              key={line.key}
              className="flex min-w-0 items-center gap-1 rounded-chip bg-card px-1 text-label"
            >
              <KindCircle
                category={line.category}
                size={14}
                done={line.done}
                className="shrink-0"
              />
              <span className="truncate">{line.title}</span>
            </span>
          ))}
          {titlesMore > 0 && (
            <span className="tabular text-caption font-bold whitespace-nowrap text-muted-foreground">
              {m.calendar_more_places({ count: titlesMore })}
            </span>
          )}
        </span>
      )}
      <span
        aria-hidden
        className={cx(
          "ml-0.5 grid w-fit grid-cols-2 gap-0.5 empty:hidden",
          titles.length > 0 && "@[96px]/cell:hidden",
        )}
      >
        {shown.map((slot) => (
          <span key={slot.key} className={PLACE}>
            {slot.kind === "open" && <KindCircle category={slot.category} size={CELL} />}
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
            {m.calendar_more_places({ count: more })}
          </span>
        )}
      </span>
      {dots.length > 0 && (
        <span
          aria-hidden
          className={cx(
            "ml-0.5 flex",
            dots.length > 4 ? "-space-x-1" : "gap-px",
            /* the column of 840px has cells of 44px: the dots overlap more to stay inside (C-625) */
            "@max-[44px]/cell:gap-0 @max-[44px]/cell:-space-x-2",
          )}
        >
          {dots.map((dot) => (
            <span key={dot.key} className={cx("size-3 rounded-full", DOT[dot.color])} />
          ))}
        </span>
      )}
    </>
  );
}
