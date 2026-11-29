import { createFileRoute } from "@tanstack/react-router";
import { isLocalDate } from "~/shared/lib/dates.ts";

/**
 * `날짜에 놓기`: the to-dos held (`ids`, in order, and `p`, the key of the plan they hang on, to read the ones already on a
 * day) and the day it shows (`d`, today when it is not a day). Its screen is drawn by the 할 일 tab (`/someday`): the
 * column at the right from 600px, the whole screen under it.
 */
export const Route = createFileRoute("/_app/someday/place")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { ids: string; p?: string; d?: string; from?: string } => {
    const ids = typeof search["ids"] === "string" ? search["ids"] : "";
    const p = typeof search["p"] === "string" && search["p"] !== "" ? search["p"] : undefined;
    const d = typeof search["d"] === "string" && isLocalDate(search["d"]) ? search["d"] : undefined;
    const from =
      typeof search["from"] === "string" && isLocalDate(search["from"])
        ? search["from"]
        : undefined;
    return {
      ids,
      ...(p === undefined ? {} : { p }),
      ...(d === undefined ? {} : { d }),
      ...(from === undefined ? {} : { from }),
    };
  },
});
