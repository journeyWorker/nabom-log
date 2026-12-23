import type { RefObject } from "react";
import { LABEL_LEAD, lengthPx, PASSED_LINE_PX } from "~/entities/plan-item/index.ts";
import { InstallGuide } from "~/features/install-guide/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { cx } from "~/shared/lib/classes/index.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";
import { ErrorState } from "~/shared/ui/index.ts";
import { NextDay } from "./next-day.tsx";

/**
 * What ends the day's scroll, whichever day and view it is. Where the head scrolls with the day (`reaches`) the offer of the
 * home screen is its last line: it stands here once, so it says once, as the day tab is opened, whether it is there (D91).
 * Under the hours it is as tall as leaves room for every hour (the late ones too) to be scrolled to the top of the day,
 * under the line over the axis.
 */
export function DayTail({
  date,
  hours,
  reaches,
  fades,
  known,
  room,
  onGo,
}: {
  readonly date: LocalDate;
  /** The day is shown as its hours. */
  readonly hours: boolean;
  readonly reaches: boolean;
  readonly fades: boolean;
  /** What the day ends with is read (its memo): until then the offer under it is not seen, as a memo that comes moves it (D40). */
  readonly known: boolean;
  /** Room the scroll asks for by itself (`useDayScroll`). */
  readonly room: RefObject<HTMLDivElement | null>;
  readonly onGo: (day: LocalDate) => void;
}) {
  const underLastHour = PASSED_LINE_PX + LABEL_LEAD + lengthPx(60);
  return (
    <>
      <div
        data-slot="day-tail"
        style={
          hours && reaches
            ? { minHeight: `calc(var(--day-view, 0px) - ${underLastHour}px)` }
            : undefined
        }
      >
        {hours && <NextDay date={date} onGo={onGo} />}
        {reaches && <InstallGuide className={cx("px-margin pb-6", !known && "invisible")} />}
      </div>
      <div ref={room} aria-hidden data-slot="day-room" />
      {/* what is under the foot of the scroll fades for 24px, so a row that ends right at it does not read as the last; at the day's end it lies on 24px that are empty, and nothing is faded. It is under the place at the end of the rows (`EndGhost`, `z-30`) and takes no press */}
      {fades && (
        <div
          aria-hidden
          data-slot="day-more"
          className="pointer-events-none sticky bottom-0 z-20 -mt-6 h-6 bg-linear-to-t from-background to-transparent"
        />
      )}
    </>
  );
}

/** What stands under the date when nothing of the day can be read, and nothing was before: the one error, and the way to ask again. */
export function DayUnread({ onReload }: { readonly onReload: () => void }) {
  return (
    <div className="px-margin">
      <ErrorState
        title={m.errors_load_title()}
        detail={m.errors_load_detail()}
        exit={{ label: m.day_reload(), onClick: onReload }}
      />
    </div>
  );
}
