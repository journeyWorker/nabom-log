import { Duration } from "effect";
import { useEffectEvent, useLayoutEffect, useRef, type RefObject } from "react";
import { m } from "~/shared/i18n/index.ts";
import { afterDelay } from "~/shared/runtime/index.ts";
import { DURATIONS, moveScroll, useReducedMotion } from "~/shared/ui/motion/index.ts";

/** Where what stands in the page is seen: under the app bar and over the tab bar. */
export const sightOf = (element: Element): { readonly top: number; readonly bottom: number } => {
  const head = element.closest("main")?.querySelector('[data-slot="app-bar"]');
  /* beside a wide screen the tabs cover nothing of its foot */
  const tabs = document.querySelector(
    `nav[aria-label="${m.common_tab_bar()}"]:not([data-side-nav])`,
  );
  return {
    top: head?.getBoundingClientRect().bottom ?? 0,
    bottom: tabs?.getBoundingClientRect().top ?? window.innerHeight,
  };
};

/** What a person scrolls the page with: it ends a move that is on its way. */
const HANDS = ["wheel", "touchstart", "pointerdown", "keydown"] as const;

/**
 * A card that is given its pile during a visit (`pile` turns true: photos were picked on a card of words) is seen whole
 * once its room (`card-room`) is made. The page goes with the room as it opens, by as little as shows
 * the card, and not at all when it is seen already; a card taller than what is seen has its top under the app bar. It
 * goes this once: nothing that comes of the photos later moves the page.
 *
 * While the room opens the browser does not put the scroll right for what grew (scroll anchoring): it would keep what is
 * under the pile in its place, and push the pile out at the top. At any other time it does (D40). It is off from before
 * the first layout with the pile in the page: the status cell has gone up from the foot of the card, and a browser that
 * holds on to it (it can be the first thing seen of a card half behind the app bar) scrolls after it there and then.
 * `data-opens` is on the room as long, for what is drawn otherwise meanwhile.
 */
export const useCardRoom = (card: RefObject<HTMLElement | null>, pile: boolean): void => {
  const reduce = useReducedMotion();
  const had = useRef(pile);
  const make = useEffectEvent((): (() => void) | undefined => {
    const opening = card.current?.querySelector<HTMLElement>("[data-slot=card-room]");
    const content = opening?.firstElementChild?.firstElementChild;
    if (card.current === null || opening == null || content == null) return undefined;
    /* the page is what scrolls; off before anything here is measured, which lays it out */
    const page = document.documentElement;
    page.style.overflowAnchor = "none";
    const sight = sightOf(card.current);
    const { top, bottom } = card.current.getBoundingClientRect();
    const grows = content.getBoundingClientRect().height - opening.getBoundingClientRect().height;
    const foot = bottom + grows;
    const by =
      top < sight.top || foot - top > sight.bottom - sight.top
        ? top - sight.top
        : Math.max(0, Math.ceil(foot - sight.bottom));

    opening.dataset["opens"] = "";
    const hands = new AbortController();
    const end = (): void => {
      hands.abort();
      delete opening.dataset["opens"];
      page.style.overflowAnchor = "";
    };
    let stop = moveScroll(page, page.scrollTop + by, !reduce, { stood: end, gaveUp: end });
    /* the page is the person's from here on, and the room goes on opening */
    const letGo = (): void => {
      stop();
      hands.abort();
      stop = afterDelay(Duration.seconds(DURATIONS.base), end);
    };
    for (const hand of HANDS)
      window.addEventListener(hand, letGo, { passive: true, signal: hands.signal });
    return () => {
      stop();
      end();
    };
  });
  useLayoutEffect(() => {
    if (!pile || had.current) return undefined;
    had.current = true;
    return make();
  }, [pile]);
};
