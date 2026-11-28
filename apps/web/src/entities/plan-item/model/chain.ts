import type { LocalDate } from "~/shared/lib/dates.ts";
import type { Placement } from "~/shared/api/index.ts";
import type { Entry } from "./entry.ts";
import type { Snapshot } from "./snapshot.ts";

export interface ChainEnd {
  readonly placement: Placement;
  readonly outcome: "open" | "done";
}

/** The last plan of a postponement chain that began at this row, or nothing when the row was not postponed. */
export const chainEndOf = (snapshot: Snapshot, entry: Entry): ChainEnd | undefined => {
  if (entry.state !== "postponed") return undefined;
  let current = snapshot.items.find((item) => item.movedFrom?.id === entry.key);
  while (current !== undefined) {
    const next = snapshot.items.find((item) => item.movedFrom?.id === current?.id);
    if (next === undefined) return { placement: current.placement, outcome: current.outcome };
    current = next;
  }
  return undefined;
};

/** The day a done chain ended on, for "…에 이미 해낸 일이라 미룸을 취소할 수 없어요". */
export const endDay = (end: ChainEnd): LocalDate | undefined =>
  end.placement.kind === "date" ? end.placement.on : undefined;
