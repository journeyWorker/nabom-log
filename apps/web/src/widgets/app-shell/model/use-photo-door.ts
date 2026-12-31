import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useState } from "react";
import { todayOf, type LocalDate } from "~/shared/lib/dates.ts";
import { askPhotoPlace, openDayAnew } from "~/shared/lib/day-place.ts";
import { useWindowClass } from "~/shared/lib/window/index.ts";
import type { PhotoFailureAt } from "~/shared/outbox/index.ts";

/** The day the screen shows, and whether that is the day itself with its photos on it (a page over it is not). */
interface Shown {
  readonly date: LocalDate;
  readonly itself: boolean;
}

/** The first of the photos to go to: of the day that is seen, else of the latest day that has one. */
export const photoToShow = (
  failures: ReadonlyArray<PhotoFailureAt>,
  seen: LocalDate | undefined,
): PhotoFailureAt | undefined =>
  failures.find((each) => each.date === seen) ??
  failures.find((each) => each.date === failures.at(-1)?.date);

/**
 * The way to the photos that did not get on. The day that is shown is asked to bring the photo into view, and so is the
 * calendar with a day beside it, which turns to that day; from anywhere else the day opens in its own tab, with the
 * screen it was opened from behind it.
 */
export const usePhotoDoor = (failures: ReadonlyArray<PhotoFailureAt>): (() => void) => {
  const navigate = useNavigate();
  const { pathname, chosen } = useRouterState({
    select: ({ location: { pathname, search } }) => ({
      pathname,
      chosen: "d" in search && typeof search.d === "string" ? search.d : undefined,
    }),
    structuralSharing: true,
  });
  const beside = useWindowClass().size === "expanded" && pathname === "/calendar";
  const day = /^\/day(?:\/([^/]+)(\/.*)?)?\/?$/.exec(pathname);
  const shown: Shown | undefined = beside
    ? { date: chosen ?? todayOf(), itself: true }
    : day === null
      ? undefined
      : { date: day[1] ?? todayOf(), itself: day[2] === undefined };
  return () => {
    const photo = photoToShow(failures, shown?.date);
    if (photo === undefined) return;
    const { date, id } = photo;
    const stays = beside || (shown?.itself === true && shown.date === date);
    if (!stays) openDayAnew(date);
    askPhotoPlace({ date, id });
    if (!stays) void navigate({ to: "/day/$date", params: { date } });
  };
};

/**
 * A number that goes up each time a photo fails that had not: a failure that comes while another stands is told again,
 * and one that is only tried again is not.
 */
export const useFailureRound = (failures: ReadonlyArray<PhotoFailureAt>): number => {
  const [state, setState] = useState({ failures, round: 0 });
  if (state.failures !== failures) {
    const known = new Set(state.failures.map((each) => each.id));
    const anew = failures.some((each) => !known.has(each.id));
    setState({ failures, round: state.round + (anew ? 1 : 0) });
  }
  return state.round;
};
