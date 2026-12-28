import { animate, AnimatePresence, motion, useIsPresent, useMotionValue } from "motion/react";
import { Component, useLayoutEffect, useRef, type ReactNode } from "react";
import { useReducedMotion } from "./reduced-motion.ts";
import { DURATIONS, EASES } from "./tokens.ts";

/** Where a layer was on the screen, and its size. */
interface Place {
  readonly width: string;
  readonly height: string;
  readonly left: number;
  readonly top: number;
}

/**
 * A leaving inline layer stays where it was and as large. `inset-0` alone gives it the size of its slot, which is by
 * then the size of what comes: a longer word was folded into a shorter one's width (감정 이름 `열정가득` → `불안함`),
 * and a layer with nothing coming was folded to nothing. Read before every commit while it leaves, as the slot can
 * change again before it has gone (a third name pressed), and against the screen, so that a centred slot that narrows
 * does not carry it along. The layer is `flow-root` while it stands too: a child's margin (`동네 고르기`'s `-my-2.5`)
 * went through a block layer that stood and not through the positioned one that left, which drew the child 10px higher
 * as it left.
 */
class KeepPlace extends Component<{
  readonly present: boolean;
  readonly layer: { readonly current: HTMLElement | null };
  readonly children: ReactNode;
}> {
  override getSnapshotBeforeUpdate(): Place | null {
    const layer = this.props.layer.current;
    if (this.props.present || layer === null) return null;
    const { width, height } = getComputedStyle(layer);
    const { left, top } = layer.getBoundingClientRect();
    return { width, height, left, top };
  }

  override componentDidUpdate(was: KeepPlace["props"], _state: unknown, place: Place | null): void {
    const layer = this.props.layer.current;
    if (layer === null) return;
    // back before it had gone: it is laid out by its slot again
    if (this.props.present && !was.present)
      Object.assign(layer.style, { width: "", height: "", left: "", top: "" });
    if (place === null) return;
    // where the slot puts it now, with no offset of its own, is what the offset is counted from
    Object.assign(layer.style, { width: place.width, height: place.height, left: "", top: "" });
    const now = layer.getBoundingClientRect();
    Object.assign(layer.style, {
      left: `${place.left - now.left}px`,
      top: `${place.top - now.top}px`,
    });
  }

  override render(): ReactNode {
    return this.props.children;
  }
}

/** Keep a leaving surface visible but out of the focus order and layout. */
function FadeLayer({
  children,
  slide,
  inline,
  ready,
}: {
  readonly children: ReactNode;
  readonly slide: number;
  readonly inline: boolean;
  readonly ready: boolean;
}) {
  const present = useIsPresent();
  const reduce = useReducedMotion();
  const layer = useRef<HTMLElement | null>(null);
  const Layer = inline ? motion.span : motion.div;
  const drawn = (
    <Layer
      ref={(element: HTMLElement | null) => {
        layer.current = element;
      }}
      inert={!present || !ready}
      aria-hidden={!present || !ready || undefined}
      data-fade-active={present && ready ? "" : undefined}
      data-fade-leaving={present ? undefined : ""}
      className={
        present ? (inline ? "flow-root" : undefined) : "pointer-events-none absolute inset-0 block"
      }
      initial={{ opacity: 0, x: slide }}
      animate={{
        opacity: ready ? 1 : 0,
        x: 0,
        transition: { duration: reduce ? DURATIONS.fast : DURATIONS.base, ease: EASES.enter },
      }}
      variants={{
        leaving: (offset: number) => ({
          opacity: 0,
          x: -offset,
          transition: { duration: reduce ? DURATIONS.instant : DURATIONS.fast, ease: EASES.exit },
        }),
      }}
      exit="leaving"
    >
      {children}
    </Layer>
  );
  // a block slot has the width its parent gives it, whatever it holds
  return inline ? (
    <KeepPlace present={present} layer={layer}>
      {drawn}
    </KeepPlace>
  ) : (
    drawn
  );
}

/**
 * Only changing-height slots observe size. The leaving face is always outside layout. The height is the face's, so a room
 * the slot has of its own (`pt-4`) is beside it (`box-content`): counted in it, the foot of the face was cut by as much.
 *
 * A slot that is not laid out (the list of the 할 일 tab under a page that is the whole phone) lets its height go: there
 * is none to be measured, and laid out again it is as tall as what it holds by then, slots in it included, in the first
 * frame it is drawn in. A height kept from before would be put right only after that frame, by a slot in a slot one frame
 * later still, and what is under it would be seen to move (D40).
 */
function FitFade({
  face,
  ready,
  children,
  className,
}: {
  readonly face: string | false;
  readonly ready: boolean;
  readonly children: ReactNode;
  readonly className?: string;
}) {
  const slot = useRef<HTMLDivElement>(null);
  const height = useMotionValue<number | "auto">("auto");
  const reduce = useReducedMotion();
  useLayoutEffect(() => {
    const active = slot.current?.querySelector<HTMLDivElement>(":scope > [data-fade-active]");
    let resizing: { stop: () => void } | undefined;
    let target: number | undefined;
    const measure = () => {
      if (active != null && active.getClientRects().length === 0) {
        resizing?.stop();
        target = undefined;
        height.set("auto");
        return;
      }
      const next = active?.getBoundingClientRect().height ?? 0;
      if (next === target) return;
      target = next;
      const size = height.get();
      if (next === size) return;
      resizing?.stop();
      if (size === "auto" || reduce) height.set(next);
      else {
        const opens = next > size;
        resizing = animate(height, next, {
          duration: opens ? DURATIONS.base : DURATIONS.fast,
          ease: opens ? EASES.enter : EASES.exit,
        });
      }
    };
    measure();
    const observer =
      active == null || typeof ResizeObserver === "undefined"
        ? undefined
        : new ResizeObserver(measure);
    if (active != null) observer?.observe(active);
    return () => {
      observer?.disconnect();
      resizing?.stop();
    };
  }, [face, height, ready, reduce]);
  return (
    <motion.div ref={slot} style={{ height }} className={className}>
      {children}
    </motion.div>
  );
}

/** Swap or hide the face of a slot without its old face taking up space. Reserve the slot's height at the caller. */
export function Fade({
  face,
  children,
  slide = 0,
  className,
  inline = false,
  fit = false,
  appear = false,
  ready = true,
}: {
  readonly face: string | false;
  readonly children: ReactNode;
  readonly slide?: number;
  readonly className?: string | undefined;
  readonly inline?: boolean;
  readonly fit?: boolean;
  readonly appear?: boolean;
  /** The reserved face can be laid out before its first correct frame is ready to be seen. */
  readonly ready?: boolean;
}) {
  const offset = useReducedMotion() ? 0 : slide;
  const slotClass = `relative${inline ? " inline-block" : ""}${fit ? " box-content overflow-y-clip [overflow-clip-margin:4px]" : ""}${className === undefined ? "" : ` ${className}`}`;
  const content = (
    <AnimatePresence initial={appear} custom={offset}>
      {face !== false && (
        <FadeLayer key={face} slide={offset} inline={inline} ready={ready}>
          {children}
        </FadeLayer>
      )}
    </AnimatePresence>
  );
  if (fit)
    return (
      <FitFade face={face} ready={ready} className={slotClass}>
        {content}
      </FitFade>
    );
  return inline ? (
    <span className={slotClass}>{content}</span>
  ) : (
    <div className={slotClass}>{content}</div>
  );
}
