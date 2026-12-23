import type { useNamedEntries } from "../model/use-named-entries.ts";
import type { useDayPlacing } from "../model/use-day-placing.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";
import { EntryDetailPage } from "./entry-detail.tsx";
import { SidePlace } from "./side-place.tsx";

/** The column beside the day: the row of the day that is open, else the to-dos that are put on it next. */
export function DaySide({
  date,
  selected,
  unplaced,
  placing,
}: {
  readonly date: LocalDate;
  /** The id of the row that is open. */
  readonly selected: string | undefined;
  readonly unplaced: ReturnType<typeof useNamedEntries>["unplaced"];
  readonly placing: ReturnType<typeof useDayPlacing>["side"];
}) {
  return selected === undefined ? (
    <SidePlace
      {...placing}
      groups={unplaced.groups}
      loose={unplaced.loose}
      someday={unplaced.someday}
      failed={unplaced.isError}
      onRetry={unplaced.retry}
    />
  ) : (
    <EntryDetailPage
      key={selected}
      date={date}
      id={selected}
      heldId={placing.heldId}
      onHold={placing.onHold}
    />
  );
}
