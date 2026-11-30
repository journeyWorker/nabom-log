import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../lib/classes/index.ts";
import { Slot as SlotPrimitive } from "radix-ui";
import type { ComponentProps } from "react";

/** What every press target has: the keyboard's focus ring (one, `ring`) and nothing of a tap's. */
const PRESS = "outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * Avara's `ui-button` (shadcn's button on Radix `Slot`) in the product's tokens: a pill that sinks to 0.98 while it is
 * pressed (at once when motion is reduced). The `primary` size is the one green button of a screen, 54px, with no ledge
 * under it (D96).
 */
const buttonVariants = cva(
  `${PRESS} group/button inline-flex shrink-0 items-center justify-center rounded-full border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-[transform,background-color,color,opacity] duration-instant ease-out select-none active:not-aria-[haspopup]:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive motion-reduce:transition-none motion-reduce:active:scale-100 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4`,
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/90",
        outline:
          "border-border bg-card hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_5%)] aria-expanded:bg-secondary aria-expanded:text-secondary-foreground",
        ghost:
          "hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:hover:bg-muted/50",
        destructive: "bg-destructive text-background hover:bg-destructive/90",
        "destructive-text":
          "text-destructive hover:bg-muted dark:hover:bg-muted/50 aria-expanded:bg-muted",
        link: "text-primary-text underline-offset-4 hover:underline active:scale-100",
      },
      size: {
        default:
          "h-9 gap-1.5 px-3 has-data-[icon=inline-end]:pr-2.5 has-data-[icon=inline-start]:pl-2.5",
        xs: "h-6 gap-1 px-2.5 text-xs has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 gap-1 px-3 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        touch: "h-11 gap-2 px-5 text-sm",
        primary: "h-target-primary gap-2 px-6 text-base font-bold",
        lg: "h-10 gap-1.5 px-4 has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3",
        icon: "size-9",
        "icon-touch": "size-11",
        "icon-xs": "size-6 [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-8",
        "icon-lg": "size-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

type PressProps = ComponentProps<"button"> & {
  /** The one child element is the target (a link): it takes the classes and the handlers (Radix `Slot`). */
  readonly asChild?: boolean;
};

/** A `<button type="button">` (a submit is said with `type="submit"`), or its one child with `asChild`. */
function Press({ asChild = false, type, ...props }: PressProps) {
  return asChild ? (
    <SlotPrimitive.Slot {...props} />
  ) : (
    <button type={type ?? "button"} {...props} />
  );
}

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: PressProps & VariantProps<typeof buttonVariants>) {
  return (
    <Press
      data-slot="button"
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}

/**
 * The button with no look of its own: what a screen draws for a row, a tile or a mark that takes a press. It has what
 * every press target has and nothing else: the focus ring and the 44px of the target. Its shape, colour and the face of
 * a press are the screen's, written on it as classes: `hover:` and `active:` for the pointer, `group-hover:` and
 * `group-active:` for what is inside it. The 44px is written at no specificity so that a class on the button
 * (`min-h-28`, `min-h-row`) replaces it: `cn` does not know `min-h-target` and `min-h-28` to be the same property.
 */
function Pressable({
  className,
  ...props
}: Omit<PressProps, "className"> & { readonly className?: string }) {
  return (
    <Press
      data-slot="pressable"
      className={cn("[:where(&)]:min-h-target [:where(&)]:min-w-target", PRESS, className)}
      {...props}
    />
  );
}

export { Button, Pressable, buttonVariants };
