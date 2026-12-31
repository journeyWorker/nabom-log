import type { RoutineColor } from "@nabom/domain";
import { Duration } from "effect";
import { useEffect, useLayoutEffect, useRef, useState, type ReactElement } from "react";
import { m } from "~/shared/i18n/index.ts";
import { cx } from "~/shared/lib/classes/index.ts";
import { afterDelay } from "~/shared/runtime/index.ts";
import { KIND_CHIP, KindCircle } from "~/entities/plan-item/index.ts";
import { AcornSticker } from "~/shared/ui/art/index.ts";
import { StickerStick, tiltOf } from "~/shared/ui/motion/index.ts";
import type { Dot, Slot, TitleLine } from "../model/slots.ts";

/** Same as `size-sticker-cell`: the art takes pixels, the box takes the token. */
const CELL = 20;
const PLACE = "flex size-sticker-cell items-center justify-center";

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
    if (delay === undefined) return undefined;
    return afterDelay(Duration.millis(delay), () => setWaiting(false));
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

/** What stands in one place of a cell. */
const placeOf = (slot: Slot, delays: ReadonlyMap<string, number>): ReactElement => {
  switch (slot.kind) {
    case "open":
      return <KindCircle category={slot.category} size={CELL} />;
    case "done":
      return <LandingSticker slot={slot} delay={delays.get(slot.key)} />;
    case "acorn":
      return (
        <StickerStick tilt={tiltOf(slot.key)} play={false}>
          <AcornSticker size={CELL} />
        </StickerStick>
      );
  }
};

/** A routine's color is one of the five of the category stickers (docs/design/system/tokens.md), as a dot's own token. */
const DOT: Readonly<Record<RoutineColor, string>> = {
  green: "bg-routine-dot-green",
  coral: "bg-routine-dot-coral",
  yellow: "bg-routine-dot-yellow",
  blue: "bg-routine-dot-blue",
  purple: "bg-routine-dot-purple",
};

/** A dot is 12px and the next stands 1px from it; `+N개` is as wide as two figures and `개` of the caption size. */
const DOT_PX = 12;
const DOT_GAP = 1;
const MORE_PX = 30;

/** How many of `total` dots a line `width` px wide draws: all that fit, and when not all fit, the room of `+N` is kept. */
export const dotsThatFit = (total: number, width: number): number => {
  if (width <= 0) return total;
  const all = Math.floor((width + DOT_GAP) / (DOT_PX + DOT_GAP));
  if (total <= all) return total;
  return Math.max(0, Math.floor((width - MORE_PX + DOT_GAP) / (DOT_PX + DOT_GAP)));
};

/**
 * The routines stuck on a day, one flat dot each on one line that takes no place. A dot is drawn only if it fits the
 * tile's width; the ones that do not are `+N개` (the same rule as the places above, C-625), so none is cut at the tile's edge.
 * Each dot is its routine's colour (D68) in the routine dot's own token: deeper than the kind's `mark` in the light, so a
 * solid 12px dot is not read as the pale 20px circle of a plan of the same kind, and dimmer than it in the dark, so a
 * routine never stands out over the plans of its day (C-4 of the design review of 2026.12.02-7). No white edge.
 */
function DotLine({ dots }: { readonly dots: ReadonlyArray<Dot> }) {
  /* the line is its own component, there while a day has dots: a tile is drawn first with its number alone and its dots arrive with the reads, and a width is read when the line is, not when the tile was */
  return dots.length === 0 ? null : <MeasuredDots dots={dots} />;
}

function MeasuredDots({ dots }: { readonly dots: ReadonlyArray<Dot> }) {
  const line = useRef<HTMLSpanElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const element = line.current;
    if (element === null || typeof ResizeObserver === "undefined") return undefined;
    const read = (): void => setWidth(element.clientWidth);
    read();
    const watch = new ResizeObserver(read);
    watch.observe(element);
    return () => watch.disconnect();
  }, []);
  const fit = dotsThatFit(dots.length, width);
  return (
    <span ref={line} aria-hidden className="flex w-full min-w-0 items-center gap-px pl-0.5">
      {dots.slice(0, fit).map((dot) => (
        <span key={dot.key} className={cx("size-3 shrink-0 rounded-full", DOT[dot.color])} />
      ))}
      {fit < dots.length && (
        <span className="tabular pl-0.5 text-caption font-bold whitespace-nowrap text-muted-foreground">
          {m.calendar_more_places({ count: dots.length - fit })}
        </span>
      )}
    </span>
  );
}

/**
 * The places of one day, two by three from the top left, and `+N개` in the last when there are more: each is the kind's
 * circle at 20px, only its face and ring (D71), with the green sticker over it once done; under them, on
 * one line that takes no place, a 12px dot for each routine stuck that day. Dots that do not fit the width are `+N`.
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
        /* 2px in from both sides of the cell's inside (`mx-0.5`, not a full width pushed 2px right): a chip ends 4px in
           from the cell's edge, clear of the 2px ink line of a chosen cell (`selected-mark`) */
        <span
          aria-hidden
          className="mx-0.5 hidden min-w-0 flex-col gap-0.5 self-stretch @[96px]/cell:flex"
        >
          {titles.map((line) => (
            <span
              key={line.key}
              className={cx(
                "flex h-5 min-w-0 items-center gap-1 rounded-chip px-1.5 text-caption",
                KIND_CHIP[line.category],
              )}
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
            {placeOf(slot, delays)}
          </span>
        ))}
        {more > 0 && (
          <span className="tabular flex h-sticker-cell items-center justify-start text-caption font-bold whitespace-nowrap text-muted-foreground">
            {m.calendar_more_places({ count: more })}
          </span>
        )}
      </span>
      <DotLine dots={dots} />
    </>
  );
}
