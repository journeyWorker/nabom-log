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

export { Progress };
