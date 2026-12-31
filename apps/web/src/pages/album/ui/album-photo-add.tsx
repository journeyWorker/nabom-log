import { useEffect, useRef, useState } from "react";
import {
  DayPhotoAdd,
  PhotoSheet,
  PhotoStatusCell,
  useLargeText,
} from "~/entities/day-record/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { formatShortWeekday, todayOf, type LocalDate } from "~/shared/lib/dates.ts";
import { useDayPhotoStatus } from "~/shared/outbox/index.ts";
import { BottomSheet, Button, DrawerTitle, IconButton } from "~/shared/ui/index.ts";
import { IconCalendar, IconClose } from "~/shared/ui/art/index.ts";
import { DayCalendar } from "~/widgets/day-calendar/index.ts";

/** Finds the `사진 추가` of the place a sheet was opened from: where the focus goes once the sheet has done something. */
type FindAdd = () => HTMLElement | null | undefined;

/** The one sheet of a screen of the album, opened by a card's status cell or the head line's. */
export const useAlbumSheet = () => {
  /* the day stays after the sheet closes, so it leaves with its photo drawn */
  const [open, setOpen] = useState<{ readonly date: LocalDate; readonly id: string | undefined }>();
  const add = useRef<FindAdd>(undefined);
  return {
    show: (date: LocalDate, id: string, find: FindAdd): void => {
      add.current = find;
      setOpen({ date, id });
    },
    sheet: open !== undefined && (
      <PhotoSheet
        key={open.date}
        date={open.date}
        openId={open.id}
        onOpenId={(id) => setOpen((was) => (was === undefined ? was : { ...was, id }))}
        /* a place of the album draws no photo of its own to follow a replaced or erased one */
        onReplaced={() => undefined}
        onErase={() => undefined}
        onActed={() => add.current?.()?.focus({ preventScroll: true })}
      />
    ),
  };
};

/** The days that have a card on the screen; `reading` while they are read, `unread` when they cannot be. */
export type Cards = "reading" | "unread" | ReadonlySet<LocalDate>;

const NO_CARDS: Cards = new Set<LocalDate>();

/** Whether the day's card shows the whole of its status cell, between the app bar and the tab bar. */
const inSight = (day: LocalDate): boolean => {
  const cell = document.querySelector(
    `[data-slot="moment-card"][data-day="${day}"] [data-slot="card-photo-status"]`,
  );
  if (cell === null) return false;
  const box = cell.getBoundingClientRect();
  const head = cell.closest("main")?.querySelector('[data-slot="app-bar"]');
  /* beside a wide screen the tabs cover nothing of its foot */
  const tabs = document.querySelector(
    `nav[aria-label="${m.common_tab_bar()}"]:not([data-side-nav])`,
  );
  return (
    box.top >= (head?.getBoundingClientRect().bottom ?? 0) &&
    box.bottom <= (tabs?.getBoundingClientRect().top ?? window.innerHeight)
  );
};

/**
 * The day next to the chooser makes the destination visible before anything is picked, and the status cell at the
 * line's end says what becomes of its photos when no card does: a day with a card is spoken of there. Who speaks is
 * settled once, as photos are picked here (a card out of sight leaves it to this line), and no scrolling moves it; the
 * claim lasts until the day has nothing to say, or another day is chosen. The cell's room is there whether it speaks or
 * not; it is a line of its own with large letters, and wherever the three do not fit on one.
 */
export function AlbumPhotoAdd({
  initialDay,
  cards = NO_CARDS,
  claimed,
  onClaim,
  onOpenSheet,
}: {
  readonly initialDay?: LocalDate;
  readonly cards?: Cards;
  /** The day this line speaks of though it has a card. */
  readonly claimed?: LocalDate | undefined;
  readonly onClaim?: (day: LocalDate | undefined) => void;
  readonly onOpenSheet: (date: LocalDate, id: string, add: FindAdd) => void;
}) {
  const today = todayOf();
  const [chosen, setChosen] = useState<LocalDate>();
  const [picking, setPicking] = useState(false);
  const day = chosen ?? initialDay ?? today;
  const large = useLargeText();
  const { summary } = useDayPhotoStatus(day);
  const speaks = cards !== "reading" && (cards === "unread" || claimed === day || !cards.has(day));
  const add = useRef<HTMLDivElement>(null);
  const addButton = () => add.current?.querySelector("button");

  /* the day photos were just picked for here, until who speaks of it is settled (once its cards are read) */
  const [picked, setPicked] = useState<{ readonly day: LocalDate }>();
  /* the pick that has been settled: a later change of the cards does not settle it again */
  const settled = useRef<{ readonly day: LocalDate }>(undefined);
  useEffect(() => {
    if (picked === undefined || picked === settled.current || cards === "reading") return;
    settled.current = picked;
    onClaim?.(cards !== "unread" && inSight(picked.day) ? undefined : picked.day);
  }, [picked, cards, onClaim]);
  /* with nothing read, this line speaks, and goes on speaking of that day when its card is read after all */
  useEffect(() => {
    if (cards === "unread" && summary !== undefined && claimed !== day) onClaim?.(day);
  }, [cards, summary, claimed, day, onClaim]);
  /* a claim ends when the day it was made for has nothing more to say */
  const said = useRef(false);
  useEffect(() => {
    if (claimed !== day) said.current = false;
    else if (summary !== undefined) said.current = true;
    else if (said.current) {
      said.current = false;
      onClaim?.(undefined);
    }
  }, [claimed, day, summary, onClaim]);

  return (
    <div data-slot="album-photo-add" className="flex flex-wrap items-center gap-2 px-margin">
      <Button
        variant="ghost"
        size="touch"
        className="w-24 shrink-0 px-2"
        aria-haspopup="dialog"
        aria-expanded={picking}
        onClick={() => setPicking(true)}
      >
        <IconCalendar size={20} />
        {formatShortWeekday(day)}
      </Button>
      <div ref={add} className="w-24 shrink-0" onChangeCapture={() => setPicked({ day })}>
        <DayPhotoAdd date={day} />
      </div>
      <div className={large ? "w-full" : "ml-auto w-30 shrink-0"}>
        <PhotoStatusCell
          date={day}
          place="top"
          quiet={!speaks}
          onOpenSheet={(id) => onOpenSheet(day, id, addButton)}
          onRetry={() => addButton()?.focus({ preventScroll: true })}
        />
      </div>
      <BottomSheet open={picking} onOpenChange={setPicking}>
        <div className="flex items-center justify-between">
          <DrawerTitle>{m.growth_album_photo_date()}</DrawerTitle>
          <IconButton label={m.common_close()} variant="ghost" onClick={() => setPicking(false)}>
            <IconClose />
          </IconButton>
        </div>
        <DayCalendar
          mode="day"
          selected={day}
          max={today}
          onSelect={(date) => {
            if (date !== day) onClaim?.(undefined);
            setChosen(date);
            setPicking(false);
          }}
        />
      </BottomSheet>
    </div>
  );
}
