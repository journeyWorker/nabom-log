import { AnimatePresence, Reorder } from "motion/react";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { m } from "../i18n/index.ts";
import { cn } from "../lib/classes/index.ts";
import { Row, type Carry, type Outside } from "./reorder-row.tsx";

const sameOrder = (a: ReadonlyArray<string>, b: ReadonlyArray<string>): boolean =>
  a.length === b.length && a.every((id, at) => id === b[at]);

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
 *
 * With `rest`, the list is the first rows of a longer one (a card that shows three): the last row drawn has 아래로 too, and
 * it trades with the first of the rest, which comes into the list as the row goes out of it; a reader is told its place in
 * the whole, and the focus goes to the 아래로 of the row that came in (a `fixed` one has none: to the row's own press).
 */
export function ReorderList<T>({
  items,
  keyOf,
  nameOf,
  fixed,
  outside,
  onReorder,
  rest = [],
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
  /** The ids in their new order, once a row is let go somewhere else or moved by a button, `rest` after them. A write
   *  that answers false (the device did not keep it) puts the rows back in the order `items` has. */
  readonly onReorder: (ids: ReadonlyArray<string>) => Promise<boolean> | void;
  /** The ids of the rows that follow the ones drawn, in order: in the list, not drawn here. */
  readonly rest?: ReadonlyArray<string>;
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
  /* the row last traded out of the list with the first of `rest`: it leaves at once, not folding shut (`Row`) */
  const [traded, setTraded] = useState<string | undefined>(undefined);
  const group = useRef<HTMLUListElement>(null);
  const carry = useRef<Carry>({ box: undefined, out: false, from: ids, grab: 0 });
  /* what a reader is told after a move by a button (`물 마시기, 12개 중 4번째`), and the row to keep in sight: the row
     moved, or the one that came into the list when it went out, whose 아래로 then has the focus. A row that comes in is
     drawn once `items` brings it: it is followed until then */
  const [said, setSaid] = useState("");
  const followed = useRef<{ readonly id: string; readonly focus: boolean } | undefined>(undefined);
  if (!carrying && !sameOrder(seen, ids)) {
    setSeen(ids);
    setOrder(ids);
    if (traded !== undefined && ids.includes(traded)) setTraded(undefined);
  }
  const isFixed = (id: string): boolean => {
    const item = byId.get(id);
    return item !== undefined && fixed?.(item) === true;
  };
  /* the order given; drawn at once, or, when a row comes into the list from `rest`, once `items` brings it, so the row
     going out and the one coming in change places in one frame */
  const give = (
    next: ReadonlyArray<string>,
    after: ReadonlyArray<string> = rest,
    draw = true,
  ): void => {
    if (draw) setOrder(next);
    const kept = onReorder([...next, ...after]);
    if (kept !== undefined)
      void kept.then((ok) => {
        /* the order is read again from `items` on the next draw */
        if (ok) return;
        followed.current = undefined;
        setSeen([]);
      });
  };
  const lift = (grab: number): void => {
    carry.current = { box: group.current?.getBoundingClientRect(), out: false, from: order, grab };
    setCarrying(true);
  };
  /* The one way a carried row changes places. Reorder moves a carried row past the next one only while the pointer moves, which way its velocity says: a finger held
     still at the edge of a list that scrolls under it (by itself at the edge, or by another finger) has none, and the rows
     under it would make no room, so the row would be let go where it was lifted, out of sight. At each frame of the carry
     (the finger moved, or the list scrolled under it) the row takes the place its box under the finger has reached, by
     Reorder's own rule: past the next row once its edge is past that row's middle. Where the rows stand is read from the
     page (`offsetTop`, which their sliding into place does not move), so each frame reads the order the page holds. */
  const follow = (id: string, y: number): void => {
    const list = group.current;
    if (list === null) return;
    const drawn = new Map<string, HTMLElement>();
    for (const child of list.children)
      if (child instanceof HTMLElement && child.dataset.key !== undefined)
        drawn.set(child.dataset.key, child);
    const rows = order.flatMap((key) => {
      const element = drawn.get(key);
      return element === undefined ? [] : [{ key, element }];
    });
    const at = rows.findIndex((each) => each.key === id);
    const carried = rows[at];
    if (carried === undefined) return;
    const origin = list.getBoundingClientRect().top + list.clientTop;
    const middles = rows.map(
      ({ element }) => origin + element.offsetTop + element.offsetHeight / 2,
    );
    const top = y - carry.current.grab;
    const bottom = top + carried.element.offsetHeight;
    let to = at;
    while (bottom > (middles[to + 1] ?? Infinity)) to += 1;
    if (to === at) while (top < (middles[to - 1] ?? -Infinity)) to -= 1;
    const passed = rows[to]?.key;
    if (to === at || passed === undefined) return;
    const next = order.filter((key) => key !== id);
    next.splice(next.indexOf(passed) + (to > at ? 1 : 0), 0, id);
    setOrder(next);
  };
  /* the order is given only when the row was let go in the list somewhere else than it was lifted: a read that landed while it
     was carried (`ids` changed under it) is no move of the person's, and a row let go out of the list is put elsewhere or nowhere.
     A carry called off with Esc gives the rows back the places they had when it was lifted */
  const drop = (end: "in" | "out" | "back"): void => {
    setCarrying(false);
    if (end === "back") {
      setOrder(carry.current.from);
      return;
    }
    if (end === "out" || sameOrder(order, carry.current.from)) return;
    /* the rows a read brought or took while it was carried: the new ones after the rest, the gone ones out */
    give([...order.filter((id) => ids.includes(id)), ...ids.filter((id) => !order.includes(id))]);
  };
  /* a row moved by a button goes one place, trading with the row next to it, a fixed one too, which gives way to it as it
     does to a finger; a fixed row has no buttons. The last row drawn trades with the first of `rest` */
  const stepOf = (index: number, by: -1 | 1): number | undefined => {
    const next = index + by;
    const end = order.length + (rest.length > 0 ? 1 : 0);
    return isFixed(order[index] ?? "") || next < 0 || next >= end ? undefined : next;
  };
  useLayoutEffect(() => {
    const wanted = followed.current;
    if (wanted === undefined) return;
    const row = group.current?.querySelector<HTMLElement>(`[data-key="${CSS.escape(wanted.id)}"]`);
    if (row == null) return;
    followed.current = undefined;
    row.scrollIntoView({ block: "nearest" });
    if (wanted.focus)
      (
        row.querySelector<HTMLElement>('[data-move="down"]') ??
        row.querySelector<HTMLElement>('[data-move="up"]') ??
        row.querySelector<HTMLElement>("button")
      )?.focus();
  }, [order]);
  const move = (index: number, by: -1 | 1): void => {
    const to = stepOf(index, by);
    if (to === undefined) return;
    const moved = order[index];
    const out = to === order.length;
    const other = out ? rest[0] : order[to];
    if (moved === undefined || other === undefined) return;
    const next = [...order];
    next[index] = other;
    if (!out) next[to] = moved;
    const after = out ? [moved, ...rest.slice(1)] : rest;
    const item = byId.get(moved);
    if (item !== undefined)
      setSaid(
        m.common_order_moved({
          name: nameOf(item),
          at: to + 1,
          count: next.length + after.length,
        }),
      );
    followed.current = out ? { id: other, focus: true } : { id: moved, focus: false };
    if (out) setTraded(moved);
    give(next, after, !out);
  };
  return (
    <>
      <Reorder.Group
        ref={group}
        as="ul"
        axis="y"
        values={order as Array<string>}
        /* where a carried row goes is `follow`'s alone (its own rule, at every frame of the carry): Reorder's own, which
           moves it only while the pointer moves, is not a second say over the same order */
        onReorder={() => undefined}
        data-slot={slot}
        /* `relative`: the rows' `offsetTop` is from the list's top, where `follow` reads them */
        className={cn("relative flex flex-col", className)}
      >
        <AnimatePresence initial={false} custom={traded} mode="popLayout">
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
                carryRef={carry}
                outside={outside}
                bounds={group}
                onMove={(by) => move(index, by)}
                onFollow={(y) => follow(id, y)}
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
