import { useDragControls, type DragControls, type PanInfo } from "motion/react";
import { SPRINGS } from "./tokens.ts";
import { useEffect, useRef, type PointerEvent as ReactPointerEvent, type RefObject } from "react";

/** What a drag that starts on it leaves to itself (a column of the time picker that is rolled by the finger). */
export const SHEET_NO_DRAG = "data-sheet-no-drag";

/** A release this far down (a share of the sheet's height) or this fast (px/s) closes the sheet. */
const CLOSE_SHARE = 0.5;
const CLOSE_SPEED = 500;

/**
 * Whether a scroller between `target` and the sheet, the sheet's body or one inside it (the calendar of 날짜 고르기), is
 * scrolled down from its top: a finger drawn down there scrolls it back, not the sheet. It is vaul's `shouldDrag`, which
 * climbs from the target to the drawer and starts no drag under a scroller that is not at its top.
 */
const scrolledUnder = (target: EventTarget | null, sheet: Element): boolean => {
  for (
    let element = target instanceof Element ? target : null;
    element !== null && element !== sheet;
    element = element.parentElement
  )
    if (element.scrollTop > 0) return true;
  return false;
};

export interface SheetDrag {
  readonly drag: "y" | false;
  readonly dragListener: false;
  readonly dragControls: DragControls;
  readonly dragConstraints: { readonly top: 0; readonly bottom: 0 };
  readonly dragElastic: { readonly top: 0; readonly bottom: 1 };
  readonly dragMomentum: false;
  readonly dragTransition: { readonly bounceStiffness: number; readonly bounceDamping: number };
  readonly onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void;
  readonly onDragStart: () => void;
  readonly onDragEnd: (event: PointerEvent, info: PanInfo) => void;
}

/**
 * The drag down that closes a bottom sheet, on `motion`'s drag (`drag="y"`, started by hand with `dragControls`). The
 * sheet follows the finger down one to one and does not go up; let go past half its height or faster than 500px/s it
 * closes (`onClose`, and the sheet's way out goes on from where it is), otherwise it springs back.
 *
 * A drag starts on the handle, or on the body while every scroller under the finger (the body, and one inside it such
 * as a calendar) is at its top: one that is scrolled down is scrolled by the finger, and an element marked
 * `data-sheet-no-drag` keeps its drags. A finger on the body at its top is not decided at once, because the same touch
 * may be a scroll of the body: its first move decides. Down, the move is taken from the browser (`preventDefault` on a
 * `touchmove` that is not passive, the one way that works in iOS Safari and Android Chrome alike) and the sheet is
 * dragged from where the finger came down; up, the body scrolls. A press that ends a drag is not a click on what is
 * under the finger.
 */
export function useSheetDrag({
  panel,
  handle,
  enabled,
  onClose,
}: {
  readonly panel: HTMLElement | null;
  readonly handle: RefObject<HTMLElement | null>;
  readonly enabled: boolean;
  readonly onClose: () => void;
}): SheetDrag {
  const controls = useDragControls();
  /** A finger that came down on the body at its top: its first move says whether it drags the sheet. */
  const waiting = useRef<PointerEvent | undefined>(undefined);
  const dragging = useRef(false);
  const dragged = useRef(false);

  useEffect(() => {
    if (panel === null || !enabled) return undefined;
    const move = (event: TouchEvent): void => {
      if (dragging.current) {
        event.preventDefault();
        return;
      }
      const first = waiting.current;
      const touch = event.touches[0];
      if (first === undefined || touch === undefined) return;
      const down = touch.clientY - first.clientY;
      if (down === 0) return;
      waiting.current = undefined;
      if (down > 0 && !scrolledUnder(first.target, panel)) {
        event.preventDefault();
        controls.start(first);
      }
    };
    const end = (): void => {
      waiting.current = undefined;
    };
    /* a press that ended a drag is not a click */
    const click = (event: MouseEvent): void => {
      if (!dragged.current) return;
      dragged.current = false;
      event.preventDefault();
      event.stopPropagation();
    };
    panel.addEventListener("touchmove", move, { passive: false });
    panel.addEventListener("touchend", end);
    panel.addEventListener("touchcancel", end);
    panel.addEventListener("click", click, { capture: true });
    return () => {
      panel.removeEventListener("touchmove", move);
      panel.removeEventListener("touchend", end);
      panel.removeEventListener("touchcancel", end);
      panel.removeEventListener("click", click, { capture: true });
    };
  }, [panel, enabled, controls]);

  return {
    drag: enabled ? "y" : false,
    dragListener: false,
    dragControls: controls,
    dragConstraints: { top: 0, bottom: 0 },
    dragElastic: { top: 0, bottom: 1 },
    dragMomentum: false,
    /* the spring back of a release that does not close: a press's, which does not bounce */
    dragTransition: {
      bounceStiffness: SPRINGS.press.stiffness,
      bounceDamping: SPRINGS.press.damping,
    },
    onPointerDown: (event) => {
      dragged.current = false;
      if (!enabled || event.button !== 0) return;
      if (event.target instanceof Element && event.target.closest(`[${SHEET_NO_DRAG}]`) !== null)
        return;
      if (scrolledUnder(event.target, event.currentTarget)) return;
      const onHandle =
        event.target instanceof Node && handle.current?.contains(event.target) === true;
      if (event.pointerType === "touch" && !onHandle) {
        waiting.current = event.nativeEvent;
        return;
      }
      controls.start(event);
    },
    onDragStart: () => {
      dragging.current = true;
      dragged.current = true;
    },
    onDragEnd: (_event, info) => {
      dragging.current = false;
      const height = panel?.offsetHeight ?? 0;
      if (info.offset.y > height * CLOSE_SHARE || info.velocity.y > CLOSE_SPEED) onClose();
    },
  };
}
