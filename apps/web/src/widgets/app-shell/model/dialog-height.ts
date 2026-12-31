import { Duration, Result, Schema } from "effect";
import { useEffect, useLayoutEffect, type RefObject } from "react";
import { afterDelay, encodeJsonSync } from "~/shared/runtime/index.ts";
import { DURATIONS, EASING } from "~/shared/ui/motion/index.ts";

/**
 * How tall each tab dialog last stood on this device, by its address (D144). The app's open frame draws the dialog of
 * that address that tall (`PendingFrame`), so the screen comes into a dialog of its own height and its foot does not
 * jump when it comes (J119-1 of the design review of #118/#119). It is the device's layout, no one's data: a key of the
 * device, kept across sign-outs (`personalKey` is for what a person wrote).
 */
const KEY = "nabom.dialog-heights.v1";

/** How long a dialog's height has to stay the same before it is kept: what is read has come in, and an opening has ended. */
const SETTLE = Duration.millis(500);

/** The address without its last `/`: `/settings/` and `/settings` are one dialog. */
const pathOf = (pathname: string): string =>
  pathname.length > 1 ? pathname.replace(/\/$/, "") : pathname;

/** The heights kept, by address: whole pixels. */
const decodeHeights = Schema.decodeUnknownResult(
  Schema.fromJsonString(Schema.Record(Schema.String, Schema.Finite)),
);

const kept = (): Readonly<Record<string, number>> => {
  let raw: string | null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    // failure-policy: a device that keeps nothing has seen no dialog
    return {};
  }
  if (raw === null) return {};
  const decoded = decodeHeights(raw);
  // a key that holds something else is read as no dialog seen; the next height kept writes it anew
  return Result.isSuccess(decoded) ? decoded.success : {};
};

/** The height (px) the dialog of `pathname` last settled at on this device; `undefined` for one it has not shown. */
export const lastDialogHeight = (pathname: string): number | undefined => {
  const height = kept()[pathOf(pathname)];
  return height !== undefined && height > 0 ? height : undefined;
};

const keepDialogHeight = (pathname: string, height: number): void => {
  const heights = kept();
  const path = pathOf(pathname);
  const px = Math.round(height);
  if (heights[path] === px) return;
  try {
    localStorage.setItem(KEY, encodeJsonSync({ ...heights, [path]: px }));
  } catch {
    // failure-policy: the next open draws the dialog at its floor and grows it, as on a first visit
  }
};

/**
 * The tab dialog's height through the open: the screen's dialog stands where the open frame's stood (D144) and goes from
 * the frame's height (`from`; `undefined` when no frame's dialog stood) to its own over 200ms (`duration-base`,
 * `ease-enter`); with reduced motion it is its own height at once. The frame drew the height this dialog last had here,
 * so one seen before does not move; one never seen grows from the frame's floor. Only its foot moves: its top and its
 * title stay (D144; D40: a place whose size is not known opens rather than jumps). The height the dialog then settles
 * at is kept for the next open.
 */
export function useDialogHeight(
  active: boolean,
  pathname: string,
  panel: RefObject<HTMLElement | null>,
  from: number | undefined,
): void {
  useLayoutEffect(() => {
    const element = panel.current;
    if (from === undefined || element === null) return undefined;
    const to = element.getBoundingClientRect().height;
    if (Math.abs(to - from) < 1 || matchMedia("(prefers-reduced-motion: reduce)").matches)
      return undefined;
    /* Web Animations, not a transition of the style: a change of the page's own variables as the app opens (the room of
       the tabs) would cancel a transition, and its end would never come */
    const opening = element.animate(
      [
        { height: `${from}px`, overflowY: "hidden" },
        { height: `${to}px`, overflowY: "hidden" },
      ],
      { duration: DURATIONS.base * 1000, easing: EASING.enter },
    );
    return () => opening.cancel();
  }, [from, panel]);

  useEffect(() => {
    const element = panel.current;
    if (!active || element === null || typeof ResizeObserver === "undefined") return undefined;
    let stop: (() => void) | undefined;
    const watch = new ResizeObserver(() => {
      stop?.();
      stop = afterDelay(SETTLE, () =>
        keepDialogHeight(pathname, element.getBoundingClientRect().height),
      );
    });
    watch.observe(element);
    return () => {
      watch.disconnect();
      stop?.();
    };
  }, [active, pathname, panel]);
}
