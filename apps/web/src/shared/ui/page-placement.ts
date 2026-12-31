/** Where a page stands from 600px: a dialog over the scrim, a column beside the screen's own page, or the whole window. */
export type Placement = "screen" | "side" | "window";

/**
 * What each placement draws differently: the element of the page, the mark of a scrim, the classes of the layer and of
 * the page, and what a page with a foot takes besides.
 */
export const PLACEMENTS = {
  screen: {
    element: "main",
    scrim: "",
    surface:
      "two:flex two:items-center two:justify-center two:overflow-hidden two:bg-stage-overlay",
    page: "two:max-h-[80dvh] two:overflow-y-auto two:rounded-sheet two:bg-background two:shadow-xl two:ring-1 two:ring-modal-edge",
    footed: "two:min-h-0",
  },
  side: {
    element: "div",
    scrim: undefined,
    surface:
      "two:static two:z-auto two:flex two:h-auto two:flex-1 two:flex-col two:overflow-x-clip two:overflow-y-visible two:bg-transparent",
    page: "two:flex-1",
    footed: "two:min-h-0",
  },
  window: { element: "main", scrim: undefined, surface: "", page: "", footed: "" },
} as const satisfies Record<Placement, unknown>;
