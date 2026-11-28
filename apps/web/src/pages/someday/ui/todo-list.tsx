import { useState } from "react";
import { m } from "~/shared/i18n/index.ts";
import { openerProps } from "~/shared/lib/opener-focus.ts";
import { Pressable } from "~/shared/ui/index.ts";
import { MotionRows } from "~/shared/ui/motion/index.ts";
import { useEvents } from "../model/use-events.ts";
import { useSomedayItems } from "../model/use-someday-items.ts";
import { EventCard } from "./event-card.tsx";
import { PlaceSheet, type Placing } from "./place-sheet.tsx";
import { EmptyTile, ReadFailedTile, WaitingTiles } from "./read-tiles.tsx";
import { RoutineGroup } from "./routine-group.tsx";
import { SomedayAddLine } from "./someday-add-line.tsx";
import { SomedayRow } from "./someday-row.tsx";
import { TileGroup } from "./tile-group.tsx";

/** What names the two buttons that write a plan with a day, for the focus to come back to. */
export const WRITE_SCHEDULE_OPENER = "write-schedule";
export const WRITE_EVENT_OPENER = "write-event";

/** A pill on a tile's face: the two ways to write a plan with a day. */
const WRITE_PILL =
  "flex flex-1 items-center justify-center rounded-full bg-tile px-4 text-body font-medium transition-colors duration-instant ease-out hover:bg-tile-pressed active:bg-tile-pressed motion-reduce:transition-none";

/** What is open in the column at the right (a to-do, a routine), for its tile to be marked. */
export interface TodoSelection {
  readonly todo?: string;
  readonly routine?: string;
}

/**
 * The body of the 할 일 tab, in the order of what is done with it: the two ways to write a plan with a day, the 이벤트
 * group (events and plans that have to-dos left), the 언젠가 group (to-dos with no day, and the line a new one is written on at
 * its end) and the 루틴 group. A group that cannot be read says so in a line of its own and the others stay.
 */
export function TodoList({
  selection,
  onOpenTodo,
  onOpenEvent,
  onOpenRoutine,
  onAddRoutine,
  onWrite,
}: {
  readonly selection: TodoSelection;
  readonly onOpenTodo: (id: string) => void;
  readonly onOpenEvent: (id: string, on: string) => void;
  readonly onOpenRoutine: (id: string) => void;
  readonly onAddRoutine: () => void;
  readonly onWrite: (kind: "schedule" | "event") => void;
}) {
  const events = useEvents();
  const waiting = useSomedayItems();
  const [placing, setPlacing] = useState<Placing | undefined>(undefined);

  return (
    <div className="flex flex-col gap-group px-page pt-2 pb-6">
      <div className="flex gap-2">
        <Pressable
          {...openerProps(WRITE_SCHEDULE_OPENER)}
          className={WRITE_PILL}
          onClick={() => onWrite("schedule")}
        >
          {m.someday_write_schedule()}
        </Pressable>
        <Pressable
          {...openerProps(WRITE_EVENT_OPENER)}
          className={WRITE_PILL}
          onClick={() => onWrite("event")}
        >
          {m.someday_write_event()}
        </Pressable>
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
                selected={selection.todo === item.id}
                onOpen={() => onOpenTodo(item.id)}
                onPlace={() => setPlacing({ id: item.id, title: item.title })}
              />
            ))}
            <SomedayAddLine key="add" rows={waiting.items.length} />
          </MotionRows>
        )}
      </TileGroup>

      <RoutineGroup selected={selection.routine} onOpen={onOpenRoutine} onAdd={onAddRoutine} />

      <PlaceSheet placing={placing} onClose={() => setPlacing(undefined)} />
    </div>
  );
}
