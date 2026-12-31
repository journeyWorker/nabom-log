import { Reorder, useDragControls, useIsPresent, usePresenceData } from "motion/react";
import {
  useLayoutEffect,
  useRef,
  useState,
  type Ref,
  type RefObject,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { m } from "../i18n/index.ts";
import { cn } from "../lib/classes/index.ts";
import { ESCAPE_RANK, holdSelection, useEscape } from "../lib/window/index.ts";
import { IconArrowDown, IconArrowUp } from "./art/index.ts";
import { IconButton } from "./icon-button.tsx";
import { DURATIONS, EASES, SPRINGS } from "./motion/tokens.ts";
import { useReducedMotion } from "./motion/index.ts";

/** The handle's six dots: what says a row can be carried. Drawn in the ink of quiet words. */
function GripMark() {
  return (
    <span aria-hidden className="grid grid-cols-2 gap-0.5">
      {Array.from({ length: 6 }, (_, at) => (
        <span key={at} className="size-1 rounded-full bg-current" />
      ))}
    </span>
  );
}

/** A point on the screen, in the viewport's pixels. */
export interface ScreenPoint {
  readonly x: number;
  readonly y: number;
}

/**
 * The places outside the list a row can be let go on (D100 F6: the hours and the days beside the someday list). While the
 * carried row is out of the list the list's rows are back in their places and the screen is told where it floats (to draw
 * it under the finger and outline where it would land); let go there, the screen says whether it put it somewhere.
 */
export interface Outside<T> {
  /** The row is out of the list, under this point; `undefined` when it is back in the list or let go. */
  readonly float: (item: T, point: ScreenPoint | undefined) => void;
  /** The row was let go out of the list, here: the screen puts it where that is, or nowhere (the list does not change either way). */
  readonly drop: (item: T, point: ScreenPoint) => void;
}

/** What the rows of one carry share: where the list is on the screen, whether the row is out of it, and where the finger
 *  took the row (from its top, in pixels). */
export interface Carry {
  box: DOMRect | undefined;
  out: boolean;
  from: ReadonlyArray<string>;
  grab: number;
}

/** One row of `ReorderList`: its handle, what it shows, and its 위로 and 아래로; carried by the handle in its list or out of it. */
export function Row<T>({
  id,
  item,
  name,
  fixed,
  canUp,
  canDown,
  className,
  carryRef,
  outside,
  bounds,
  onMove,
  onLift,
  onFollow,
  onDrop,
  onOut,
  children,
  ref,
}: {
  readonly ref?: Ref<HTMLLIElement>;
  readonly id: string;
  readonly item: T;
  readonly name: string;
  /** No handle and no buttons: the row is passed by the others and stays where they leave it. */
  readonly fixed: boolean;
  readonly canUp: boolean;
  readonly canDown: boolean;
  readonly className: string | undefined;
  readonly carryRef: RefObject<Carry>;
  readonly outside: Outside<T> | undefined;
  /** The list: a row that can leave it is held inside it, and only the finger goes out. */
  readonly bounds: RefObject<HTMLUListElement | null>;
  readonly onMove: (by: -1 | 1) => void;
  /** The row was lifted by a finger that took it `grab` pixels under its top. */
  readonly onLift: (grab: number) => void;
  /** The finger carrying the row in its list is at `y` (a move of its own, or the list scrolled under it). */
  readonly onFollow: (y: number) => void;
  /** The row was let go: in its list (an order), out of it (put elsewhere or nowhere, never an order), or called off with
   *  Esc (`back`: it goes back to where it was lifted, and nothing is written). */
  readonly onDrop: (end: "in" | "out" | "back") => void;
  readonly onOut: (out: boolean) => void;
  readonly children: ReactNode;
}) {
  const reduce = useReducedMotion();
  const controls = useDragControls();
  const [lifted, setLifted] = useState(false);
  const [out, setOut] = useState(false);
  const row = useRef<HTMLLIElement>(null);
  const grab = useRef(0);
  /* Esc calls the carry off (C-3 of the design review of 2026.12.02-3), as it lets go of a to-do in hand: the drag is
     stopped where it is, the row goes back to its place and nothing is put or ordered. What Esc takes first is decided
     in the chain (D107): a carried row comes before a to-do in hand and the page beside the list */
  const called = useRef(false);
  useEscape(ESCAPE_RANK.carried, lifted, () => {
    called.current = true;
    controls.stop();
  });
  /* traded with a row the list does not draw (the `rest` of `ReorderList`, which names it to `AnimatePresence`): it leaves
     the flow in the frame it is taken away, and the row that comes in stands in its place, so nothing under the list moves */
  const present = useIsPresent();
  const named = usePresenceData();
  const traded = !present && named === id;
  /* the button pressed goes away with the move (the row becomes first or last): the focus goes to the one that stays */
  const stays = useRef<"up" | "down" | undefined>(undefined);
  useLayoutEffect(() => {
    const pressed = stays.current;
    stays.current = undefined;
    if (pressed === undefined) return;
    const other = pressed === "up" ? "down" : "up";
    (
      row.current?.querySelector<HTMLElement>(`[data-move="${pressed}"]`) ??
      row.current?.querySelector<HTMLElement>(`[data-move="${other}"]`)
    )?.focus();
  }, [canUp, canDown]);
  const move = (by: -1 | 1): void => {
    stays.current = by < 0 ? "up" : "down";
    onMove(by);
  };
  const point = (event: MouseEvent | TouchEvent | PointerEvent): ScreenPoint | undefined => {
    if ("clientX" in event) return { x: event.clientX, y: event.clientY };
    const touch = event.changedTouches[0];
    return touch === undefined ? undefined : { x: touch.clientX, y: touch.clientY };
  };
  return (
    <Reorder.Item
      ref={(element: HTMLLIElement | null) => {
        row.current = element;
        if (typeof ref === "function") return ref(element);
        if (ref != null) ref.current = element;
      }}
      inert={!present}
      aria-hidden={!present || undefined}
      initial={{ opacity: 0 }}
      animate={{
        opacity: out ? 0 : 1,
        transition: {
          duration: out ? DURATIONS.instant : DURATIONS.fast,
          ease: out ? EASES.exit : EASES.enter,
        },
      }}
      value={id}
      dragListener={false}
      dragControls={controls}
      /* the row moves up and down its list only and stays inside it (it never covers what is over or under the list): out of
         it the screen draws it under the finger (fixed, `Outside.float`), so a carry never widens or lengthens what scrolls */
      drag="y"
      dragConstraints={bounds}
      dragElastic={0}
      onDragStart={() => {
        setLifted(true);
        onLift(grab.current);
      }}
      onDrag={(event) => {
        const at = point(event);
        if (at === undefined) return;
        const box = carryRef.current.box;
        if (outside !== undefined && box !== undefined) {
          const away = at.x < box.left || at.x > box.right || at.y < box.top || at.y > box.bottom;
          if (away !== carryRef.current.out) {
            carryRef.current.out = away;
            setOut(away);
            onOut(away);
          }
          outside.float(item, away ? at : undefined);
        }
        if (!carryRef.current.out) onFollow(at.y);
      }}
      onDragEnd={(event) => {
        setLifted(false);
        const wasOut = carryRef.current.out;
        const back = called.current;
        called.current = false;
        carryRef.current.out = false;
        setOut(false);
        const at = point(event);
        if (outside !== undefined && wasOut) {
          outside.float(item, undefined);
          if (at !== undefined && !back) outside.drop(item, at);
        }
        onDrop(back ? "back" : wasOut ? "out" : "in");
      }}
      whileDrag={{ scale: 1.02 }}
      transition={SPRINGS.settle}
      exit={{
        ...(reduce || traded ? {} : { height: 0 }),
        opacity: 0,
        overflow: "hidden",
        transition: { duration: DURATIONS.instant, ease: EASES.exit },
      }}
      data-slot="reorder-row"
      data-name={name}
      data-key={id}
      data-lifted={lifted ? "" : undefined}
      data-out={out ? "" : undefined}
      className={cn(
        "relative flex items-center bg-background transition-shadow duration-instant",
        className,
        lifted && "z-10 rounded-control bg-card shadow-overlay",
      )}
    >
      {fixed ? (
        <span aria-hidden data-slot="row-grip-space" className="size-target shrink-0" />
      ) : (
        <span
          aria-hidden
          data-slot="row-grip"
          /* in a sheet the handle carries the row, not the sheet */
          data-vaul-no-drag=""
          onPointerDown={(event: ReactPointerEvent) => {
            event.stopPropagation();
            holdSelection();
            grab.current =
              event.clientY - (row.current?.getBoundingClientRect().top ?? event.clientY);
            controls.start(event);
          }}
          className="flex size-target shrink-0 cursor-grab touch-none items-center justify-center text-muted-foreground active:cursor-grabbing"
        >
          <GripMark />
        </span>
      )}
      {children}
      {/* the way of the keyboard and of a reader: out of sight until the focus is in it, then over the row's end */}
      {!fixed && (
        <span className="sr-only flex focus-within:not-sr-only focus-within:absolute focus-within:inset-y-0 focus-within:right-0 focus-within:items-center focus-within:rounded-control focus-within:bg-card focus-within:shadow-overlay">
          {canUp && (
            <IconButton
              data-move="up"
              variant="ghost"
              label={m.common_order_up({ name })}
              onClick={() => move(-1)}
            >
              <IconArrowUp />
            </IconButton>
          )}
          {canDown && (
            <IconButton
              data-move="down"
              variant="ghost"
              label={m.common_order_down({ name })}
              onClick={() => move(1)}
            >
              <IconArrowDown />
            </IconButton>
          )}
        </span>
      )}
    </Reorder.Item>
  );
}
