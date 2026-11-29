import type { HTMLAttributes, ReactNode } from "react";
import { m } from "~/shared/i18n/index.ts";
import { openerProps } from "~/shared/lib/opener-focus.ts";
import { IconPlus } from "~/shared/ui/art/index.ts";
import { Button } from "~/shared/ui/index.ts";
import { MotionRows } from "~/shared/ui/motion/index.ts";
import { useEvents } from "../model/use-events.ts";
import { useSomedayItems } from "../model/use-someday-items.ts";
import { EventCard } from "./event-card.tsx";
import { EmptyTile, ReadFailedTile, WaitingTiles } from "./read-tiles.tsx";
import { SomedayAddLine } from "./someday-add-line.tsx";
import { SomedayRow } from "./someday-row.tsx";
import { TileGroup } from "./tile-group.tsx";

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
  readonly onOpenEvent: (id: string, on: string) => void;
  readonly onWrite: (kind: "schedule" | "event") => void;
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
        {events.cards?.length === 0 && <EmptyTile>{m.someday_events_empty()}</EmptyTile>}
        {events.cards?.map((card) => (
          <EventCard
            key={card.item.id}
            card={card}
            onOpen={() => onOpenEvent(card.item.id, card.day)}
          />
        ))}
      </TileGroup>

      <TileGroup title={m.someday_title()}>
        {waiting.items === undefined ? (
          waiting.isError ? (
            <ReadFailedTile message={m.someday_load_title()} onRetry={waiting.retry} />
          ) : (
            <WaitingTiles rows={3} />
          )
        ) : (
          <MotionRows>
            {waiting.items.map((item) => (
              <SomedayRow
                key={item.id}
                item={item}
                selected={selected === item.id || held?.includes(item.id) === true}
                carried={drag?.carriedId === item.id}
                {...(drag === undefined
                  ? {}
                  : { drag: { grip: drag.grip(item), body: drag.body(item) } })}
                onOpen={() => onOpenTodo(item.id)}
                onPlace={() => onPlace(item.id)}
              />
            ))}
            <SomedayAddLine key="add" rows={waiting.items.length} />
          </MotionRows>
        )}
      </TileGroup>

      {routines}
    </div>
  );
}
