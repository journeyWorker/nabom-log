import * as React from "react";
import { cn } from "../lib/classes/index.ts";
import { Switch as SwitchPrimitive } from "radix-ui";

/**
 * An on and off switch (shadcn's `radix-maia` switch on Radix `Switch`; Avara has none): 48px by 28px, off until it is
 * turned on (`primary` when on), and the press area is 44px tall around it. Name it with a `label` element whose
 * `htmlFor` is its `id`. The thumb slides in 150ms, at once when motion is reduced.
 */
function Switch({ className, ...props }: React.ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        "peer group/switch relative inline-flex h-7 w-12 shrink-0 items-center rounded-full bg-input p-0.5 outline-none transition-colors after:absolute after:-inset-2 focus-visible:ring-2 focus-visible:ring-ring data-[state=checked]:bg-primary data-disabled:cursor-not-allowed data-disabled:opacity-50 motion-reduce:transition-none",
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="pointer-events-none block size-6 rounded-full bg-background shadow-raised transition-transform duration-fast data-[state=checked]:translate-x-5 motion-reduce:transition-none"
      />
    </SwitchPrimitive.Root>
  );
}

export { Switch };
