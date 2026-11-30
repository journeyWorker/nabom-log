import * as React from "react";
import { cn } from "../lib/classes/index.ts";
import { Separator as SeparatorPrimitive } from "radix-ui";

/** A 1px rule (shadcn's `radix-maia` separator on Radix `Separator`; Avara has none). It is decoration unless told not. */
function Separator({
  className,
  orientation = "horizontal",
  decorative = true,
  ...props
}: React.ComponentProps<typeof SeparatorPrimitive.Root>) {
  return (
    <SeparatorPrimitive.Root
      data-slot="separator"
      decorative={decorative}
      orientation={orientation}
      className={cn(
        "shrink-0 bg-border data-[orientation=horizontal]:h-px data-[orientation=horizontal]:w-full data-[orientation=vertical]:w-px data-[orientation=vertical]:self-stretch",
        className,
      )}
      {...props}
    />
  );
}

export { Separator };
