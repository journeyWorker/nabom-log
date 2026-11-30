import { cn } from "../lib/classes/index.ts";
import { ToggleGroup as ToggleGroupPrimitive } from "radix-ui";
import type { ComponentProps } from "react";

/**
 * A row of choices that a screen draws its own way (the stickers of a category, the colours of a routine): Radix
 * `ToggleGroup`, laid out as Avara's `toggle-group`. Tab enters it once and the arrow keys move along it. A group of
 * `type="single"` holds one choice, which a second press does not take away (a choice is changed, not emptied). An item
 * is `group/toggle`, so what is drawn in it follows its state: `group-data-[state=on]/toggle:` for the chosen one,
 * `group-hover/toggle:` for the pointer.
 */
function ToggleGroup({ className, ...props }: ComponentProps<typeof ToggleGroupPrimitive.Root>) {
  const look = cn("group/toggle-group flex w-fit flex-row items-center gap-2", className);
  if (props.type === "multiple")
    return <ToggleGroupPrimitive.Root data-slot="toggle-group" className={look} {...props} />;
  const { onValueChange, ...single } = props;
  return (
    <ToggleGroupPrimitive.Root
      data-slot="toggle-group"
      className={look}
      {...single}
      onValueChange={(next: string) => {
        if (next !== "") onValueChange?.(next);
      }}
    />
  );
}

/** One choice of a `ToggleGroup`: 44px at least, the focus ring, and no face of its own but the pointer's. */
function ToggleGroupItem({
  className,
  ...props
}: ComponentProps<typeof ToggleGroupPrimitive.Item>) {
  return (
    <ToggleGroupPrimitive.Item
      data-slot="toggle-group-item"
      className={cn(
        "group/toggle inline-flex h-target min-w-target shrink-0 items-center justify-center gap-1 rounded-full text-sm font-medium whitespace-nowrap transition-colors duration-instant outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 motion-reduce:transition-none [&_svg]:pointer-events-none [&_svg]:shrink-0",
        className,
      )}
      {...props}
    />
  );
}

export { ToggleGroup, ToggleGroupItem };
