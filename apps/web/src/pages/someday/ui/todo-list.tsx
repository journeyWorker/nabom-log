import { useState, type HTMLAttributes, type ReactNode } from "react";
import { m } from "~/shared/i18n/index.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import { openerProps } from "~/shared/lib/opener-focus.ts";
import { useOnline } from "~/shared/lib/window/index.ts";
import { IconPlus } from "~/shared/ui/art/index.ts";
import { AddLine, Button, Item } from "~/shared/ui/index.ts";
import { MotionRows } from "~/shared/ui/motion/index.ts";
import { UPCOMING_ROWS, UpcomingSheet } from "~/features/upcoming-days/index.ts";
import { daysUntil, useEvents } from "../model/use-events.ts";
import { useSomedayItems, type SomedayItem } from "../model/use-someday-items.ts";
import { EventCard } from "./event-card.tsx";
import { useScheduleActions } from "~/entities/plan-item/index.ts";
import { DoneFold } from "./done-fold.tsx";
import { ReadFailedTile, WaitingTiles } from "./read-tiles.tsx";
import { SomedayRow } from "./someday-row.tsx";
import { TILE, TileGroup } from "./tile-group.tsx";
import { TODO_LIST_FRAME } from "./todo-pending.tsx";

/** What names the button that writes a plan with a day, for the focus to come back to. */
export const WRITE_SCHEDULE_OPENER = "write-schedule";

/**
 * The list of the 할 일 tab, in the order of what is done with it: the way to write a plan with a day, the 다가오는 날
 * group (the nearest three of the events and important plans that are coming, `다가오는 날 모두 보기` for the rest in the
 * calendar's sheet, and the line an event is written on at its end), the 언젠가 group (to-dos with no day, and the line a
 * new one is written on at its end, so it is in the first screen) and the 루틴 group (`routines`). The column at the right is the place a to-do is put on a day, so the 루틴 group
 * is always at the end of this list. A group that cannot be read says so in a line of its own and the others stay; a
 * group under one that is still read waits for it.
 */
export function TodoList({
  selected,
  held,
  routines,
  onOpenTodo,
  onOpenEvent,
  onWriteSchedule,
  onWriteEvent,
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
  /** `일정 적기`: the page that writes a plan on a day opens. */
  readonly onWriteSchedule: () => void;
  /** A title typed on the 다가오는 날 group's last line: the page that writes an event opens with it. */
  readonly onWriteEvent: (title: string) => void;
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
  const [allOpen, setAllOpen] = useState(false);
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

  /* a group is drawn once the groups over it are read, could not be read, or cannot be asked now (no connection: a read that waits for it does not hold back what the device has): its place is under lines whose number is known, so a read that lands moves nothing that is seen (D40); the first group's place stands from the first frame (`TodoPending`) */
  const online = useOnline();
  const eventsRead = events.cards !== undefined || events.isError || !online;
  const somedayRead = lines !== undefined || waiting.isError || !online;
  return (
    <div className={TODO_LIST_FRAME}>
      <div className="flex flex-wrap gap-2">
        <Button
          {...openerProps(WRITE_SCHEDULE_OPENER)}
          variant="outline"
          size="touch"
          onClick={onWriteSchedule}
        >
          <IconPlus size={20} />
          {m.someday_write_schedule()}
        </Button>
      </div>

      <TileGroup title={m.someday_events_title()}>
        {events.cards === undefined &&
          (events.isError ? (
            <ReadFailedTile message={m.someday_load_title()} onRetry={events.retry} />
          ) : (
            <WaitingTiles rows={UPCOMING_ROWS} described withAddLine />
          ))}
        {events.cards?.slice(0, UPCOMING_ROWS).map((card) => (
          <EventCard
            key={card.key}
            card={card}
            onOpen={() => onOpenEvent(card.page?.id, card.page?.on ?? card.day)}
          />
        ))}
        {events.cards !== undefined && events.cards.length > UPCOMING_ROWS && (
          <li className={TILE}>
            <Item
              title={m.someday_events_all()}
              aria-haspopup="dialog"
              onClick={() => setAllOpen(true)}
            />
          </li>
        )}
        {events.cards !== undefined && (
          <AddLine
            className={TILE}
            label={m.someday_event_line()}
            rows={Math.min(events.cards.length, UPCOMING_ROWS)}
            onAdd={(title) => {
              onWriteEvent(title);
              return true;
            }}
          />
        )}
      </TileGroup>

      {eventsRead && (
        <TileGroup title={m.someday_title()}>
          {lines === undefined ? (
            waiting.isError ? (
              <ReadFailedTile message={m.someday_load_title()} onRetry={waiting.retry} />
            ) : (
              <WaitingTiles rows={3} withAddLine />
            )
          ) : (
            <MotionRows>
              {lines.map(row)}
              {earlier.length > 0 && (
                <DoneFold
                  key="fold"
                  count={earlier.length}
                  open={!folded}
                  onOpenChange={(open) => setFolded(!open)}
                >
                  {earlier.map(row)}
                </DoneFold>
              )}
              <AddLine
                key="add"
                className={TILE}
                label={m.someday_add()}
                rows={lines.length + earlier.length}
                onAdd={(title) => addToSomeday({ title, category: "todo" })}
              />
            </MotionRows>
          )}
        </TileGroup>
      )}

      {eventsRead && somedayRead && routines}

      <UpcomingSheet
        open={allOpen}
        onOpenChange={setAllOpen}
        days={(events.cards ?? []).map((card) => ({
          key: card.key,
          date: card.day,
          title: card.title,
          away: Math.max(0, daysUntil(card, todayOf())),
          card,
        }))}
        onOpen={({ card }) => {
          setAllOpen(false);
          onOpenEvent(card.page?.id, card.page?.on ?? card.day);
        }}
      />
    </div>
  );
}
