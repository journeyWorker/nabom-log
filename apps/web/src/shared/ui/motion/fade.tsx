import { animate, AnimatePresence, motion, useIsPresent, useMotionValue } from "motion/react";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { useReducedMotion } from "./reduced-motion.ts";
import { DURATIONS, EASES } from "./tokens.ts";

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
  const Layer = inline ? motion.span : motion.div;
  return (
    <Layer
      inert={!present || !ready}
      aria-hidden={!present || !ready || undefined}
      data-fade-active={present && ready ? "" : undefined}
      className={
        present ? (inline ? "block" : undefined) : "pointer-events-none absolute inset-0 block"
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
}

/** Only changing-height slots observe size. The leaving face is always outside layout. */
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
  const slotClass = `relative${inline ? " inline-block" : ""}${fit ? " overflow-y-clip [overflow-clip-margin:4px]" : ""}${className === undefined ? "" : ` ${className}`}`;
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
