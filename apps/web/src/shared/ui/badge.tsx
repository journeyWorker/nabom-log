import { cva } from "class-variance-authority";
import { Slot as SlotPrimitive } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "../lib/classes/index.ts";

const badgeVariants = cva(
  "tabular inline-flex w-fit shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-caption font-bold [&>svg]:size-3 [&>svg]:pointer-events-none",
  {
    variants: {
      variant: {
        default: "bg-brand text-primary-foreground",
        secondary: "bg-tile text-foreground",
        outline: "border border-border text-foreground",
        /* what did not work: on the error face, or in the error ink of the page */
        error: "bg-error text-error-foreground",
        "error-text": "px-0 text-destructive",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

/**
 * Avara's `ui-badge` in the product's tokens: a short tag in a pill (`D-3`, `오늘`), the caption size in bold. It says
 * something and takes no press; `className` gives it another face (a kind's pale face and ink, D71). `asChild` draws it as
 * the element given.
 */
function Badge({
  className,
  variant = "default",
  asChild = false,
  ...props
}: ComponentProps<"span"> & {
  readonly variant?: "default" | "secondary" | "outline" | "error" | "error-text";
  readonly asChild?: boolean;
}) {
  const Comp = asChild ? SlotPrimitive.Slot : "span";
  return (
    <Comp data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge };
