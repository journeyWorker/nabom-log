import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import { cn } from "cn";
import type { ComponentProps } from "react";

/**
 * One choice of several that a screen draws its own way (the emotion faces): a radio group and its radios, with no
 * look of their own but the focus ring and the 44px a target has. A screen reader hears "n of m"; Tab enters the group
 * once and the arrow keys choose the next one. `Segmented` is the same thing drawn as a row of buttons.
 */
export function ChoiceGroup({ className, ...props }: ComponentProps<typeof RadioGroup>) {
  return <RadioGroup className={cn("outline-none", className)} {...props} />;
}

/** A choice in a `ChoiceGroup`. `data-checked` is on the chosen one, for the look to follow. */
export function Choice({ className, ...props }: ComponentProps<typeof Radio.Root>) {
  return (
    <Radio.Root
      className={cn(
        "min-h-target cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
      {...props}
    />
  );
}
