/**
 * Which navigations the router puts a scroll back for (`scrollRestoration` takes a function: the router's own switch for it).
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
}): boolean => location.pathname !== "/calendar";
