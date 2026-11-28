import type { ComponentProps } from "react";
import { cn } from "cn";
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
  ...rest
}: Omit<ComponentProps<typeof Checkbox>, "className"> & {
  readonly size?: keyof typeof SIZES;
  readonly className?: string;
}) {
  return (
    <Checkbox
      {...rest}
      className={cn(
        "rounded-full border-2 dark:bg-transparent data-checked:border-primary",
        SIZES[size],
        className,
      )}
    />
  );
}
