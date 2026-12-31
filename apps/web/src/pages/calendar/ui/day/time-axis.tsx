import { Effect } from "effect";
import { useMemo, useState, type MouseEvent, type ReactNode } from "react";
import {
  axisHours,
  HourAxis,
  layoutDay,
  minuteOfPress,
  overlapsBlock,
  DropGhost,
  newSlot,
  toPx,
  toTime,
  useHeldPlace,
  type Entry,
  type Span,
  type TimeBlock as Block,
} from "~/entities/plan-item/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { runBrowser, tryPromise } from "~/shared/runtime/index.ts";
import { Pressable } from "~/shared/ui/index.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";
import { useAxisDraft } from "../../model/use-axis-draft.ts";
import { NewBlock, TimeBlock } from "./time-block.tsx";

/**
 * The day tab's axis (the shared `HourAxis`, from the hour the day begins at), with a place to press in each hour
 * (`오후 2시, 비어 있음, 일정 넣기`), the plans as blocks from their start to their end, the line of now on today, and,
 * where a press was, the block of a new plan that is the field its title is written in (D48: nothing floats in the
 * middle of the screen). A press on a free place begins the block at the half hour before it; a title and Enter keep it
 * there.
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
  /* with a to-do in hand: the hour the pointer or the focus is on is outlined where a press puts it (`useHeldPlace`, the
     rule of every axis that takes one), as it is where a carried row would stand */
  const place = useHeldPlace(held, blocks);
  const outline = ghost ?? place.aimed;

  const press = (hour: number, event: MouseEvent<HTMLElement>): void => {
    if (held) onPlace(place.slotAt(hour));
    else if (selected !== undefined) setSelected(undefined);
    else setDraft({ ...newSlot(hour * 60 + minuteOfPress(event), blocks), title: "" });
  };
  const toggleOpened = (key: string): void =>
    setOpened((now) => {
      const next = new Set(now);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  /* the one faint place that says what a press does, when the day has nothing on it: at the next hour of today, at 9 otherwise, and on the axis whatever the hour the day begins at */
  const [firstHour = 0] = axisHours();
  const lastHour = firstHour + 23;
  const hintHour =
    empty && draft === undefined
      ? now === undefined
        ? Math.max(firstHour, 9)
        : Math.min(lastHour, Math.max(firstHour, Math.floor(now / 60) + 1))
      : undefined;

  return (
    <HourAxis
      date={date}
      label={m.day_axis()}
      slotLabel={held ? place.slotLabel : (hour) => m.day_slot({ hour })}
      now={now}
      outline={outline}
      hint={hintHour}
      onOver={place.onOver}
      rain={rain}
      onPress={press}
      onKeyDown={(event) => {
        if (event.key === "Escape" && selected !== undefined) setSelected(undefined);
      }}
    >
      <ul className="absolute inset-y-0 right-margin left-14">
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
      {outline !== undefined && (
        <div className="absolute inset-y-0 right-margin left-14">
          <DropGhost
            start={outline.start}
            end={outline.end}
            busy={overlapsBlock(blocks, outline)}
            z="z-20"
          />
        </div>
      )}
      {draft !== undefined && (
        <div className="absolute inset-y-0 right-margin left-14">
          <NewBlock
            start={draft.start}
            end={draft.end}
            title={draft.title}
            onTitle={(title) => setDraft({ ...draft, title })}
            onCancel={() => setDraft(undefined)}
            onKeep={(title) =>
              runBrowser(
                Effect.gen(function* () {
                  const kept = yield* tryPromise(() =>
                    onCreate({
                      title,
                      start: toTime(draft.start),
                      end: toTime(draft.end),
                    }),
                  );
                  if (kept) setDraft(undefined);
                  return kept;
                }).pipe(Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause))),
              )
            }
          />
        </div>
      )}
    </HourAxis>
  );
}
