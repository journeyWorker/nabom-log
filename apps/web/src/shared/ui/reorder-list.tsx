import { AnimatePresence, Reorder, useDragControls, useReducedMotion } from "motion/react";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "../lib/classes/index.ts";
import { IconArrowDown, IconArrowUp } from "./art/index.ts";
import { IconButton } from "./icon-button.tsx";
import { SPRINGS } from "./motion/tokens.ts";

/** The handle's six dots: what says a row can be carried. Drawn in the ink of quiet words. */
export function GripMark() {
  return (
    <span aria-hidden className="grid grid-cols-2 gap-0.5">
      {Array.from({ length: 6 }, (_, at) => (
        <span key={at} className="size-1 rounded-full bg-current" />
      ))}
    </span>
  );
}

const sameOrder = (a: ReadonlyArray<string>, b: ReadonlyArray<string>): boolean =>
  a.length === b.length && a.every((id, at) => id === b[at]);

interface Labels<T> {
  readonly up: (item: T) => string;
  readonly down: (item: T) => string;
}

function Row<T>({
  id,
  item,
  at,
  count,
  labels,
  className,
  onMove,
  onLift,
  onDrop,
  children,
}: {
  readonly id: string;
  readonly item: T;
  /** Where the row stands, and how many rows there are. */
  readonly at: number;
  readonly count: number;
  readonly labels: Labels<T>;
  readonly className: string | undefined;
  readonly onMove: (by: -1 | 1) => void;
  readonly onLift: () => void;
  readonly onDrop: () => void;
  readonly children: ReactNode;
}) {
  const reduce = useReducedMotion() === true;
  const controls = useDragControls();
  const [lifted, setLifted] = useState(false);
  const row = useRef<HTMLLIElement>(null);
  const first = at === 0;
  const last = at === count - 1;
  /* the button pressed goes away with the move (the row becomes first or last): the focus goes to the one that stays */
  const stays = useRef<"up" | "down" | undefined>(undefined);
  useLayoutEffect(() => {
    const target = stays.current;
    stays.current = undefined;
    if (target !== undefined)
      row.current?.querySelector<HTMLElement>(`[data-move="${target}"]`)?.focus();
  }, [first, last]);
  const move = (by: -1 | 1): void => {
    if (by < 0 && at === 1) stays.current = "down";
    if (by > 0 && at === count - 2) stays.current = "up";
    onMove(by);
  };
  return (
    <Reorder.Item
      ref={row}
      value={id}
      dragListener={false}
      dragControls={controls}
      onDragStart={() => {
        setLifted(true);
        onLift();
      }}
      onDragEnd={() => {
        setLifted(false);
        onDrop();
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
      data-lifted={lifted ? "" : undefined}
      className={cn(
        "relative flex items-center bg-background transition-shadow duration-instant",
        lifted && "z-10 rounded-control bg-card shadow-overlay",
        className,
      )}
    >
      <span
        aria-hidden
        onPointerDown={(event) => controls.start(event)}
        className="flex size-target shrink-0 cursor-grab touch-none items-center justify-center text-muted-foreground active:cursor-grabbing"
      >
        <GripMark />
      </span>
      {children}
      {/* the way of the keyboard and of a reader: out of sight until the focus is in it, then over the row's end */}
      <span className="sr-only flex focus-within:not-sr-only focus-within:absolute focus-within:inset-y-0 focus-within:right-0 focus-within:items-center focus-within:rounded-control focus-within:bg-card focus-within:shadow-overlay">
        {!first && (
          <IconButton
            data-move="up"
            variant="ghost"
            label={labels.up(item)}
            onClick={() => move(-1)}
          >
            <IconArrowUp />
          </IconButton>
        )}
        {!last && (
          <IconButton
            data-move="down"
            variant="ghost"
            label={labels.down(item)}
            onClick={() => move(1)}
          >
            <IconArrowDown />
          </IconButton>
        )}
      </span>
    </Reorder.Item>
  );
}

/**
 * A list the person orders: Avara's `draggable-card-list` (motion) with the handle at the start, in the product's
 * tokens. A row is carried by its handle (44px, the six dots): it lifts a little onto the card face and the others make
 * room as it passes them (`Reorder`); where it is let go is the new order, given once (`onReorder`) and not while it moves.
 * Reorder has no keys, so each row also has 위로 and 아래로 (named for the row: `뿌듯함 위로`), out of sight until Tab
 * reaches them, when they stand over the row's end; the first row has no 위로 and the last no 아래로, and the focus stays
 * on the one that is left when a move takes the other away. While a row is carried, an order that comes in (a write
 * answered, a read again) waits until it is let go; after that the list follows `items`. A row that is taken away folds
 * shut. Reduced motion: the rows change places at once (the app's `MotionConfig`), the carried row still follows the finger.
 */
export function ReorderList<T>({
  items,
  keyOf,
  labels,
  onReorder,
  className,
  rowClassName,
  children,
}: {
  readonly items: ReadonlyArray<T>;
  readonly keyOf: (item: T) => string;
  readonly labels: Labels<T>;
  /** The ids in their new order, once a row is let go somewhere else or moved by a button. A write that answers false
   *  (the device did not keep it) puts the rows back in the order `items` has. */
  readonly onReorder: (ids: ReadonlyArray<string>) => Promise<boolean> | void;
  readonly className?: string;
  readonly rowClassName?: string;
  /** What a row shows between its handle and its end. */
  readonly children: (item: T) => ReactNode;
}) {
  const ids = items.map(keyOf);
  const byId = new Map(items.map((item) => [keyOf(item), item]));
  const [order, setOrder] = useState<ReadonlyArray<string>>(ids);
  const [seen, setSeen] = useState<ReadonlyArray<string>>(ids);
  const [carrying, setCarrying] = useState(false);
  if (!carrying && !sameOrder(seen, ids)) {
    setSeen(ids);
    setOrder(ids);
  }
  const give = (next: ReadonlyArray<string>): void => {
    setOrder(next);
    const kept = onReorder(next);
    if (kept !== undefined)
      void kept.then((ok) => {
        /* the order is read again from `items` on the next draw */
        if (!ok) setSeen([]);
      });
  };
  const drop = (): void => {
    setCarrying(false);
    if (!sameOrder(order, ids)) give(order);
  };
  const move = (index: number, by: -1 | 1): void => {
    const next = [...order];
    const [moved] = next.splice(index, 1);
    if (moved === undefined) return;
    next.splice(index + by, 0, moved);
    give(next);
  };
  return (
    <Reorder.Group
      as="ul"
      axis="y"
      values={order as Array<string>}
      onReorder={(next: Array<string>) => setOrder(next)}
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
              at={index}
              count={order.length}
              labels={labels}
              className={rowClassName}
              onMove={(by) => move(index, by)}
              onLift={() => setCarrying(true)}
              onDrop={drop}
            >
              {children(item)}
            </Row>
          );
        })}
      </AnimatePresence>
    </Reorder.Group>
  );
}
