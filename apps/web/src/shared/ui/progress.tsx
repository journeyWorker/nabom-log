import { cn } from "../lib/classes/index.ts";
import { Progress as ProgressPrimitive } from "radix-ui";
import type { ComponentProps } from "react";

/**
 * How far something is: Avara's `progress` (bar) on Radix `Progress`, a rounded `muted` track with the `brand` fill.
 * What is put in it (`children`) stands above the track: its words. The fill is the value as it is (D83): it does not
 * fill from nothing when it is drawn, and a value that comes late is simply there, so nothing moves on its own.
 * `value` is out of `max` (100 when left out); name it with `aria-label`.
 */
function Progress({
  className,
  children,
  value,
  max = 100,
  ...props
}: Omit<ComponentProps<typeof ProgressPrimitive.Root>, "value"> & { readonly value: number }) {
  const share = max > 0 ? Math.min(Math.max(value / max, 0), 1) : 0;
  return (
    <ProgressPrimitive.Root
      value={value}
      max={max}
      data-slot="progress"
      className={cn("flex flex-wrap gap-3", className)}
      {...props}
    >
      {children}
      <span
        data-slot="progress-track"
        className="relative block h-3 w-full overflow-hidden rounded-full bg-muted"
      >
        <ProgressPrimitive.Indicator
          data-slot="progress-indicator"
          className="block h-full w-full rounded-full bg-brand"
          style={{ transform: `translateX(-${(1 - share) * 100}%)` }}
        />
      </span>
    </ProgressPrimitive.Root>
  );
}

/** The ring's radius in the 24-unit box, and the length of its line. */
const RING_R = 10;
const RING_LENGTH = 2 * Math.PI * RING_R;

/**
 * The same thing as a ring, Avara's `progress` (circular) on Radix `Progress`: a `muted` circle with the `brand` arc
 * drawn round it as far as the value (`value` of `max`), from the top. It is the value as it is (D83); name it with
 * `aria-label` (`올리는 중 40%`). `className` sizes it (`size-7`).
 */
function ProgressRing({
  value,
  max = 100,
  className,
  ...props
}: Omit<ComponentProps<typeof ProgressPrimitive.Root>, "value" | "children"> & {
  readonly value: number;
}) {
  const share = max > 0 ? Math.min(Math.max(value / max, 0), 1) : 0;
  return (
    <ProgressPrimitive.Root
      value={value}
      max={max}
      data-slot="progress-ring"
      className={cn("block size-7", className)}
      {...props}
    >
      <svg aria-hidden viewBox="0 0 24 24" className="size-full -rotate-90">
        <circle cx="12" cy="12" r={RING_R} fill="none" strokeWidth="3" className="stroke-muted" />
        <circle
          cx="12"
          cy="12"
          r={RING_R}
          fill="none"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={RING_LENGTH}
          strokeDashoffset={RING_LENGTH * (1 - share)}
          className="stroke-brand"
        />
      </svg>
    </ProgressPrimitive.Root>
  );
}

export { Progress, ProgressRing };
