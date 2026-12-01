import * as React from "react";
import { cn } from "../lib/classes/index.ts";
import { Switch as SwitchPrimitive } from "radix-ui";

/**
 * An on and off switch (shadcn's `radix-maia` switch on Radix `Switch`; Avara has none): a 48px by 28px track, off until
 * it is turned on (`primary` when on), in a button that is 44px tall, so the press area is the button itself. Name it
 * with the `id` of the words it stands beside (`aria-labelledby`): the switch reads as that name wherever it is. The
 * thumb slides in 150ms, at once when motion is reduced.
 */
function Switch({
  className,
  labelledBy,
  ...props
}: Omit<React.ComponentProps<typeof SwitchPrimitive.Root>, "aria-labelledby"> & {
  /** The `id` of the element whose words name the switch. */
  readonly labelledBy: string;
}) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      aria-labelledby={labelledBy}
      className={cn(
        "peer group/switch relative inline-flex h-target shrink-0 items-center rounded-full outline-none data-disabled:cursor-not-allowed data-disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <span
        aria-hidden
        className="inline-flex h-7 w-12 items-center rounded-full bg-input p-0.5 transition-colors group-data-[state=checked]/switch:bg-primary motion-reduce:transition-none"
      >
        <SwitchPrimitive.Thumb
          data-slot="switch-thumb"
          className="pointer-events-none block size-6 rounded-full bg-background shadow-raised transition-transform duration-fast data-[state=checked]:translate-x-5 motion-reduce:transition-none"
        />
      </span>
    </SwitchPrimitive.Root>
  );
}

export { Switch };
