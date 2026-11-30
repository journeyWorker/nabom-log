import type { ComponentProps } from "react";
import { cn } from "../lib/classes/index.ts";
import { Checkbox } from "./checkbox.tsx";

const SIZES = {
  mark: "size-mark [&_[data-slot=checkbox-indicator]>svg]:size-5",
  sticker: "size-sticker [&_[data-slot=checkbox-indicator]>svg]:size-4",
} as const;

/**
 * The round check of the stickers: a ring with no fill until it is chosen, in light and in dark (`Checkbox` fills an
 * unchosen box with `input/30` in dark, which reads as a switched-off cell, so that is cleared here, in one place).
 */
export function RoundCheck({
  size = "mark",
  className,
  onCheckedChange,
  ...rest
}: Omit<ComponentProps<typeof Checkbox>, "className" | "onCheckedChange"> & {
  readonly size?: keyof typeof SIZES;
  readonly className?: string;
  /** Chosen or not: a round check has no third state. */
  readonly onCheckedChange?: (checked: boolean) => void;
}) {
  return (
    <Checkbox
      {...rest}
      onCheckedChange={(checked) => onCheckedChange?.(checked === true)}
      className={cn(
        "rounded-full border-2 dark:bg-transparent data-[state=checked]:border-primary",
        SIZES[size],
        className,
      )}
    />
  );
}
