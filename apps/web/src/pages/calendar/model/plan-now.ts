import type { TimeBlock } from "~/entities/plan-item/index.ts";

/** The plan today is at: the one going on, or the next one at a time. */
export interface PlanNow {
  readonly kind: "now" | "next";
  readonly title: string;
}

/**
 * What today is at, of its plans at a time that are still to do: the one that began last of those going on at `now`, else
 * the first that is to begin; nothing once no such plan is left. The blocks and `now` are minutes of the axis, counted from
 * the hour the day begins at (D65, D75), so a plan before dawn is the end of the day. The list keeps the person's own order
 * (D100), so what is going on may be far down in it: the date line says it.
 */
export const planNow = (blocks: ReadonlyArray<TimeBlock>, now: number): PlanNow | undefined => {
  let going: TimeBlock | undefined;
  let next: TimeBlock | undefined;
  for (const block of blocks) {
    if (block.entry.state !== "open") continue;
    if (block.start > now) {
      if (next === undefined || block.start < next.start) next = block;
    } else if (now < block.end && (going === undefined || block.start >= going.start))
      going = block;
  }
  if (going !== undefined) return { kind: "now", title: going.entry.title };
  return next === undefined ? undefined : { kind: "next", title: next.entry.title };
};
