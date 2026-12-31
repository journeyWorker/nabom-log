import { useCallback, useLayoutEffect, useRef } from "react";

/**
 * How tall what stands over the day's hours and rows was when the scroll was last put where it is (`measure`), and by how
 * much it has grown since (`grew`), so that the scroll can take it off and nothing that is seen moves. `watch` looks at an
 * element until what it returns is called.
 */
export function useKeptHeights(grew: (what: HTMLElement, by: number) => void) {
  const heights = useRef(new WeakMap<HTMLElement, number>());
  /* the observers outlive the render that made them: they tell the latest one */
  const tell = useRef(grew);
  useLayoutEffect(() => {
    tell.current = grew;
  });
  const watch = useCallback((node: HTMLElement): (() => void) | undefined => {
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(() => {
      const before = heights.current.get(node);
      const height = node.offsetHeight;
      heights.current.set(node, height);
      /* hidden and drawn again it is no taller: the scroll is put back by itself */
      if (before !== undefined && before > 0 && height > 0 && before !== height)
        tell.current(node, height - before);
    });
    observer.observe(node, { box: "border-box" });
    return () => observer.disconnect();
  }, []);
  const measure = (nodes: ReadonlyArray<HTMLElement | null>): void => {
    for (const each of nodes) if (each !== null) heights.current.set(each, each.offsetHeight);
  };
  return { watch, measure };
}
