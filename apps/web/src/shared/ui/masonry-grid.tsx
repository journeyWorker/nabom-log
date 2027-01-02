import { useEffectEvent, useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import { cn } from "../lib/classes/index.ts";

/** The grid's row: a cell is as many of these as its height needs, so cells of other heights fit into each other. */
const ROW_PX = 4;
/** The space between two cells, down and across (12px). */
const GAP_PX = 12;

/** The rows a cell of `height` takes, the gap below it included (the grid's own row gap is none). */
const spanOf = (height: number): number => Math.max(1, Math.ceil((height + GAP_PX) / ROW_PX));

function Cell({ children }: { readonly children: ReactNode }) {
  const cell = useRef<HTMLLIElement>(null);
  useLayoutEffect(() => {
    const element = cell.current;
    const inner = element?.firstElementChild;
    if (element === null || inner === null || inner === undefined) return;
    const fit = (): void => {
      element.style.gridRowEnd = `span ${spanOf(inner.getBoundingClientRect().height)}`;
    };
    fit();
    if (typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(fit);
    watch.observe(inner);
    return () => watch.disconnect();
  }, []);
  return (
    <li ref={cell} data-slot="masonry-cell" className="min-w-0">
      <div>{children}</div>
    </li>
  );
}

/**
 * Keeps each cell in the column it was first laid in: a cell that grows moves the ones under it and no other, and none
 * goes over to the next column (D40). The cells are laid anew only when the wall has another number of columns (a phone
 * that is unfolded or turned); one that comes later takes the column the grid gives it, and keeps that.
 */
const useColumns = (
  wall: RefObject<HTMLUListElement | null>,
  ruler: RefObject<HTMLDivElement | null>,
  items: unknown,
): void => {
  const laid = useRef({ width: 0, columns: 0 });
  const settle = useEffectEvent((): void => {
    const element = wall.current;
    // not laid out: there is no column to read
    if (element === null || element.clientWidth === 0) return;
    const cells = [...element.children].filter((cell) => cell instanceof HTMLElement);
    const { width, columns } = laid.current;
    if (width !== element.clientWidth) {
      const kept = cells.map((cell) => cell.style.gridColumnStart);
      /* counted with no cell kept: one kept in a column the wall no longer has would make it one more */
      for (const cell of cells) cell.style.gridColumnStart = "";
      const now = getComputedStyle(element).gridTemplateColumns.split(" ").length;
      if (now === columns)
        for (const [at, cell] of cells.entries()) cell.style.gridColumnStart = kept[at] ?? "";
      laid.current = { width: element.clientWidth, columns: now };
    }
    const { left } = element.getBoundingClientRect();
    const loose = cells
      .filter((cell) => cell.style.gridColumnStart === "")
      .map((cell) => {
        const box = cell.getBoundingClientRect();
        return { cell, column: Math.round((box.left - left) / (box.width + GAP_PX)) + 1 };
      });
    for (const { cell, column } of loose) cell.style.gridColumnStart = String(column);
  });
  /* after the cells' own effects, which say how tall each is */
  useLayoutEffect(() => settle(), [items]);
  /* not the wall itself: its height follows its cells, so an observer of it is told again within the round of theirs,
     which the browser puts off and reports as an error of the page. The ruler has the wall's width and no height. */
  useLayoutEffect(() => {
    if (ruler.current === null || typeof ResizeObserver === "undefined") return undefined;
    const watch = new ResizeObserver(() => settle());
    watch.observe(ruler.current);
    return () => watch.disconnect();
  }, [ruler]);
};

/**
 * Avara's `masonry-grid` (motion) as a list whose cells of other heights fit into each other like a wall of photos,
 * two across, and three where the wall itself is 672px wide or more (a card under 200px cuts its words). Avara's CSS
 * columns flow down each column first, which would read the days out of order: here the cells are placed along the
 * rows, in the order they are given (a reader and Tab meet them in that order too), each spanning the 4px rows its
 * height needs, measured before it is painted and again when it changes, and each in the column it was first given
 * (`useColumns`). Avara's way in on scroll is not taken: the cells are there when the read is (D40).
 */
export function MasonryGrid<T>({
  items,
  keyOf,
  className,
  children,
}: {
  readonly items: ReadonlyArray<T>;
  readonly keyOf: (item: T) => string;
  readonly className?: string;
  readonly children: (item: T) => ReactNode;
}) {
  const wall = useRef<HTMLUListElement>(null);
  const ruler = useRef<HTMLDivElement>(null);
  useColumns(wall, ruler, items);
  return (
    /* the columns follow the room the wall has, not the window: in the 560px column of a wide window it is two across */
    <div className="@container">
      <div ref={ruler} aria-hidden />
      <ul
        ref={wall}
        data-slot="masonry-grid"
        className={cn(
          "grid grid-flow-row-dense grid-cols-2 items-start gap-x-3 @2xl:grid-cols-3",
          className,
        )}
        style={{ gridAutoRows: `${ROW_PX}px`, rowGap: 0 }}
      >
        {items.map((item) => (
          <Cell key={keyOf(item)}>{children(item)}</Cell>
        ))}
      </ul>
    </div>
  );
}
