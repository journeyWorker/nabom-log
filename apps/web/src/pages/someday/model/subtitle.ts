import { categoryName } from "~/entities/plan-item/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { formatShort } from "~/shared/lib/dates.ts";
import type { SomedayItem } from "./use-someday-items.ts";

/** What a plan waiting in 언젠가 is, in quiet letters: its category, and the day it was put off from when it came from one. */
export const subtitleOf = (item: SomedayItem): string => {
  const category = categoryName(item.category);
  return item.from === undefined
    ? category
    : m.someday_sub({ category, from: m.someday_from({ date: formatShort(item.from) }) });
};
