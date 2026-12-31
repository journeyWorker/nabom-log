import { useEffect, useEffectEvent, useMemo, useRef } from "react";
import {
  blockBox,
  blockOf,
  axisStart,
  firstSight,
  HourAxis,
  KIND_CHIP,
  layoutDay,
  toPx,
  toTime,
  useBlockGesture,
  useHeldPlace,
  type Entry,
  type Span,
  type TimeBlock,
  DropGhost,
  overlapsBlock,
} from "~/entities/plan-item/index.ts";
import { RainBands } from "~/features/weather/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { formatClockRange } from "~/shared/lib/clock.ts";
import { cx } from "~/shared/lib/classes/index.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";

/** The block of the plan that was put: its title, its time and the handles at its ends, which are dragged to a quarter of an hour. */
function PlacedBlock({
  block,
  col,
  cols,
  preview,
  onPreview,
  onCommit,
}: {
  readonly block: TimeBlock;
  readonly col: number;
  readonly cols: number;
  readonly preview: Span | undefined;
  readonly onPreview: (span: Span | undefined) => void;
  readonly onCommit: (span: Span) => Promise<unknown>;
}) {
  const gesture = useBlockGesture({
    span: block,
    selected: true,
    movable: true,
    onSelect: () => undefined,
    onPreview,
    onCommit,
  });
  const span = preview ?? block;
  return (
    <li
      data-slot="placed-block"
      style={blockBox(span.start, span.end, col, cols)}
      {...gesture.body}
      className="pointer-events-auto absolute z-20 flex touch-none flex-col justify-center rounded-surface bg-kind-todo-soft px-3 ring-2 ring-selected-outline"
    >
      <span className="line-clamp-2 text-body font-bold">{block.entry.title}</span>
      <span className="tabular text-caption text-muted-foreground">
        {formatClockRange(toTime(span.start), toTime(span.end))}
      </span>
      {(["start", "end"] as const).map((edge) => (
        <span
          key={edge}
          role="button"
          tabIndex={-1}
          aria-label={(edge === "start" ? m.plan_handle_start : m.plan_handle_end)({
            title: block.entry.title,
          })}
          {...gesture.handle(edge)}
          className={cx(
            "absolute inset-x-0 z-30 flex h-6 touch-none cursor-ns-resize items-center justify-center",
            edge === "start" ? "-top-3" : "-bottom-3",
          )}
        >
          <span aria-hidden className="h-1.5 w-10 rounded-full bg-foreground" />
        </span>
      ))}
    </li>
  );
}

/**
 * The hours of the chosen day for putting a to-do, on the day's own axis (`HourAxis`: from the hour the day begins at,
 * with the line of now on today): the plans that are there stand in their kinds' faces as on the day tab, and what is held
 * is put as the day tab puts a to-do in hand (`useHeldPlace`): the hour pointed at or focused is outlined, and a press
 * puts it at that hour (after the plan that is there), and the plan that was put stands out with its handles. While a row
 * is carried over it the hour it would stand in is outlined. `holding` is false when nothing is held: the places are there
 * and are not pressed.
 */
export function PlaceAxis({
  day,
  entries,
  placed,
  preview,
  ghost,
  holding,
  today,
  now,
  onPress,
  onPreview,
  onCommit,
}: {
  readonly day: LocalDate;
  /** The plans on the day. */
  readonly entries: ReadonlyArray<Entry>;
  /** The key of the plan that was put on this day, when there is one: it is the block with the handles. */
  readonly placed: string | undefined;
  readonly preview: Span | undefined;
  readonly ghost: Span | undefined;
  readonly holding: boolean;
  readonly today: boolean;
  /** Minutes since midnight now. */
  readonly now: number;
  readonly onPress: (slot: Span) => void;
  readonly onPreview: (span: Span | undefined) => void;
  readonly onCommit: (span: Span) => Promise<unknown>;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  /* the plans of the day at a time; one that is put off has no place on the hours */
  const blocks = useMemo(
    () =>
      entries.flatMap((entry) => {
        const block = entry.state === "postponed" ? undefined : blockOf(entry);
        return block === undefined ? [] : [block];
      }),
    [entries],
  );
  const clusters = useMemo(() => {
    const shown = blocks.map((block) =>
      block.entry.key === placed && preview !== undefined ? { ...block, ...preview } : block,
    );
    /* plans that share an hour stand side by side, all of them: `+N` has no room in a place that is pressed */
    return layoutDay(shown, new Set(layoutDay(shown).map((cluster) => cluster.key)));
  }, [blocks, placed, preview]);
  const first = useMemo(
    () =>
      entries.reduce<number | undefined>((soonest, entry) => {
        const block = entry.key === placed ? blockOf(entry) : undefined;
        return block === undefined ? soonest : Math.min(soonest ?? block.start, block.start);
      }, undefined),
    [entries, placed],
  );
  /* what is held is put where the outline says, past the plans of the day: not past itself, once it is on the day */
  const others = useMemo(
    () => blocks.filter((block) => block.entry.key !== placed),
    [blocks, placed],
  );
  const place = useHeldPlace(holding, others);
  const outline = ghost ?? place.aimed;

  /* the day opens as the day tab opens (`firstSight`): on the line of the hour an hour before the plan that was put, else
     an hour before now (today), before the first plan, or at 8, so that hour's name is whole at the top */
  const openOnSight = useEffectEvent((): void => {
    const element = scroller.current;
    if (element === null) return;
    const sight =
      first === undefined ? firstSight(today, now, blocks) : Math.max(axisStart(), first - 60);
    element.scrollTop = toPx(Math.floor(sight / 60) * 60);
  });
  // the scroll is set when the day is chosen, not as the plan or the clock moves
  useEffect(() => openOnSight(), [day]);

  return (
    <div
      ref={scroller}
      data-slot="day-scroll"
      className="relative h-96 min-h-0 overflow-y-auto overscroll-contain rounded-surface"
    >
      <HourAxis
        date={day}
        label={m.plan_place_axis()}
        slotLabel={place.slotLabel}
        now={today ? now : undefined}
        outline={outline}
        disabled={!holding}
        rain={<RainBands date={day} />}
        onOver={place.onOver}
        onPress={(hour) => onPress(place.slotAt(hour))}
      >
        <ul className="absolute inset-y-0 right-margin left-14">
          {clusters.flatMap((cluster) =>
            cluster.placed.map(({ block, col, cols }) =>
              block.entry.key === placed ? (
                <PlacedBlock
                  key={block.entry.key}
                  block={block}
                  col={col}
                  cols={cols}
                  preview={preview}
                  onPreview={onPreview}
                  onCommit={onCommit}
                />
              ) : (
                /* a plan the day has: its kind's face, as on the day tab; it takes no press here */
                <li
                  key={block.entry.key}
                  data-slot="dim-block"
                  style={blockBox(block.start, block.end, col, cols)}
                  className={cx(
                    "absolute z-10 flex flex-col justify-center overflow-hidden rounded-surface px-3",
                    KIND_CHIP[block.entry.category],
                  )}
                >
                  <span className="truncate text-caption font-bold">{block.entry.title}</span>
                </li>
              ),
            ),
          )}
        </ul>
        {outline !== undefined && (
          <div className="absolute inset-y-0 right-margin left-14">
            <DropGhost
              start={outline.start}
              end={outline.end}
              busy={overlapsBlock(others, outline)}
              z="z-30"
            />
          </div>
        )}
      </HourAxis>
    </div>
  );
}
