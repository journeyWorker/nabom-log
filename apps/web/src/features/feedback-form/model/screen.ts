import { FeedbackScreen } from "@nabom/domain";
import { Schema } from "effect";
import { useRouter, type AnyRouter } from "@tanstack/react-router";
import { useEffect } from "react";

/** What a report names when it was not opened from a screen: the settings, where its entry is. */
const MENU = "/settings";

let before = MENU;

/** The pattern of the screen a report is about: the router's own form of it (`/day/$date`), so no date can be in it. */
export const screenBeforeMenu = (): string => before;

/** The route's pattern of an address, in the contract's form; the settings when the address matches nothing of that form. */
const patternOf = (router: AnyRouter, pathname: string): string => {
  const [, , found] = router.getMatchedRoutes(pathname);
  const pattern = found?.fullPath.replace(/(.)\/$/, "$1") ?? MENU;
  return Schema.is(FeedbackScreen)(pattern) ? pattern : MENU;
};

/** Called by the settings when it opens: the screen it replaced is the one a report is about. */
export const useRememberScreenBeforeMenu = (): void => {
  const router = useRouter();
  useEffect(() => {
    const from = router.state.resolvedLocation?.pathname;
    before =
      from === undefined || from === router.state.location.pathname
        ? MENU
        : patternOf(router, from);
  }, [router]);
};
