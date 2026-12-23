import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from "react";

/** How wide the fade is at an end that has more behind it, unless the row says another. */
const FADE = 24;

/**
 * Which ends of a row that scrolls sideways have more behind them, and the mask that fades those ends: a row that holds
 * more than it shows says so at its edge, and a row that fits has no fade. The mask is a style and takes no room, so the
 * row is as tall and as wide with it as without. A row with little room says a narrower `fade`.
 */
export function useScrollEdges<E extends HTMLElement>(
  watched: unknown,
  fade: number = FADE,
): {
  readonly ref: RefObject<E | null>;
  readonly onScroll: () => void;
  readonly style: CSSProperties | undefined;
} {
  const ref = useRef<E>(null);
  const [edges, setEdges] = useState({ before: false, after: false });
  const measure = useCallback(() => {
    const el = ref.current;
    if (el === null) return;
    const before = el.scrollLeft > 1;
    const after = el.scrollWidth - el.clientWidth - el.scrollLeft > 1;
    setEdges((now) => (now.before === before && now.after === after ? now : { before, after }));
  }, []);
  useLayoutEffect(() => {
    measure();
    const el = ref.current;
    if (el === null || typeof ResizeObserver === "undefined") return;
    const watcher = new ResizeObserver(measure);
    watcher.observe(el);
    return () => watcher.disconnect();
  }, [measure, watched]);
  const mask =
    edges.before || edges.after
      ? `linear-gradient(to right, transparent 0, black ${edges.before ? fade : 0}px, black ${edges.after ? `calc(100% - ${fade}px)` : "100%"}, transparent 100%)`
      : undefined;
  return {
    ref,
    onScroll: measure,
    style: mask === undefined ? undefined : { maskImage: mask, WebkitMaskImage: mask },
  };
}
