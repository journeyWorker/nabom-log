/** A rectangle in the window's own px: what an element's `getBoundingClientRect()` says. */
export interface Box {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

export interface Placement {
  /** The small window's left edge. */
  readonly left: number;
  /** Its top edge when it hangs from the top, or its distance from the window's foot when it stands on it. */
  readonly top: number | undefined;
  readonly bottom: number | undefined;
  /** How tall it may be: what is left of the window on that side of the edge. */
  readonly maxHeight: number;
}

/** The distance a small window keeps from what opened it and from the window's edge. */
const GAP = 12;
const EDGE = 24;

/**
 * Where the small window of a sheet stands in a wide window (docs/design/service-v3/07-responsive.md 2.3): beside the
 * thing that was pressed, not over it: to its right when there is room, else to its left, else in the middle; and from
 * the pressed thing's top down when it is in the upper half of the window, from its bottom up when it is in the lower.
 * The window never leaves the window's edge by less than 24px. Nothing pressed (`undefined`, or a thing with no size)
 * puts it in the middle, standing on the foot.
 */
export function placeBeside(
  anchor: Box | undefined,
  view: { readonly width: number; readonly height: number },
  width: number,
): Placement {
  const middle = Math.max(EDGE, (view.width - width) / 2);
  if (anchor === undefined || (anchor.right <= anchor.left && anchor.bottom <= anchor.top))
    return { left: middle, top: undefined, bottom: EDGE, maxHeight: view.height - EDGE * 2 };
  const right = anchor.right + GAP;
  const left = anchor.left - GAP - width;
  const across = right + width <= view.width - EDGE ? right : left >= EDGE ? left : middle;
  const upper = (anchor.top + anchor.bottom) / 2 <= view.height / 2;
  if (upper) {
    const top = Math.max(EDGE, anchor.top);
    return { left: across, top, bottom: undefined, maxHeight: view.height - top - EDGE };
  }
  const bottom = Math.max(EDGE, view.height - anchor.bottom);
  return { left: across, top: undefined, bottom, maxHeight: view.height - bottom - EDGE };
}
