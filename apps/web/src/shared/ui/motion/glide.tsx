import { useLayoutEffect, useRef } from "react";
import { cx } from "~/shared/lib/classes/index.ts";

/** What the mark was last put at (in the root's own pixels), so a render that changed nothing leaves a glide that is under way alone. */
interface Placed {
  readonly el: HTMLElement;
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

const REDUCED = "(prefers-reduced-motion: reduce)";

/**
 * The one mark of a row of choices (the tab bar's pill, a `Segmented`'s `selected-mark`): it stands at the chosen one and,
 * when the choice changes, glides to the new one in `duration-base` (ease-out). It is the first child of the row, which
 * must be positioned (`relative`); the chosen one is what `target` finds in the row (a selector). What the row draws
 * above it is the choices' text (a positioned `relative` span), so the mark is the face under the words.
 *
 * It glides from where it is seen at that moment, so a choice made while it is on its way goes on from there, and only
 * `transform` moves (`translate`, and `scale` when the width of the new one is not the old one's: the mark has the size
 * of the chosen one from the first frame). It does not glide when it is drawn the first time, when nothing was chosen
 * before (it stands at the new one), when the row is resized, when `still` is set (a row that is faded away: the choice
 * that goes with it is not a move), and with reduced motion (it stands at the new one in the first frame). With
 * nothing chosen it is not drawn.
 */
export function GlideMark({
  target,
  still = false,
  className,
}: {
  readonly target: string;
  readonly still?: boolean;
  readonly className?: string;
}) {
  const mark = useRef<HTMLSpanElement>(null);
  const placed = useRef<Placed | undefined>(undefined);
  const stood = useRef(false);
  /* what the last render asked for, for the watch of the row's size (it stands without a glide) */
  const asked = useRef({ target, still });
  asked.current = { target, still };

  const place = (glide: boolean): void => {
    const element = mark.current;
    const root = element?.parentElement;
    if (element === null || element === undefined || root === null || root === undefined) return;
    const chosen = root.querySelector<HTMLElement>(asked.current.target);
    if (chosen === null) {
      element.hidden = true;
      placed.current = undefined;
      return;
    }
    const rootBox = root.getBoundingClientRect();
    const box = chosen.getBoundingClientRect();
    // the root's own pixels: a root that stands in a scaled layer (a dialog coming in) is measured by its layout width
    const scale = root.offsetWidth === 0 ? 1 : rootBox.width / root.offsetWidth;
    const next: Placed = {
      el: chosen,
      left: (box.left - rootBox.left) / scale - root.clientLeft,
      top: (box.top - rootBox.top) / scale - root.clientTop,
      width: box.width / scale,
      height: box.height / scale,
    };
    const last = placed.current;
    if (
      last !== undefined &&
      last.el === chosen &&
      Math.abs(last.left - next.left) < 0.01 &&
      Math.abs(last.top - next.top) < 0.01 &&
      Math.abs(last.width - next.width) < 0.01 &&
      Math.abs(last.height - next.height) < 0.01
    )
      return;
    // only a change of the chosen one glides: the same one that is moved or resized (a label that changed) is where it is now
    const from =
      glide && last !== undefined && last.el !== chosen && !element.hidden
        ? element.getBoundingClientRect()
        : null;
    element.style.transition = "none";
    element.style.transform = "none";
    element.style.left = `${next.left}px`;
    element.style.top = `${next.top}px`;
    element.style.width = `${next.width}px`;
    element.style.height = `${next.height}px`;
    element.hidden = false;
    placed.current = next;
    if (from === null) return;
    const to = element.getBoundingClientRect();
    const dx = from.left - to.left;
    const dy = from.top - to.top;
    const sx = to.width === 0 ? 1 : from.width / to.width;
    const sy = to.height === 0 ? 1 : from.height / to.height;
    if (
      Math.abs(dx) < 0.5 &&
      Math.abs(dy) < 0.5 &&
      Math.abs(sx - 1) < 0.005 &&
      Math.abs(sy - 1) < 0.005
    )
      return;
    // where it is seen now, with no transition; then the transition runs from there to its own place
    element.style.transform = `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`;
    element.getBoundingClientRect();
    element.style.transition = "";
    element.style.transform = "none";
  };

  useLayoutEffect(() => {
    const reduce = typeof matchMedia === "function" && matchMedia(REDUCED).matches;
    place(stood.current && !asked.current.still && !reduce);
    stood.current = true;
  });

  useLayoutEffect(() => {
    const root = mark.current?.parentElement;
    if (root === null || root === undefined || typeof ResizeObserver === "undefined")
      return undefined;
    const watch = new ResizeObserver(() => place(false));
    watch.observe(root);
    return () => watch.disconnect();
    // `place` reads only refs
  }, []);

  return (
    <span
      ref={mark}
      hidden
      aria-hidden
      data-slot="glide-mark"
      className={cx(
        "pointer-events-none absolute top-0 left-0 origin-top-left transition-transform duration-base ease-enter motion-reduce:transition-none",
        className,
      )}
    />
  );
}
