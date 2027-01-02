import { steppedOverLayers } from "~/shared/lib/history/index.ts";

/**
 * Which navigations the router puts a scroll back for (`scrollRestoration` takes a function: the router's own switch for it).
 *
 * A layer over a screen that closes is no navigation (`steppedOverLayers`): the page stays where it is. Put back where it
 * stood as the layer opened, it moved the rows under the person by whatever had opened above them meanwhile (the reason a
 * logout was refused, D40), and went to its top when nothing had been kept of that place.
 *
 * The calendar tab is left out. Its months are one scroll inside an element whose tile is the height of the window, so the
 * position the router kept (by the element's place in the page, from the address before or from the page before a refresh)
 * is under another tile or another address, and what it puts back is a month the person never scrolled to. The calendar
 * stands on the month of its address by itself. Every other screen is put back as the router does.
 */
export const restoresScroll = ({
  location,
}: {
  readonly location: { readonly pathname: string };
}): boolean => location.pathname !== "/calendar" && !steppedOverLayers();
