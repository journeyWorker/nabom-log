import { AnimatePresence, Reorder, useDragControls, useReducedMotion } from "motion/react";
import {
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { m } from "../i18n/index.ts";
import { cn } from "../lib/classes/index.ts";
import { holdSelection } from "../lib/window/index.ts";
import { IconArrowDown, IconArrowUp } from "./art/index.ts";
import { IconButton } from "./icon-button.tsx";
import { SPRINGS } from "./motion/tokens.ts";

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

const sameOrder = (a: ReadonlyArray<string>, b: ReadonlyArray<string>): boolean =>
  a.length === b.length && a.every((id, at) => id === b[at]);

/** What the rows of one carry share: where the list is on the screen and whether the row is out of it. */
interface Carry {
  box: DOMRect | undefined;
  out: boolean;
  from: ReadonlyArray<string>;
}

function Row<T>({
  id,
  item,
  name,
  fixed,
  canUp,
  canDown,
  className,
  carry,
  outside,
  bounds,
  onMove,
  onLift,
  onDrop,
  onOut,
  children,
}: {
  readonly id: string;
  readonly item: T;
  readonly name: string;
  /** No handle and no buttons: the row is passed by the others and stays where they leave it. */
  readonly fixed: boolean;
  readonly canUp: boolean;
  readonly canDown: boolean;
  readonly className: string | undefined;
  readonly carry: RefObject<Carry>;
  readonly outside: Outside<T> | undefined;
  /** The list: a row that can leave it is held inside it, and only the finger goes out. */
  readonly bounds: RefObject<HTMLUListElement | null>;
  readonly onMove: (by: -1 | 1) => void;
  readonly onLift: () => void;
  /** The row was let go: `out` when out of the list (put elsewhere or nowhere, never an order). */
  readonly onDrop: (out: boolean) => void;
  readonly onOut: (out: boolean) => void;
  readonly children: ReactNode;
}) {
  const reduce = useReducedMotion() === true;
  const controls = useDragControls();
  const [lifted, setLifted] = useState(false);
  const [out, setOut] = useState(false);
  const row = useRef<HTMLLIElement>(null);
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
      ref={row}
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
        onLift();
      }}
      onDrag={(event) => {
        if (outside === undefined) return;
        const at = point(event);
        const box = carry.current.box;
        if (at === undefined || box === undefined) return;
        const away = at.x < box.left || at.x > box.right || at.y < box.top || at.y > box.bottom;
        if (away !== carry.current.out) {
          carry.current.out = away;
          setOut(away);
          onOut(away);
        }
        outside.float(item, away ? at : undefined);
      }}
      onDragEnd={(event) => {
        setLifted(false);
        const wasOut = carry.current.out;
        carry.current.out = false;
        setOut(false);
        const at = point(event);
        if (outside !== undefined && wasOut) {
          outside.float(item, undefined);
          if (at !== undefined) outside.drop(item, at);
        }
        onDrop(wasOut);
      }}
      whileDrag={{ scale: 1.02 }}
      transition={SPRINGS.settle}
      exit={{
        height: 0,
        opacity: 0,
        overflow: "hidden",
        transition: { duration: reduce ? 0 : 0.1, ease: "easeIn" },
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
        /* out of the list the screen draws the row under the finger: here it is not seen */
        out && "opacity-0",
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

/**
 * A list the person orders (D100): Avara's `draggable-card-list` (motion) with the handle at the start, in the product's
 * tokens, the one part every list of rows a person wrote uses. A row is carried by its handle (44px, the six dots, at every
 * width): it lifts a little onto the card face and the others make room as it passes them (`Reorder`); where it is let go is
 * the new order, given once (`onReorder`) and not while it moves. Reorder has no keys of its own here, so each row also has
 * 위로 and 아래로 (named for the row: `장보기 위로`), out of sight until Tab reaches them, when they stand over the row's end;
 * a row with no way up has no 위로, and the focus stays on the one that is left when a move takes the other away. A `fixed`
 * row (a red day of the days coming) has no handle and no buttons: the others pass it, and it stays where they leave it.
 * While a row is carried, an order that comes in (a write answered, a read again) waits until it is let go; after that the
 * list follows `items`. A row that is taken away folds shut. Reduced motion: the rows change places at once (the app's
 * `MotionConfig`), the carried row still follows the finger.
 *
 * With `outside`, a carried row can leave the list: the rows go back to their places, and where it is let go is the
 * screen's to say (the hours, a day). One carry has one result: an order, or a place outside, or nothing.
 */
export function ReorderList<T>({
  items,
  keyOf,
  nameOf,
  fixed,
  outside,
  onReorder,
  slot,
  className,
  rowClassName,
  children,
}: {
  readonly items: ReadonlyArray<T>;
  readonly keyOf: (item: T) => string;
  /** What the row is called, for its 위로 and 아래로. */
  readonly nameOf: (item: T) => string;
  /** A row that is not carried and has no buttons (a red day). */
  readonly fixed?: (item: T) => boolean;
  readonly outside?: Outside<T>;
  /** The ids in their new order, once a row is let go somewhere else or moved by a button. A write that answers false
   *  (the device did not keep it) puts the rows back in the order `items` has. */
  readonly onReorder: (ids: ReadonlyArray<string>) => Promise<boolean> | void;
  /** The list's `data-slot`, what a screen and its tests find it by. */
  readonly slot?: string;
  readonly className?: string;
  /** The face of each row: one for all, or one for each (a row that is held is marked). */
  readonly rowClassName?: string | ((item: T) => string);
  /** What a row shows between its handle and its end. */
  readonly children: (item: T) => ReactNode;
}) {
  const ids = items.map(keyOf);
  const byId = new Map(items.map((item) => [keyOf(item), item]));
  const [order, setOrder] = useState<ReadonlyArray<string>>(ids);
  const [seen, setSeen] = useState<ReadonlyArray<string>>(ids);
  const [carrying, setCarrying] = useState(false);
  const group = useRef<HTMLUListElement>(null);
  const carry = useRef<Carry>({ box: undefined, out: false, from: ids });
  if (!carrying && !sameOrder(seen, ids)) {
    setSeen(ids);
    setOrder(ids);
  }
  const isFixed = (id: string): boolean => {
    const item = byId.get(id);
    return item !== undefined && fixed?.(item) === true;
  };
  const give = (next: ReadonlyArray<string>): void => {
    setOrder(next);
    const kept = onReorder(next);
    if (kept !== undefined)
      void kept.then((ok) => {
        /* the order is read again from `items` on the next draw */
        if (!ok) setSeen([]);
      });
  };
  const lift = (): void => {
    carry.current = { box: group.current?.getBoundingClientRect(), out: false, from: order };
    setCarrying(true);
  };
  /* the order is given only when the row was let go in the list somewhere else than it was lifted: a read that landed while it
     was carried (`ids` changed under it) is no move of the person's, and a row let go out of the list is put elsewhere or nowhere */
  const drop = (out: boolean): void => {
    setCarrying(false);
    if (out || sameOrder(order, carry.current.from)) return;
    /* the rows a read brought or took while it was carried: the new ones after the rest, the gone ones out */
    give([...order.filter((id) => ids.includes(id)), ...ids.filter((id) => !order.includes(id))]);
  };
  /* a row moved by a button trades places with the next row that is carried, the fixed rows between them staying where they
     are; with no carried row that way it trades with the fixed row next to it, which gives way as it does to a finger */
  const stepOf = (index: number, by: -1 | 1): number | undefined => {
    if (isFixed(order[index] ?? "")) return undefined;
    for (let at = index + by; at >= 0 && at < order.length; at += by)
      if (!isFixed(order[at] ?? "")) return at;
    const next = index + by;
    return next >= 0 && next < order.length ? next : undefined;
  };
  /* what a reader is told after a move by a button (`물 마시기, 12개 중 4번째`), and the row moved, to keep it in sight */
  const [said, setSaid] = useState("");
  const followed = useRef<string | undefined>(undefined);
  useLayoutEffect(() => {
    const id = followed.current;
    followed.current = undefined;
    if (id === undefined) return;
    group.current
      ?.querySelector<HTMLElement>(`[data-key="${CSS.escape(id)}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [order]);
  const move = (index: number, by: -1 | 1): void => {
    const to = stepOf(index, by);
    if (to === undefined) return;
    const moved = order[index];
    const other = order[to];
    if (moved === undefined || other === undefined) return;
    const next = [...order];
    next[index] = other;
    next[to] = moved;
    const item = byId.get(moved);
    if (item !== undefined)
      setSaid(m.common_order_moved({ name: nameOf(item), at: to + 1, count: next.length }));
    followed.current = moved;
    give(next);
  };
  return (
    <>
      <Reorder.Group
        ref={group}
        as="ul"
        axis="y"
        values={order as Array<string>}
        onReorder={(next: Array<string>) => {
          /* out of the list the row is no row of it: the others stay where they were */
          if (!carry.current.out) setOrder(next);
        }}
        data-slot={slot}
        className={cn("flex flex-col", className)}
      >
        <AnimatePresence initial={false}>
          {order.map((id, index) => {
            const item = byId.get(id);
            if (item === undefined) return null;
            return (
              <Row
                key={id}
                id={id}
                item={item}
                name={nameOf(item)}
                /* a row alone has nowhere to go in its list: no handle, unless it can be carried out of the list */
                fixed={isFixed(id) || (order.length < 2 && outside === undefined)}
                canUp={stepOf(index, -1) !== undefined}
                canDown={stepOf(index, 1) !== undefined}
                className={typeof rowClassName === "function" ? rowClassName(item) : rowClassName}
                carry={carry}
                outside={outside}
                bounds={group}
                onMove={(by) => move(index, by)}
                onLift={lift}
                onDrop={drop}
                onOut={(away) => {
                  if (away) setOrder(carry.current.from);
                }}
              >
                {children(item)}
              </Row>
            );
          })}
        </AnimatePresence>
      </Reorder.Group>
      <div aria-live="polite" className="sr-only">
        {said}
      </div>
    </>
  );
}
