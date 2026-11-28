import { useNavigate } from "@tanstack/react-router";
import { useMemo, type ReactNode } from "react";
import { rainNoticeText } from "@nabom/domain";
import type { Entry } from "~/entities/plan-item/index.ts";
import type { RainNotice } from "~/shared/api/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { todayOf, type LocalDate } from "~/shared/lib/dates.ts";
import { usePrefs } from "~/shared/prefs/index.ts";
import { Button, IconButton } from "~/shared/ui/index.ts";
import { IconClose } from "~/shared/ui/art/index.ts";
import { outdoorCaution, outdoorSaid } from "../model/day-view.ts";
import { useRainNotices, useWeatherDays } from "../model/queries.ts";
import { useDismissNotice } from "../model/use-dismiss.ts";

/**
 * A line laid over the top of what the day scrolls, under the date line. It stands in a place of no height, so the
 * line coming (the forecast is read after the day is drawn) moves nothing under it.
 */
function LineCard({ children }: { readonly children: ReactNode }) {
  return (
    <div className="relative z-20 h-0 shrink-0">
      <div
        role="status"
        className="absolute inset-x-page top-1 flex flex-col gap-2 rounded-surface border border-border bg-card px-4 py-3 shadow-overlay"
      >
        {children}
      </div>
    </div>
  );
}

const byDayAndTime = (a: RainNotice, b: RainNotice): number =>
  a.on === b.on ? (a.start ?? "").localeCompare(b.start ?? "") : a.on < b.on ? -1 : 1;

/** The plan's page: where `옮기기` and `보기` open it (a repeat is named by its series, the day is the plan's own). */
const planAddress = (notice: RainNotice) =>
  notice.plan.kind === "item"
    ? { to: "/day/$date/items/$id" as const, params: { date: notice.on, id: notice.plan.id } }
    : {
        to: "/day/$date/items/$id" as const,
        params: { date: notice.plan.date, id: notice.plan.seriesId },
      };

/** The rain notice of today's day: the nearest plan said in the voice of the notification, with `옮기기` and `그대로 둘게요`. */
function NoticeLine({ notices }: { readonly notices: ReadonlyArray<RainNotice> }) {
  const navigate = useNavigate();
  const { dismiss, pending, failed } = useDismissNotice();
  const nearest = notices[0];
  const text = rainNoticeText(
    notices.map((notice) => ({
      title: notice.title,
      on: notice.on,
      ...(notice.start === undefined ? {} : { start: notice.start }),
      kind: notice.kind,
    })),
  );
  if (nearest === undefined || text === undefined) return null;
  return (
    <LineCard>
      <p className="text-label">
        {text.title}
        {text.body === undefined ? "" : ` ${text.body}`}
      </p>
      {failed && (
        <p role="alert" className="text-caption text-destructive">
          {m.weather_notice_error()}
        </p>
      )}
      <div className="flex items-center justify-between gap-2">
        <Button size="touch" onClick={() => void navigate(planAddress(nearest))}>
          {notices.length > 1 ? m.weather_notice_view() : m.weather_notice_move()}
        </Button>
        <Button
          variant="ghost"
          size="touch"
          disabled={pending}
          onClick={() => void dismiss(nearest.id)}
        >
          {m.weather_notice_keep()}
        </Button>
      </div>
    </LineCard>
  );
}

/** The heat, the cold or the ultraviolet of the day's first outdoor plan that has some, with a `×` that closes it on this device. */
function OutdoorLine({
  date,
  entries,
}: {
  readonly date: LocalDate;
  readonly entries: ReadonlyArray<Entry>;
}) {
  const day = useWeatherDays().get(date);
  const closed = usePrefs((state) => state.outdoorClosed);
  const close = usePrefs((state) => state.closeOutdoor);
  const found = useMemo(() => {
    for (const entry of entries) {
      if (entry.outdoor !== true || entry.state === "postponed" || closed.includes(entry.key))
        continue;
      if (entry.when?.kind === "span") continue;
      const when = entry.when?.kind === "timed" ? entry.when : {};
      const line = outdoorCaution(when, day);
      if (line !== undefined) return { entry, line };
    }
    return undefined;
  }, [entries, closed, day]);
  if (found === undefined) return null;
  return (
    <LineCard>
      <div className="flex items-center gap-2">
        <p className="min-w-0 flex-1 text-label">{outdoorSaid(found.entry.title, found.line)}</p>
        <IconButton
          variant="ghost"
          label={m.weather_outdoor_close()}
          className="-my-2 -mr-3 shrink-0"
          onClick={() => close(found.entry.key)}
        >
          <IconClose />
        </IconButton>
      </div>
    </LineCard>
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
  if (isToday && notices.length > 0) return <NoticeLine notices={notices} />;
  if (notices.some((notice) => notice.on === date)) return null;
  return <OutdoorLine date={date} entries={entries} />;
}
