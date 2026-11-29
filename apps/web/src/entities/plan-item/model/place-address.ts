import type { NavigateOptions } from "@tanstack/react-router";
import type { LocalDate } from "~/shared/lib/dates.ts";

/**
 * The address of the place screen (`날짜에 놓기`), holding the to-dos `ids` in order: the one way every `날짜에 놓기`,
 * `따로 놓기`, `하나씩 놓기` and a rain notice's `옮기기` goes to it. `parent` is the key of the plan the to-dos hang on (a
 * to-do already on a day is read by it), `day` the day it opens on (the first of the month shown, today when left out), `from`
 * the day the plans held stand on when they are appointments (a rain notice's `옮기기`): they are carried to the day put, and
 * leave their `→ 날짜` where they were.
 * The address carries what is held, so the screen opens again from a reload and from a link, and the same through a fold.
 */
export const placeAddress = (
  ids: ReadonlyArray<string>,
  options: { readonly parent?: string; readonly day?: LocalDate; readonly from?: LocalDate } = {},
): NavigateOptions => ({
  to: "/someday/place",
  search: {
    ids: ids.join(","),
    ...(options.parent === undefined ? {} : { p: options.parent }),
    ...(options.day === undefined ? {} : { d: options.day }),
    ...(options.from === undefined ? {} : { from: options.from }),
  },
});
