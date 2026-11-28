import { useMemo } from "react";
import { datedEntries, useUnplaced, type Snapshot } from "~/entities/plan-item/index.ts";

/**
 * The rows of a read, with the to-dos that hang on an event named by it where they stand on a day (`생일 · 선물 고르기`); an event
 * that is gone leaves the to-do with its own title. The to-dos not put on a day yet come with it, for the column beside the day.
 */
export function useNamedEntries(snapshot: Snapshot) {
  const unplaced = useUnplaced();
  const entries = useMemo(
    () =>
      datedEntries(snapshot).map((entry) => {
        const lead =
          entry.parentKey === undefined ? undefined : unplaced.titles?.get(entry.parentKey);
        return lead === undefined ? entry : { ...entry, title: `${lead} · ${entry.title}` };
      }),
    [snapshot, unplaced.titles],
  );
  return { entries, unplaced };
}
