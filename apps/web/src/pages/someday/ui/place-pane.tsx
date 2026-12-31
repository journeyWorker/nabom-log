import { Fade } from "~/shared/ui/motion/index.ts";
import { useRouter } from "@tanstack/react-router";
import { Effect } from "effect";
import { useMemo, useState } from "react";
import {
  datedEntries,
  placedAt,
  rowsOn,
  toTime,
  usePlanSnapshot,
  usePutOnDay,
  type Span,
} from "~/entities/plan-item/index.ts";
import type { PlanItem } from "~/shared/api/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { formatFullDate, monthOf, todayOf, type LocalDate } from "~/shared/lib/dates.ts";
import { minutesNow } from "~/shared/lib/day/index.ts";
import { holdScreen } from "~/shared/lib/history/index.ts";
import { runBrowser, tryPromise } from "~/shared/runtime/index.ts";
import { Button, ErrorState, PageShell, Skeleton, usePageBack } from "~/shared/ui/index.ts";
import { useHeldItems } from "../model/use-held-items.ts";
import { relationOf } from "../model/relation.ts";
import { HeldCard } from "./held-card.tsx";
import { PlaceAxis } from "./place-axis.tsx";
import { DayCalendar } from "~/widgets/day-calendar/index.ts";

interface Placed {
  /** The id the plan has on its day: a to-do with no day gets a new one when it is put. */
  readonly id: string;
  readonly day: LocalDate;
  readonly span: Span | undefined;
}

/**
 * What the place screen holds, under its head: the to-do in hand (`1 / 2` when several), the small month, the chosen day
 * and `시간 없이 이 날에`, and the day's hours. Putting is the act and is kept at once: a press on a free place puts the to-do
 * there (an hour long), the handles of what was put fit its length, another press moves it. With several held the next
 * one comes up after each is put, and after the last (or the last skipped) the screen is left; with one it stays, so it
 * can be moved or taken back (`되돌리기`), and the head's way out leaves.
 */
function PlaceBody({
  ids,
  parent,
  from,
  day,
  ghost,
  overDay,
  onDay,
  onFinished,
}: {
  readonly ids: ReadonlyArray<string>;
  readonly parent: string | undefined;
  readonly from: LocalDate | undefined;
  readonly day: LocalDate;
  readonly ghost: Span | undefined;
  /** The day of the month a carried row is over, outlined: it would be put there with no time. */
  readonly overDay: LocalDate | undefined;
  readonly onDay: (day: LocalDate) => void;
  /** Every to-do is put: leaves the screen (nothing, when nothing is held). */
  readonly onFinished: () => void;
}) {
  const held = useHeldItems(ids, parent, from);
  const put = usePutOnDay();
  const router = useRouter();
  /* the to-dos are read once: one that is put leaves the list it was read from, and is still the one in hand */
  const [items, setItems] = useState<ReadonlyArray<PlanItem> | undefined>(undefined);
  if (items === undefined && held.status === "ready") setItems(held.items);
  const [index, setIndex] = useState(0);
  const [placed, setPlaced] = useState<Placed | undefined>(undefined);
  const [preview, setPreview] = useState<Span | undefined>(undefined);
  const [waiting, setWaiting] = useState(false);
  const { snapshot, status } = usePlanSnapshot(day, day);
  const entries = useMemo(() => rowsOn(datedEntries(snapshot), day), [snapshot, day]);

  const item = items?.[index];
  const event = item === undefined ? undefined : held.eventOf(item);
  const eventDay = event?.day;
  const here = placed?.day === day ? placed : undefined;
  /* a day chosen where it is seen (pressed in the month, or held over by a carried row for 600ms) is in the window
     already: the month is not scrolled to it, which would move another day under the finger that holds the row and
     choose that one 600ms later. A day chosen any other way is scrolled to */
  const [inView, setInView] = useState<LocalDate | undefined>(undefined);
  if (overDay !== undefined && overDay === day && inView !== day) setInView(day);

  const advance = (): void => {
    setPlaced(undefined);
    if (items === undefined || index + 1 >= items.length) onFinished();
    else setIndex(index + 1);
  };
  const putAt = (span: Span | undefined): Promise<void> =>
    runBrowser(
      Effect.gen(function* () {
        if (item === undefined || items === undefined || waiting) return;
        setWaiting(true);
        /* asked before the write: after the last one the screen is left, but not one the person has gone to meanwhile */
        const stayed = holdScreen(router.history);
        const at =
          span === undefined ? undefined : { start: toTime(span.start), end: toTime(span.end) };
        yield* Effect.ensuring(
          Effect.gen(function* () {
            if (placed !== undefined) {
              if (yield* tryPromise(() => put.move(placed.id, day, at)))
                setPlaced({ id: placed.id, day, span });
              return;
            }
            const id = yield* tryPromise(() => put.place(item, day, at, from !== undefined));
            if (id === undefined) return;
            if (items.length === 1) setPlaced({ id, day, span });
            else if (stayed()) advance();
          }),
          Effect.sync(() => setWaiting(false)),
        );
      }).pipe(Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause))),
    );

  const pending = ids.length > 0 && items === undefined;
  return (
    <Fade face={pending ? (held.status === "gone" ? "gone" : "pending") : "ready"}>
      {pending ? (
        held.status === "gone" ? (
          <GoneLine onBack={onFinished} />
        ) : (
          <Skeleton className="h-16 w-full" />
        )
      ) : (
        <div className="flex flex-col gap-4">
          {item !== undefined && items !== undefined && (
            <HeldCard
              title={event === undefined ? item.title : `${event.title} · ${item.title}`}
              at={index + 1}
              total={items.length}
              where={
                placed === undefined
                  ? undefined
                  : placedAt(
                      placed.day,
                      placed.span === undefined ? undefined : toTime(placed.span.start),
                    )
              }
              onSkip={items.length > 1 && placed === undefined ? advance : undefined}
            />
          )}
          {/* the same calendar as the calendar tab's, with what is written on each day: the day is chosen while looking at it (D63) */}
          <div data-slot="place-month" role="group" aria-label={m.plan_place_month()}>
            <DayCalendar
              mode="day"
              selected={day}
              month={day === inView ? undefined : monthOf(day)}
              min={todayOf()}
              drop
              dropOver={overDay}
              onSelect={(pressed) => {
                setInView(pressed);
                onDay(pressed);
              }}
            />
          </div>
          <div className="flex flex-col gap-2">
            <p className="text-body font-bold">
              {formatFullDate(day)}
              {event !== undefined && eventDay !== undefined
                ? ` · ${relationOf({ title: event.title, day: eventDay }, day)}`
                : ""}
            </p>
            {item !== undefined && (
              <Button
                variant="outline"
                size="touch"
                pending={waiting}
                disabled={here !== undefined && here.span === undefined}
                onClick={() => void putAt(undefined)}
              >
                {m.plan_sheet_untimed()}
              </Button>
            )}
          </div>
          {status === "error" && (
            <p role="status" className="text-label text-muted-foreground">
              {m.plan_place_axis_unread()}
            </p>
          )}
          {status !== "error" && (
            <PlaceAxis
              day={day}
              entries={entries}
              placed={here === undefined ? undefined : here.id}
              preview={preview}
              ghost={ghost}
              holding={item !== undefined && !waiting}
              today={day === todayOf()}
              now={minutesNow()}
              onPress={(slot) => void putAt(slot)}
              onPreview={setPreview}
              onCommit={(span) => putAt(span)}
            />
          )}
        </div>
      )}
    </Fade>
  );
}

function GoneLine({ onBack }: { readonly onBack: () => void }) {
  return (
    <ErrorState
      title={m.plan_place_gone()}
      detail={m.plan_place_gone_detail()}
      exit={{ label: m.plan_place_gone_back(), onClick: onBack }}
    />
  );
}

/** The body inside the page's shell: leaving is the shell's exit, which also takes it back to where it was opened from. */
function ShellBody(props: Omit<Parameters<typeof PlaceBody>[0], "onFinished">) {
  const leave = usePageBack();
  return <PlaceBody {...props} onFinished={leave} />;
}

/**
 * The place screen (`날짜에 놓기`): the head with its one way out (`←`, or `×` in the column beside the list), what is in
 * hand, a small month, and the chosen day's hours, for a to-do to be put on a day and a time. It is the whole screen
 * under 600px (no tab bar) and the column at the right of the 할 일 tab from 600px, the same elements at both. With
 * nothing in hand (from 600px the column is always there) it is the month and the hours with a head and no way out: a
 * row of the list is carried onto them.
 */
export function PlacePane({
  ids,
  parent,
  from,
  day,
  ghost,
  overDay,
  onDay,
}: {
  /** The to-dos in hand, in order; none when the column is only the place. */
  readonly ids: ReadonlyArray<string>;
  /** The key of the plan the to-dos hang on, to read the ones that are on a day already. */
  readonly parent: string | undefined;
  /** The day the appointments held stand on: they are carried to the day put, and leave a `→ 날짜` where they were. */
  readonly from: LocalDate | undefined;
  readonly day: LocalDate;
  /** Where a carried row would stand on the hours. */
  readonly ghost: Span | undefined;
  /** The day of the month a carried row is over, outlined: it would be put there with no time. */
  readonly overDay: LocalDate | undefined;
  readonly onDay: (day: LocalDate) => void;
}) {
  const key = ids.join(",");
  if (ids.length === 0)
    return (
      <div data-slot="place-pane" className="flex flex-1 flex-col pb-6">
        <div className="flex min-h-14 items-center px-margin">
          <h2 className="font-sans text-title">{m.plan_sheet_title()}</h2>
        </div>
        <div className="flex flex-col gap-3 px-margin pt-2">
          {/* nothing is in hand: the column says what it waits for (C-630) */}
          <p className="text-body text-muted-foreground">{m.plan_place_pick()}</p>
          <PlaceBody
            ids={ids}
            parent={undefined}
            from={undefined}
            day={day}
            ghost={ghost}
            overDay={overDay}
            onDay={onDay}
            onFinished={() => undefined}
          />
        </div>
      </div>
    );
  return (
    <PageShell
      title={m.plan_sheet_title()}
      fallback={{ to: "/someday" }}
      placement="side"
      sideLabel={m.plan_sheet_title()}
    >
      <ShellBody
        key={key}
        ids={ids}
        parent={parent}
        from={from}
        day={day}
        ghost={ghost}
        overDay={overDay}
        onDay={onDay}
      />
    </PageShell>
  );
}
