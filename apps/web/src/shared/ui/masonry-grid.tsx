import { useLayoutEffect, useRef, type ReactNode } from "react";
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
 * Avara's `masonry-grid` (motion) as a list whose cells of other heights fit into each other like a wall of photos,
 * two across, and three where the wall itself is 672px wide or more (a card under 200px cuts its words). Avara's CSS
 * columns flow down each column first, which would read the days out of order: here the cells are placed along the
 * rows, in the order they are given (a reader and Tab meet them in that order too), each spanning the 4px rows its
 * height needs, measured before it is painted and again when it changes. Avara's way in on scroll is not taken: the
 * cells are there when the read is (D40).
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
  return (
    /* the columns follow the room the wall has, not the window: in the 560px column of a wide window it is two across */
    <div className="@container">
      <ul
        data-slot="masonry-grid"
        className={cn("grid grid-cols-2 items-start gap-x-3 @2xl:grid-cols-3", className)}
        style={{ gridAutoRows: `${ROW_PX}px`, rowGap: 0 }}
      >
        {items.map((item) => (
          <Cell key={keyOf(item)}>{children(item)}</Cell>
        ))}
      </ul>
    </div>
  );
}
