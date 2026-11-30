import { useMemo, useState, type MouseEvent, type ReactNode } from "react";
import {
  AXIS_TOP_ROOM,
  axisEnd,
  axisHours,
  hourName,
  layoutDay,
  minuteOfPress,
  overlapsBlock,
  DropGhost,
  newSlot,
  toPx,
  toTime,
  type Entry,
  type Span,
  type TimeBlock as Block,
} from "~/entities/plan-item/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { cx } from "~/shared/lib/classes/index.ts";
import { IconPlus } from "~/shared/ui/art/index.ts";
import { Pressable } from "~/shared/ui/index.ts";
import { addDays, formatShortWeekday, type LocalDate } from "~/shared/lib/dates.ts";
import { useAxisDraft } from "../../model/use-axis-draft.ts";
import { NewBlock, TimeBlock } from "./time-block.tsx";

/**
 * The line of now across today's axis, behind the blocks, from the hours' column on: the names of the hours are never
 * under it. Its label, `지금`, is at the right end of the line and over the blocks, so it is seen when a plan is going on;
 * it takes no press. Both stand on the same centre: the minute of now.
 */
function NowLine({ at }: { readonly at: number }) {
  return (
    <>
      <div
        aria-hidden
        data-slot="now-line"
        style={{ top: toPx(at) }}
        className="pointer-events-none absolute inset-x-0 z-0 flex h-0 items-center pl-12"
      >
        <span className="h-0.5 flex-1 bg-primary" />
      </div>
      <div
        aria-hidden
        data-slot="now-pill"
        style={{ top: toPx(at) }}
        className="pointer-events-none absolute inset-x-0 z-20 flex h-0 items-center justify-end pr-1"
      >
        <span className="tabular flex h-5 shrink-0 items-center justify-center rounded-full bg-primary px-2 text-caption font-bold text-primary-foreground">
          {m.day_now()}
        </span>
      </div>
    </>
  );
}

/**
 * The hours of the day, 0 to 24, with a dotted line at each, a place to press in each (`오후 2시, 비어 있음, 일정 넣기`), the
 * plans as blocks from their start to their end, the line of now on today, and, where a press was, the block of a new plan
 * that is the field its title is written in (D48: nothing floats in the middle of the screen). A press on a free place
 * begins the block at the half hour before it; a title and Enter keep it there.
 */
export function TimeAxis({
  date,
  blocks,
  now,
  empty,
  held,
  ghost,
  rain,
  onToggle,
  onOpen,
  onCommit,
  onPlace,
  onCreate,
}: {
  /** The day the axis is of: its new block is kept for it. */
  readonly date: LocalDate;
  readonly blocks: ReadonlyArray<Block>;
  /** Minutes since midnight when the day is today: the line of now is drawn; `undefined` for any other day. */
  readonly now: number | undefined;
  /** The day has no plan: the free place of the next hour says `일정 넣기`, once. */
  readonly empty: boolean;
  /** A to-do is in hand: a press on a free place puts it there. */
  readonly held: boolean;
  /** Where a row that is dragged over the axis would land: its outline. */
  readonly ghost: Span | undefined;
  /** The strip of the hours with rain or snow, laid in the axis's box (it is the weather's, not the axis's). */
  readonly rain?: ReactNode;
  readonly onToggle: (entry: Entry) => void;
  readonly onOpen: (entry: Entry) => void;
  /** A block was dragged: the new time (a plan that is done changes its real time). */
  readonly onCommit: (entry: Entry, span: Span) => Promise<unknown>;
  readonly onPlace: (slot: Span) => void;
  /** Keeps a new plan at a time: resolves whether the device kept it. */
  readonly onCreate: (input: {
    readonly title: string;
    readonly start: string;
    readonly end: string;
  }) => Promise<boolean>;
}) {
  const [draft, setDraft] = useAxisDraft(date);
  const [selected, setSelected] = useState<string | undefined>(undefined);
  const [dragging, setDragging] = useState<{ key: string; span: Span } | undefined>(undefined);
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const clusters = useMemo(() => layoutDay(blocks, opened), [blocks, opened]);

  const press = (hour: number, event: MouseEvent<HTMLElement>): void => {
    const slot = newSlot(hour * 60 + minuteOfPress(event), blocks);
    /* a to-do in hand is put on the free place that is pressed; a block that was chosen is let go by a press elsewhere */
    if (held) onPlace(slot);
    else if (selected !== undefined) setSelected(undefined);
    else setDraft({ ...slot, title: "" });
  };
  const toggleOpened = (key: string): void =>
    setOpened((now) => {
      const next = new Set(now);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  const hours = axisHours();
  /* the one faint place that says what a press does: at the next hour of today, at 9 otherwise, and on the axis whatever the hour the day begins at */
  const [firstHour = 0] = hours;
  const lastHour = firstHour + 23;
  const hintHour =
    empty && draft === undefined
      ? now === undefined
        ? Math.max(firstHour, 9)
        : Math.min(lastHour, Math.max(firstHour, Math.floor(now / 60) + 1))
      : undefined;

  return (
    <div
      role="group"
      data-slot="time-axis"
      aria-label={m.day_axis()}
      className="relative"
      style={{ paddingTop: AXIS_TOP_ROOM }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && selected !== undefined) setSelected(undefined);
      }}
    >
      {/* the day has nothing on it: one faint place says what a press here does, at the next hour (the first of a morning when the day is not today) */}
      {hours.map((hour) => (
        <Pressable
          key={hour}
          aria-label={m.day_slot({ hour: hourName(hour) })}
          onClick={(event) => press(hour, event)}
          className="group relative flex h-hour w-full items-start rounded-none text-left"
        >
          {/* the hour's soft band, drawn inside the hour (2px off its top and bottom): the hour keeps its 56px, so no place and no px of the axis moves */}
          <span
            aria-hidden
            className="pointer-events-none absolute inset-y-0.5 right-page left-14 rounded-control bg-tile transition-colors duration-instant group-active:bg-tile-pressed motion-reduce:transition-none"
          />
          <span
            aria-hidden
            className="tabular mt-1 w-12 shrink-0 pl-1 text-caption font-medium whitespace-nowrap text-muted-foreground"
          >
            {hourName(hour)}
          </span>
          <span
            aria-hidden
            className={cx(
              "pointer-events-none absolute inset-y-0.5 right-page left-14 flex items-center justify-center gap-1 rounded-control text-label text-muted-foreground transition-opacity duration-75 motion-reduce:transition-none",
              hour === hintHour ? "opacity-100" : "opacity-0",
            )}
          >
            <IconPlus size={20} />
            {hour === hintHour && m.day_slot_hint()}
          </span>
          {/* the name of the next day stands at the left, on the midnight line, over the line of now (`z-10`) and never under the pill of now, which is at the right end */}
          {hour >= 24 && hour % 24 === 0 && (
            <span
              aria-hidden
              data-slot="day-turn"
              className="pointer-events-none absolute top-0 left-14 z-10 tabular-nums -translate-y-1/2 rounded-chip bg-background px-2 text-caption font-medium text-muted-foreground"
            >
              {formatShortWeekday(addDays(date, 1))}
            </span>
          )}
        </Pressable>
      ))}
      <div
        className="pointer-events-none absolute right-0 bottom-0 left-0"
        style={{ top: AXIS_TOP_ROOM }}
      >
        {rain}
        {now !== undefined && <NowLine at={now} />}
        <ul className="absolute inset-y-0 right-page left-14">
          {clusters.flatMap((cluster) =>
            cluster.placed.map((placed) => {
              const { key } = placed.block.entry;
              return (
                <TimeBlock
                  key={key}
                  placed={placed}
                  selected={selected === key}
                  preview={dragging?.key === key ? dragging.span : undefined}
                  onToggle={onToggle}
                  onOpen={onOpen}
                  onSelect={(entry) => setSelected(entry.key)}
                  onPreview={(at, span) =>
                    setDragging(span === undefined ? undefined : { key: at, span })
                  }
                  onCommit={onCommit}
                />
              );
            }),
          )}
        </ul>
        {clusters
          .filter((cluster) => cluster.hidden.length > 0 || opened.has(cluster.key))
          .map((cluster) => (
            <Pressable
              key={`more:${cluster.key}`}
              aria-label={
                opened.has(cluster.key)
                  ? m.common_fold()
                  : m.day_more_overlap({ count: cluster.hidden.length })
              }
              aria-expanded={opened.has(cluster.key)}
              onClick={() => toggleOpened(cluster.key)}
              style={{ top: toPx(cluster.top) - 4 }}
              className="pointer-events-auto absolute right-1 z-20 flex h-7 min-w-7 items-center justify-center rounded-full bg-foreground px-2 text-caption font-bold text-background"
            >
              {opened.has(cluster.key) ? m.common_fold() : `+${cluster.hidden.length}`}
            </Pressable>
          ))}
        {ghost !== undefined && (
          <div className="absolute inset-y-0 right-page left-14">
            <DropGhost
              start={ghost.start}
              end={ghost.end}
              busy={overlapsBlock(blocks, ghost)}
              z="z-20"
            />
          </div>
        )}
        {/* the end of the day: the name of midnight at the foot of the last band, where the next day begins */}
        <div aria-hidden data-slot="axis-end" className="absolute inset-x-0 top-full">
          <span className="tabular -mt-5 block w-12 pl-1 text-caption font-medium whitespace-nowrap text-muted-foreground">
            {hourName(axisEnd() / 60)}
          </span>
        </div>
        {draft !== undefined && (
          <div className="absolute inset-y-0 right-page left-14">
            <NewBlock
              start={draft.start}
              end={draft.end}
              title={draft.title}
              onTitle={(title) => setDraft({ ...draft, title })}
              onCancel={() => setDraft(undefined)}
              onKeep={async (title) => {
                const kept = await onCreate({
                  title,
                  start: toTime(draft.start),
                  end: toTime(draft.end),
                });
                if (kept) setDraft(undefined);
                return kept;
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
