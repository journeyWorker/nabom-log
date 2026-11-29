import { useState, type HTMLAttributes, type ReactNode } from "react";
import { m } from "~/shared/i18n/index.ts";
import { openerProps } from "~/shared/lib/opener-focus.ts";
import { IconPlus } from "~/shared/ui/art/index.ts";
import { AddLine, Button } from "~/shared/ui/index.ts";
import { MotionRows } from "~/shared/ui/motion/index.ts";
import { useEvents } from "../model/use-events.ts";
import { useSomedayItems, type SomedayItem } from "../model/use-someday-items.ts";
import { EventCard } from "./event-card.tsx";
import { useScheduleActions } from "~/entities/plan-item/index.ts";
import { DoneFold } from "./done-fold.tsx";
import { ReadFailedTile, WaitingTiles } from "./read-tiles.tsx";
import { SomedayRow } from "./someday-row.tsx";
import { TILE, TileGroup } from "./tile-group.tsx";

/** The face of the last line of a group of the tab: a grey tile. */
export const ADD_TILE = `${TILE} bg-tile`;

/** What names the two buttons that write a plan with a day, for the focus to come back to. */
export const WRITE_SCHEDULE_OPENER = "write-schedule";
export const WRITE_EVENT_OPENER = "write-event";

/**
 * The list of the 할 일 tab, in the order of what is done with it: the two ways to write a plan with a day, the 이벤트
 * group (the events, and no other plan), the 언젠가 group (to-dos with no day, and the line a new one is written on at
 * its end) and the 루틴 group (`routines`). The column at the right is the place a to-do is put on a day, so the 루틴 group
 * is always at the end of this list. A group that cannot be read says so in a line of its own and the others stay.
 */
export function TodoList({
  selected,
  held,
  routines,
  onOpenTodo,
  onOpenEvent,
  onWrite,
  onPlace,
  drag,
}: {
  /** The to-do whose page is open, for its tile to be marked. */
  readonly selected?: string | undefined;
  /** The to-dos the place screen holds, for their tiles to be marked. */
  readonly held?: ReadonlyArray<string>;
  readonly routines?: ReactNode;
  readonly onOpenTodo: (id: string) => void;
  /** An event or an important plan opens its page (`id`); a red day opens the day. */
  readonly onOpenEvent: (id: string | undefined, on: string) => void;
  /** The two ways to write a plan with a day; a title already typed (the line of the 이벤트 group) is carried over. */
  readonly onWrite: (kind: "schedule" | "event", title?: string) => void;
  /** `날짜에 놓기` of a to-do: the place screen opens holding it. */
  readonly onPlace: (id: string) => void;
  /** Carrying a row onto the place column (from 600px): the props of its handle and body, and the one being carried. */
  readonly drag?: {
    readonly grip: (item: { id: string; title: string }) => HTMLAttributes<HTMLElement>;
    readonly body: (item: { id: string; title: string }) => HTMLAttributes<HTMLElement>;
    readonly carriedId: string | undefined;
  };
}) {
  const events = useEvents();
  const waiting = useSomedayItems();
  const { addToSomeday } = useScheduleActions();
  /* the to-dos done on this list stay in their places as done lines until the tab is left (D69); the ones done earlier are folded at the end of the group */
  const [checked, setChecked] = useState<ReadonlySet<string>>(new Set());
  const [folded, setFolded] = useState(true);
  const check = (id: string): void => setChecked((now) => new Set(now).add(id));
  const lines = waiting.items?.filter((item) => !item.done || checked.has(item.id));
  const earlier = waiting.items?.filter((item) => item.done && !checked.has(item.id)) ?? [];
  const row = (item: SomedayItem) => (
    <SomedayRow
      key={item.id}
      item={item}
      selected={selected === item.id || held?.includes(item.id) === true}
      carried={drag?.carriedId === item.id}
      {...(drag === undefined ? {} : { drag: { grip: drag.grip(item), body: drag.body(item) } })}
      onChecked={check}
      onOpen={() => onOpenTodo(item.id)}
      onPlace={() => onPlace(item.id)}
    />
  );

  return (
    <div className="flex flex-col gap-group px-page pt-2 pb-6">
      <div className="flex flex-wrap gap-2">
        <Button
          {...openerProps(WRITE_SCHEDULE_OPENER)}
          variant="outline"
          size="touch"
          onClick={() => onWrite("schedule")}
        >
          <IconPlus size={20} />
          {m.someday_write_schedule()}
        </Button>
        <Button
          {...openerProps(WRITE_EVENT_OPENER)}
          variant="outline"
          size="touch"
          onClick={() => onWrite("event")}
        >
          <IconPlus size={20} />
          {m.someday_write_event()}
        </Button>
      </div>

      <TileGroup title={m.someday_events_title()}>
        {events.cards === undefined &&
          (events.isError ? (
            <ReadFailedTile message={m.someday_load_title()} onRetry={events.retry} />
          ) : (
            <WaitingTiles rows={1} />
          ))}
        {events.cards?.map((card) => (
          <EventCard
            key={card.key}
            card={card}
            onOpen={() => onOpenEvent(card.page?.id, card.page?.on ?? card.day)}
          />
        ))}
        {events.cards !== undefined && (
          <AddLine
            className={ADD_TILE}
            label={m.someday_event_line()}
            rows={events.cards.length}
            onAdd={(title) => {
              onWrite("event", title);
              return true;
            }}
          />
        )}
      </TileGroup>

      <TileGroup title={m.someday_title()}>
        {lines === undefined ? (
          waiting.isError ? (
            <ReadFailedTile message={m.someday_load_title()} onRetry={waiting.retry} />
          ) : (
            <WaitingTiles rows={3} />
          )
        ) : (
          <MotionRows>
            {lines.map(row)}
            {earlier.length > 0 && (
              <DoneFold
                key="fold"
                count={earlier.length}
                open={!folded}
                onToggle={() => setFolded((now) => !now)}
              />
            )}
            {!folded && earlier.map(row)}
            <AddLine
              key="add"
              className={ADD_TILE}
              label={m.someday_add()}
              rows={lines.length + earlier.length}
              onAdd={(title) => addToSomeday({ title, category: "todo" })}
            />
          </MotionRows>
        )}
      </TileGroup>

      {routines}
    </div>
  );
}
