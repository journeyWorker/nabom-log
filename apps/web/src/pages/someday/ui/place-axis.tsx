import { useEffect, useMemo, useRef, type MouseEvent } from "react";
import {
  blockBox,
  blockOf,
  axisStart,
  firstSight,
  HourAxis,
  KIND_CHIP,
  lastEndFor,
  layoutDay,
  minuteOfPress,
  NEW_MINUTES,
  SNAP_MINUTES,
  toPx,
  toTime,
  useBlockGesture,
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

/** Where a press at the half hour of `hour` puts a plan: an hour long, or what is left of the day (a plan does not pass midnight). */
const slotOf = (hour: number, minute: number): Span => {
  const last = lastEndFor(hour * 60 + minute);
  const start = Math.min(hour * 60 + minute, last - SNAP_MINUTES);
  return { start, end: Math.min(start + NEW_MINUTES, lastEndFor(start)) };
};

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
 * with the line of now on today): the plans that are there stand in their kinds' faces as on the day tab, a press on a
 * free place of the hours puts what is held there (30 minutes down from the press, an hour long; where a plan is too:
 * they share the width), and the plan that was put stands out with its handles. While a row is carried over it the hour
 * it would stand in is outlined. `holding` is false when nothing is held: the places are there and are not pressed.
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
  /* the place a carried row would stand in has a plan over it already */
  const busy = useMemo(() => ghost !== undefined && overlapsBlock(blocks, ghost), [blocks, ghost]);

  /* the day opens as the day tab opens (`firstSight`): on the line of the hour an hour before the plan that was put, else
     an hour before now (today), before the first plan, or at 8, so that hour's name is whole at the top */
  useEffect(() => {
    const element = scroller.current;
    if (element === null) return;
    const sight =
      first === undefined ? firstSight(today, now, blocks) : Math.max(axisStart(), first - 60);
    element.scrollTop = toPx(Math.floor(sight / 60) * 60);
    // the scroll is set when the day is chosen, not as the plan or the clock moves
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [day]);

  const press = (hour: number, event: MouseEvent<HTMLElement>): void =>
    onPress(slotOf(hour, minuteOfPress(event)));

  return (
    <div
      ref={scroller}
      data-slot="day-scroll"
      className="relative h-96 min-h-0 overflow-y-auto overscroll-contain rounded-surface"
    >
      <HourAxis
        date={day}
        label={m.plan_place_axis()}
        slotLabel={(hour) => m.plan_place_slot({ hour })}
        now={today ? now : undefined}
        outline={ghost}
        disabled={!holding}
        rain={<RainBands date={day} />}
        onPress={press}
      >
        <ul className="absolute inset-y-0 right-page left-14">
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
        {ghost !== undefined && (
          <div className="absolute inset-y-0 right-page left-14">
            <DropGhost start={ghost.start} end={ghost.end} busy={busy} z="z-30" />
          </div>
        )}
      </HourAxis>
    </div>
  );
}
