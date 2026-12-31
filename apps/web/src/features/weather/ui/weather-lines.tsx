import { Fade } from "~/shared/ui/motion/index.ts";
import { useMemo, useState, type ReactNode } from "react";
import { rainNoticeText, type WeatherDay } from "@nabom/domain";
import type { Entry } from "~/entities/plan-item/index.ts";
import type { RainNotice } from "~/shared/api/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { todayOf, type LocalDate } from "~/shared/lib/dates.ts";
import { dayStartHour } from "~/shared/lib/day/index.ts";
import { usePrefs } from "~/shared/prefs/index.ts";
import { Alert, Button, IconButton } from "~/shared/ui/index.ts";
import { IconClose } from "~/shared/ui/art/index.ts";
import { Collapse } from "~/shared/ui/motion/index.ts";
import { forecastDayOf, outdoorCaution, outdoorSaid } from "../model/day-view.ts";
import { useRainNotices, useWeatherDays } from "../model/queries.ts";
import { useDismissNotice } from "../model/use-dismiss.ts";
import { useMoveNotice } from "../model/use-move-notice.ts";

/**
 * A line laid over the top of what the day scrolls, under the date line. It stands in a place of no height, so the
 * line coming (the forecast is read after the day is drawn) moves nothing under it.
 */
function LineCard({ children }: { readonly children: ReactNode }) {
  return (
    <div className="relative z-20 h-0 shrink-0">
      <div className="absolute inset-x-margin top-1">{children}</div>
    </div>
  );
}

const byDayAndTime = (a: RainNotice, b: RainNotice): number =>
  a.on === b.on ? (a.start ?? "").localeCompare(b.start ?? "") : a.on < b.on ? -1 : 1;

const lineOf = (notice: RainNotice) => ({
  title: notice.title,
  on: notice.on,
  ...(notice.start === undefined ? {} : { start: notice.start }),
  kind: notice.kind,
});

/** One notice of the open list: its own words, and its own `옮기기` and `그대로 둘게요`. */
function NoticeRow({
  notice,
  disabled,
  onMove,
  onKeep,
}: {
  readonly notice: RainNotice;
  readonly disabled: boolean;
  readonly onMove: (notice: RainNotice) => void;
  readonly onKeep: (ids: ReadonlyArray<string>) => void;
}) {
  const text = rainNoticeText([lineOf(notice)]);
  return (
    <li className="flex flex-col gap-1 border-t border-border pt-2">
      <p className="text-label">{text?.title}</p>
      <div className="flex items-center justify-between gap-2">
        <Button variant="outline" size="touch" onClick={() => onMove(notice)}>
          {m.weather_notice_move()}
        </Button>
        <Button
          variant="ghost"
          size="touch"
          disabled={disabled}
          onClick={() => onKeep([notice.id])}
        >
          {m.weather_notice_keep()}
        </Button>
      </div>
    </li>
  );
}

/**
 * The rain notice of today's day: the nearest plan said in the voice of the notification, with `옮기기` and `그대로 둘게요`.
 * With several it says `외 1개` and has `보기`, which opens the list in 200ms, one row for each with its own two buttons;
 * the line's `그대로 둘게요` leaves them all where they are, since the line speaks for all of them.
 */
function NoticeLine({ notices }: { readonly notices: ReadonlyArray<RainNotice> }) {
  const move = useMoveNotice();
  const { dismiss, pending, failed } = useDismissNotice();
  const [open, setOpen] = useState(false);
  const nearest = notices[0];
  const text = rainNoticeText(notices.map(lineOf));
  if (nearest === undefined || text === undefined) return null;
  const several = notices.length > 1;
  return (
    <LineCard>
      <Alert
        role="status"
        action={
          <>
            {several ? (
              <Button size="touch" aria-expanded={open} onClick={() => setOpen((now) => !now)}>
                {m.weather_notice_view()}
              </Button>
            ) : (
              <Button size="touch" onClick={() => move(nearest)}>
                {m.weather_notice_move()}
              </Button>
            )}
            <Button
              variant="ghost"
              size="touch"
              disabled={pending}
              onClick={() => void dismiss(notices.map((notice) => notice.id))}
            >
              {m.weather_notice_keep()}
            </Button>
          </>
        }
      >
        <p>
          {text.title}
          {text.body === undefined ? "" : ` ${text.body}`}
        </p>
        {failed && (
          <p role="alert" className="text-caption font-normal text-destructive">
            {m.weather_notice_error()}
          </p>
        )}
      </Alert>
      {/* the list is a card of its own under the line, drawn in the line's place of no height: it opens over the day and moves nothing */}
      <Collapse show={several && open} duration="base">
        <ul
          aria-label={m.weather_notice_list({ count: notices.length })}
          className="mt-2 flex flex-col gap-2 rounded-surface border border-border bg-card px-4 py-3"
        >
          {notices.map((notice) => (
            <NoticeRow
              key={notice.id}
              notice={notice}
              disabled={pending}
              onMove={move}
              onKeep={(ids) => void dismiss(ids)}
            />
          ))}
        </ul>
      </Collapse>
    </LineCard>
  );
}

/** The first outdoor plan of the day that has heat, cold or ultraviolet at its time and was not closed, with what is the matter. */
const firstCaution = (
  entries: ReadonlyArray<Entry>,
  closed: ReadonlyArray<string>,
  days: ReadonlyMap<string, WeatherDay>,
  date: LocalDate,
) => {
  for (const entry of entries) {
    if (entry.outdoor !== true || entry.state === "postponed" || closed.includes(entry.key))
      continue;
    if (entry.when?.kind === "span") continue;
    const when = entry.when?.kind === "timed" ? entry.when : {};
    /* a plan before the hour the day begins is the next morning's: its heat, cold and ultraviolet are that morning's forecast */
    const line = outdoorCaution(
      when,
      days.get(
        forecastDayOf(
          date,
          entry.when?.kind === "timed" ? entry.when.start : undefined,
          dayStartHour(),
        ),
      ),
    );
    if (line !== undefined) return { entry, line };
  }
  return undefined;
};

/** The heat, the cold or the ultraviolet of the day's first outdoor plan that has some, with a `×` that closes it on this device. */
function OutdoorLine({
  date,
  entries,
}: {
  readonly date: LocalDate;
  readonly entries: ReadonlyArray<Entry>;
}) {
  const days = useWeatherDays();
  const closed = usePrefs((state) => state.outdoorClosed);
  const close = usePrefs((state) => state.closeOutdoor);
  const found = useMemo(
    () => firstCaution(entries, closed, days, date),
    [entries, closed, days, date],
  );
  return (
    <Fade face={found?.entry.key ?? false}>
      {found !== undefined && (
        <LineCard>
          {/* compact: the sentence and its `×` in one row, so a thin hint does not take the row of buttons an `Alert` gives a question */}
          <Alert role="status">
            <div className="flex items-center gap-2">
              <p className="min-w-0 flex-1">{outdoorSaid(found.entry.title, found.line)}</p>
              <IconButton
                variant="ghost"
                label={m.weather_outdoor_close()}
                className="-my-2 -mr-2 shrink-0"
                onClick={() => close(found.entry.key)}
              >
                <IconClose />
              </IconButton>
            </div>
          </Alert>
        </LineCard>
      )}
    </Fade>
  );
}

/**
 * The lines the weather puts over a day: on today, the rain or snow notice of the outdoor plans of the next ten days
 * that were not left where they are; on any day the short-term forecast reaches, the heat, cold or ultraviolet of an
 * outdoor plan's time. A day with a notice line has no other (the rain is what is told).
 */
export function WeatherLines({
  date,
  entries,
}: {
  readonly date: LocalDate;
  readonly entries: ReadonlyArray<Entry>;
}) {
  const all = useRainNotices();
  const notices = useMemo(
    () => all.filter((notice) => !notice.dismissed).toSorted(byDayAndTime),
    [all],
  );
  const isToday = date === todayOf();
  const mode =
    isToday && notices.length > 0
      ? "notice"
      : notices.some((notice) => notice.on === date)
        ? false
        : "outdoor";
  return (
    <div data-arrive>
      <Fade face={mode}>
        {mode === "notice" ? (
          <NoticeLine notices={notices} />
        ) : (
          <OutdoorLine date={date} entries={entries} />
        )}
      </Fade>
    </div>
  );
}
