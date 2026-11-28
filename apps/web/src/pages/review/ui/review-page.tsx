import { useNavigate } from "@tanstack/react-router";
import { DayMood, PhotoDiary, useDayRecordFailure } from "~/entities/day-record/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { formatFullDate, type LocalDate } from "~/shared/lib/dates.ts";
import { ErrorState, PageShell } from "~/shared/ui/index.ts";
import { useOnline } from "~/widgets/app-shell/index.ts";

/**
 * The look back of a day (`/day/$date/review`): the day's emotion and its one line, and the photos and the diary. It is
 * the place the day's face spot, the evening question and the scene of the day's last check open, a page of its own over
 * the tabs (`PageShell`): its way back goes to where it was opened from. What is written here is kept as the day's
 * sections kept it (on the device first), so closing it at any point leaves what was written.
 */
export function ReviewPage({ date }: { readonly date: LocalDate }) {
  const online = useOnline();
  const navigate = useNavigate();
  const failure = useDayRecordFailure(date, online);
  return (
    <PageShell
      title={formatFullDate(date)}
      fallback={{ to: "/day/$date", params: { date } }}
      className="gap-0 pb-6"
    >
      <DayMood date={date} online={online} onManage={() => void navigate({ to: "/moods" })} />
      <PhotoDiary date={date} online={online} />
      {failure.failed && (
        <ErrorState
          title={m.day_review_load()}
          exit={{ label: m.day_reload(), onClick: failure.retry }}
        />
      )}
    </PageShell>
  );
}
