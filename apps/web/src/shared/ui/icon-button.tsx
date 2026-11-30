import type { ComponentProps, ReactNode } from "react";
import { cn } from "../lib/classes/index.ts";
import { Button } from "./waiting-button.tsx";

export interface IconButtonProps extends Omit<
  ComponentProps<typeof Button>,
  "aria-label" | "children" | "size" | "variant"
> {
  /** What the button does, read by a screen reader: an icon has no text. */
  readonly label: string;
  readonly children: ReactNode;
  readonly variant?: "outline" | "ghost";
}

/** A round 44px button holding one icon. The outline one has the pen's edge. */
export function IconButton({
  label,
  children,
  variant = "outline",
  className,
  ...rest
}: IconButtonProps) {
  return (
    <Button
      {...rest}
      aria-label={label}
      variant={variant}
      size="icon-touch"
      className={cn(
        // the 24px grid of the icon set; `Button` would draw every svg in it at 16px
        "[&_svg:not([class*='size-'])]:size-6",
        variant === "outline" && "border-2 border-pen bg-card hover:bg-accent",
        className,
      )}
    >
      {children}
    </Button>
  );
}
