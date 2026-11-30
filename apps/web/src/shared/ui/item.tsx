import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import { Slot as SlotPrimitive } from "radix-ui";
import { cloneElement, type ComponentProps, type ReactElement, type ReactNode } from "react";

/**
 * Avara's `item` in the product's tokens: a picture in front, a title with a quiet line under it, and what stands at the
 * end. `default` is a line of a list, `compact` a short one, `card` a card that stands on its own (`tile` face,
 * `surface` corner). One that is pressed (`onClick`) is a button all over, or the element given to `render` (a link, through Radix `Slot`):
 * it takes the `accent` face while pressed, sinks to 0.98 (at once when motion is reduced) and has the focus ring.
 */
const itemVariants = cva(
  "relative flex w-full text-left transition-[transform,background-color] duration-instant ease-out motion-reduce:transition-none",
  {
    variants: {
      variant: {
        default: "min-h-row flex-row items-center gap-4 rounded-control px-4 py-3",
        compact: "min-h-target flex-row items-center gap-3 rounded-chip px-3 py-2",
        card: "flex-col gap-4 rounded-surface border border-border bg-tile p-5",
      },
      pressed: {
        true: "cursor-pointer outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.98] active:bg-accent motion-reduce:active:scale-100",
        false: "",
      },
    },
    defaultVariants: { variant: "default", pressed: false },
  },
);

function Item({
  title,
  description,
  media,
  actions,
  variant = "default",
  render,
  onClick,
  className,
  ...props
}: Omit<ComponentProps<"button">, "title"> &
  Omit<VariantProps<typeof itemVariants>, "pressed"> & {
    readonly title: ReactNode;
    readonly description?: ReactNode;
    /** A picture, a mark or a sticker, in front (above, on a card). */
    readonly media?: ReactNode;
    /** At the end (under a rule, on a card): a count, a state, a button of its own. */
    readonly actions?: ReactNode;
    /** The element the item is drawn as (a link), in place of a button. */
    readonly render?: ReactElement<{ readonly children?: ReactNode }>;
  }) {
  const pressed = render !== undefined || onClick !== undefined;
  const card = variant === "card";
  const body = (
    <>
      {media !== undefined && (
        <span aria-hidden className="flex shrink-0 items-center justify-center">
          {media}
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col">
        <span
          className={cn(
            "font-bold text-foreground",
            variant === "compact" ? "text-label" : "text-body",
            card ? "text-title" : "truncate",
          )}
        >
          {title}
        </span>
        {description !== undefined && (
          <span
            className={cn(
              "text-muted-foreground",
              variant === "compact" ? "line-clamp-1 text-caption" : "text-label",
              card && "line-clamp-3",
            )}
          >
            {description}
          </span>
        )}
      </span>
      {actions !== undefined && (
        <span
          className={cn(
            "flex shrink-0 items-center gap-2",
            card && "w-full border-t border-border pt-4",
          )}
        >
          {actions}
        </span>
      )}
    </>
  );
  const classes = cn(itemVariants({ variant, pressed }), className);
  if (render !== undefined) {
    return (
      <SlotPrimitive.Slot data-slot="item" className={classes} onClick={onClick} {...props}>
        {cloneElement(render, undefined, body)}
      </SlotPrimitive.Slot>
    );
  }
  return pressed ? (
    <button type="button" data-slot="item" className={classes} onClick={onClick} {...props}>
      {body}
    </button>
  ) : (
    <div data-slot="item" className={classes}>
      {body}
    </div>
  );
}

export { Item };
