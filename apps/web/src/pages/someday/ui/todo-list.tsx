import { Fade } from "~/shared/ui/motion/index.ts";
import { reorderPart, SOMEDAY_LIST } from "@nabom/domain";
import { useLineDraft } from "~/shared/outbox/index.ts";
import { useState, type ReactNode } from "react";
import { m } from "~/shared/i18n/index.ts";
import { openerProps } from "~/shared/lib/opener-focus.ts";
import { useOnline, useWindowClass } from "~/shared/lib/window/index.ts";
import { IconPlus } from "~/shared/ui/art/index.ts";
import { AddLine, Button, Item, ReorderList, type Outside } from "~/shared/ui/index.ts";
import {
  isRedDay,
  UPCOMING_ROWS,
  UpcomingLine,
  UpcomingSheet,
} from "~/features/upcoming-days/index.ts";
import { useEvents } from "../model/use-events.ts";
import { useSomedayItems, type SomedayItem } from "../model/use-someday-items.ts";
import { useListOrder, useScheduleActions } from "~/entities/plan-item/index.ts";
import type { Carried } from "../model/use-carry.ts";
import { DoneFold } from "./done-fold.tsx";
import { ReadFailedTile, WaitingTiles } from "./read-tiles.tsx";
import { SomedayRow } from "./someday-row.tsx";
import { TILE, TILE_ROWS, TileGroup } from "./tile-group.tsx";

/** What names the button that writes a plan with a day, for the focus to come back to. */
export const WRITE_SCHEDULE_OPENER = "write-schedule";

/** The list of the 할 일 tab: its room at the sides and between its groups. */
const TODO_LIST_FRAME = "flex flex-col gap-group px-margin pt-2 pb-6";

/**
 * The list of the 할 일 tab, in the order of what is done with it: the way to write a plan with a day, the 다가오는 날
 * group (the nearest three of the events and important plans that are coming, `다가오는 날 모두 보기` for the rest in the
 * calendar's sheet, and the line an event is written on at its end), the 언젠가 group (to-dos with no day, and the line a
 * new one is written on at its end, so it is in the first screen) and the 루틴 group (`routines`). The column at the right is the place a to-do is put on a day, so the 루틴 group
 * is always at the end of this list. The lines of each group stand in the person's order and are carried by their handles
 * (`ReorderList`, D100); from 840px a line of 언젠가 carried out of the list goes onto the place column (`use-carry.ts`). A
 * group that cannot be read says so in a line of its own and the others stay; a group under one that is still read waits
 * for it.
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
  outside,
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
  /** Where a line of 언젠가 carried out of the list is put (the place column, from 840px). */
  readonly outside?: Outside<Carried>;
}) {
  const events = useEvents();
  const [allOpen, setAllOpen] = useState(false);
  const waiting = useSomedayItems();
  const order = useListOrder(SOMEDAY_LIST);
  const { addToSomeday } = useScheduleActions();
  const eventWriting = useLineDraft("someday:events");
  const somedayWriting = useLineDraft("someday");
  const beside = useWindowClass().size === "expanded";
  /* the to-dos done on this list stay in their places as done lines until the tab is left (D69); the ones done earlier are folded at the end of the group */
  const [checked, setChecked] = useState<ReadonlySet<string>>(new Set());
  const [folded, setFolded] = useState(true);
  const check = (id: string): void => setChecked((now) => new Set(now).add(id));
  const all =
    waiting.items === undefined ? undefined : order.arrange(waiting.items, (item) => item.id);
  const lines = all?.filter((item) => !item.done || checked.has(item.id));
  const earlier = all?.filter((item) => item.done && !checked.has(item.id)) ?? [];
  const row = (item: SomedayItem) => (
    <SomedayRow
      item={item}
      onChecked={check}
      onOpen={() => onOpenTodo(item.id)}
      onPlace={() => onPlace(item.id)}
    />
  );
  const marked = (id: string): string =>
    `${TILE} ${selected === id || held?.includes(id) === true ? "selected-mark" : ""}`;
  /* a line that is done keeps its order and is put on no day: out of the list it is no row to carry */
  const carryOut: Outside<SomedayItem> | undefined =
    outside === undefined || !beside
      ? undefined
      : {
          float: (item, point) => outside.float(item, item.done ? undefined : point),
          drop: (item, point) => {
            if (!item.done) outside.drop(item, point);
          },
        };
  const cards = events.cards;
  const shownCards = cards?.slice(0, UPCOMING_ROWS);

  /* a group is drawn once the groups over it are read, could not be read, or cannot be asked now (no connection: a read that waits for it does not hold back what the device has): its place is under lines whose number is known, so a read that lands moves nothing that is seen (D40); the first group's place stands from the list's first frame */
  const online = useOnline();
  const eventsRead = cards !== undefined || events.isError || !online;
  const somedayRead = (lines !== undefined && order.settled) || waiting.isError || !online;
  return (
    <div data-arrive className={TODO_LIST_FRAME}>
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
        <Fade face={cards !== undefined ? "events" : events.isError ? "error" : "pending"} fit>
          {cards === undefined &&
            (events.isError ? (
              <ReadFailedTile message={m.someday_load_title()} onRetry={events.retry} />
            ) : (
              <WaitingTiles rows={UPCOMING_ROWS} described withAddLine />
            ))}
          {cards !== undefined && shownCards !== undefined && (
            <>
              {/* the first three of the days that are coming, in their order: the third trades with the fourth, which comes into the card as it goes out (`rest`) */}
              <ReorderList
                items={shownCards}
                rest={cards.slice(UPCOMING_ROWS).map((card) => card.key)}
                keyOf={(card) => card.key}
                nameOf={(card) => card.title}
                fixed={isRedDay}
                slot="upcoming-rows"
                onReorder={events.order.reorder}
                className={TILE_ROWS}
                rowClassName={`bg-card ${TILE}`}
              >
                {(card) => (
                  <UpcomingLine
                    line={card}
                    onOpen={() => onOpenEvent(card.page?.id, card.page?.on ?? card.day)}
                  />
                )}
              </ReorderList>
              <ul className={TILE_ROWS}>
                {cards.length > UPCOMING_ROWS && (
                  <li className={TILE}>
                    <Item
                      title={m.someday_events_all()}
                      aria-haspopup="dialog"
                      onClick={() => setAllOpen(true)}
                    />
                  </li>
                )}
                <AddLine
                  className={TILE}
                  label={m.someday_event_line()}
                  draft={eventWriting}
                  rows={Math.min(cards.length, UPCOMING_ROWS)}
                  onAdd={(title) => {
                    onWriteEvent(title);
                    return true;
                  }}
                />
              </ul>
            </>
          )}
        </Fade>
      </TileGroup>

      <Fade fit face={eventsRead && "todo"} className="-mb-3 [&>div]:pb-3">
        <TileGroup title={m.someday_title()}>
          <Fade
            face={
              lines !== undefined && order.settled
                ? "someday"
                : waiting.isError
                  ? "error"
                  : "pending"
            }
            fit
          >
            {lines === undefined || !order.settled ? (
              waiting.isError ? (
                <ReadFailedTile message={m.someday_load_title()} onRetry={waiting.retry} />
              ) : (
                <WaitingTiles rows={3} withAddLine />
              )
            ) : (
              <>
                {/* the lines of 언젠가 in its order; the ones done on earlier visits are folded under them and keep their order */}
                <ReorderList
                  items={lines}
                  keyOf={(item) => item.id}
                  nameOf={(item) => item.title}
                  {...(carryOut === undefined ? {} : { outside: carryOut })}
                  slot="someday-rows"
                  onReorder={(ids) =>
                    order.reorder(
                      reorderPart(
                        (all ?? []).map((item) => item.id),
                        ids,
                      ),
                    )
                  }
                  className={TILE_ROWS}
                  rowClassName={(item) => `bg-card ${marked(item.id)}`}
                >
                  {row}
                </ReorderList>
                <ul className={TILE_ROWS}>
                  {earlier.length > 0 && (
                    <DoneFold
                      count={earlier.length}
                      open={!folded}
                      onOpenChange={(open) => setFolded(!open)}
                    >
                      {earlier.map((item) => (
                        <li key={item.id} className={`${marked(item.id)} flex items-center`}>
                          {/* the place of the handle: the circles of the folded lines stand under the ones above */}
                          <span aria-hidden className="size-target shrink-0" />
                          {row(item)}
                        </li>
                      ))}
                    </DoneFold>
                  )}
                  <AddLine
                    className={TILE}
                    label={m.someday_add()}
                    draft={somedayWriting}
                    rows={lines.length + earlier.length}
                    onAdd={(title) => addToSomeday({ title, category: "todo" })}
                  />
                </ul>
              </>
            )}
          </Fade>
        </TileGroup>
      </Fade>

      <Fade fit face={eventsRead && somedayRead && "routines"}>
        {routines}
      </Fade>

      <UpcomingSheet
        open={allOpen}
        onOpenChange={setAllOpen}
        onReorder={events.order.reorder}
        days={cards ?? []}
        onOpen={(card) => {
          setAllOpen(false);
          onOpenEvent(card.page?.id, card.page?.on ?? card.day);
        }}
      />
    </div>
  );
}
