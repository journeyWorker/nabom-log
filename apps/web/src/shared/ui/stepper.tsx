import { useLayoutEffect, useRef, type ReactNode } from "react";
import { cn } from "../lib/classes/index.ts";
import { DURATIONS, EASING } from "./motion/tokens.ts";

/** How far a step comes in from the side (Avara's is 45px). */
const SLIDE_PX = 24;

/**
 * The head of Avara's `stepper` as dots only: one dot a step on a thin line, the line filled up to the step the person is
 * on, the steps passed and this one in the brand colour and this one a little larger. It is a picture of `label`, which
 * a reader is told (`2/4 단계`), or nothing to a reader when the screen says where the person is in words already (the
 * head's `1/4`); nothing in it takes a press. The fill does not move: a step is there when it comes.
 */
export function StepperDots({
  at,
  total,
  label,
  className,
}: {
  /** The step the person is on, from 0. */
  readonly at: number;
  readonly total: number;
  readonly label?: string;
  readonly className?: string;
}) {
  const share = total > 1 ? at / (total - 1) : 0;
  return (
    <div
      role={label === undefined ? undefined : "img"}
      aria-label={label}
      aria-hidden={label === undefined ? true : undefined}
      data-slot="stepper-dots"
      className={cn("relative flex h-3 items-center justify-between", className)}
    >
      <span
        aria-hidden
        className="absolute inset-x-1 top-1/2 h-0.5 -translate-y-1/2 rounded-full bg-muted"
      >
        <span
          className="block h-full w-full origin-left rounded-full bg-brand"
          style={{ transform: `scaleX(${share})` }}
        />
      </span>
      {Array.from({ length: total }, (_, step) => (
        <span
          key={step}
          aria-hidden
          data-current={step === at ? "" : undefined}
          className={cn(
            "relative rounded-full",
            step === at ? "size-3 bg-brand ring-4 ring-brand/20" : "size-2",
            step < at && "bg-brand",
            step > at && "bg-muted-foreground/40",
          )}
        />
      ))}
    </div>
  );
}

/**
 * The body of Avara's `stepper` (`StepperContent`): the step that comes is drawn in place of the one before, and slides in
 * 24px from the right when it is a step on (`next`), from the left when it is a step back, in 200ms with the curve of what
 * comes in (Web Animations, as Avara's). Only the body moves: the head and the foot stand still. The first step is drawn
 * where it is; with reduced motion every step is.
 */
export function StepperContent({
  step,
  at,
  className,
  children,
}: {
  /** What names the step: a new name is a new step. */
  readonly step: string;
  /** Where the step stands in the order: more than the one before is a step on. */
  readonly at: number;
  readonly className?: string;
  readonly children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const before = useRef({ step, at });
  useLayoutEffect(() => {
    const was = before.current;
    before.current = { step, at };
    const child = box.current?.firstElementChild;
    if (was.step === step || child === null || child === undefined) return;
    if (typeof child.animate !== "function") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const from = (at >= was.at ? 1 : -1) * SLIDE_PX;
    const run = child.animate(
      [
        { transform: `translateX(${from}px)`, opacity: 0 },
        { transform: "translateX(0)", opacity: 1 },
      ],
      { duration: DURATIONS.base * 1000, easing: EASING.enter },
    );
    return () => run.cancel();
  }, [step, at]);
  return (
    <div
      ref={box}
      data-slot="stepper-content"
      className={cn("relative flex overflow-x-clip", className)}
    >
      <div key={step} className="flex min-w-0 flex-1 flex-col">
        {children}
      </div>
    </div>
  );
}
