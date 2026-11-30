import { cva } from "class-variance-authority";
import { cn } from "../lib/classes/index.ts";
import { cloneElement, type ComponentProps, type ReactElement, type ReactNode } from "react";
import { Pressable } from "./button.tsx";
import { Spinner } from "./spinner.tsx";

/** What a press on a line shows: the `accent` face. The same for the pointer and for a finger. */
const FACE = "hover:bg-accent active:bg-accent";
/** The same face drawn on the positioned parent of the line (`spread`), under the mark that stands beside it. */
const FACE_SPREAD =
  "before:absolute before:inset-0 before:-z-10 before:transition-colors before:duration-instant before:ease-out hover:before:bg-accent active:before:bg-accent motion-reduce:before:transition-none";

const itemVariants = cva(
  "flex w-full text-left transition-[transform,background-color] duration-instant ease-out motion-reduce:transition-none",
  {
    variants: {
      variant: {
        default: "min-h-row flex-row items-center gap-2 rounded-control text-body",
        compact: "min-h-target flex-row items-center gap-2 rounded-chip text-label",
        card: "flex-col gap-4 rounded-group bg-tile p-5",
      },
      pressed: {
        true: "focus-visible:ring-inset disabled:pointer-events-none disabled:opacity-50 data-pending:pointer-events-none data-pending:opacity-40",
        false: "",
      },
    },
    defaultVariants: { variant: "default", pressed: false },
  },
);

type PressProps = Omit<
  ComponentProps<typeof Pressable>,
  "className" | "children" | "title" | "aria-busy" | "asChild"
>;

/**
 * Avara's `item` in the product's tokens, the one line of the app: a picture or a mark in front (`media`, in a 44px
 * place), the title, a quiet line under it (`description`), and what stands at the end (`actions`: a count, a state, a
 * chevron). `default` is a line of a list (48px or taller), `compact` a short one, `card` a card that stands on its own
 * (`tile` face, `group` corner; its media above, its actions under a rule). A string title is clamped to two lines; a
 * node is drawn as it is.
 *
 * Pressed (`onClick`, or `render`: the element it is drawn as, a link), the whole line is one target with the states of
 * every press target: the `accent` face while pressed, the focus ring inside it, `disabled`, `selected`
 * (`selected-mark`, D60), `invalid` (the title in the error colour) and `pending` (faded, a turning mark at the end, no
 * press, its focus kept). It sinks to 0.98 as a card. `spread` is for a line with a control beside it in one row (a
 * sticker to tick, then this): the face of a press covers the positioned parent, the whole row.
 */
function Item({
  title,
  description,
  media,
  actions,
  variant = "default",
  selected = false,
  invalid = false,
  pending = false,
  spread = false,
  render,
  onClick,
  className,
  ...press
}: PressProps & {
  readonly title: ReactNode;
  readonly description?: ReactNode;
  /** In a 44px place at the start (above, on a card). Leave it out and the title starts 16px in. */
  readonly media?: ReactNode;
  /** At the end: a count, a tag, a state (under a rule, on a card). */
  readonly actions?: ReactNode;
  readonly variant?: "default" | "compact" | "card";
  readonly selected?: boolean;
  readonly invalid?: boolean;
  /** Something begun by pressing it is being waited for. */
  readonly pending?: boolean;
  readonly spread?: boolean;
  /** The element the item is drawn as (a link), in place of a button. */
  readonly render?: ReactElement<{ readonly children?: ReactNode }>;
  readonly className?: string;
}) {
  const card = variant === "card";
  const pressed = render !== undefined || onClick !== undefined;
  const body = (
    <>
      {media !== undefined && (
        <span
          aria-hidden
          className={cn(
            "flex shrink-0 items-center",
            card ? "justify-start" : "size-target justify-center",
          )}
        >
          {media}
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col py-2">
        {typeof title === "string" ? (
          <span
            className={cn(
              "break-words text-foreground",
              card ? "text-title font-bold" : "line-clamp-2",
              invalid && "text-destructive",
            )}
          >
            {title}
          </span>
        ) : (
          title
        )}
        {description !== undefined && (
          <span
            className={cn(
              "tabular text-muted-foreground",
              card ? "line-clamp-3 text-label" : "truncate text-caption",
            )}
          >
            {description}
          </span>
        )}
      </span>
      {actions !== undefined && (
        <span
          className={cn(
            "flex shrink-0 items-center gap-1 text-label text-muted-foreground",
            card && "w-full border-t border-border pt-4",
          )}
        >
          {actions}
        </span>
      )}
      {pending && (
        <Spinner aria-hidden role="presentation" aria-label={undefined} className="shrink-0" />
      )}
    </>
  );
  const classes = cn(
    itemVariants({ variant, pressed }),
    !card && (media === undefined ? "px-4" : "pr-4"),
    pressed &&
      (spread ? FACE_SPREAD : cn(FACE, "data-selected:selected-mark data-selected:font-bold")),
    pressed && card && "active:scale-[0.98] motion-reduce:active:scale-100",
    className,
  );
  if (!pressed)
    return (
      <div data-slot="item" className={classes}>
        {body}
      </div>
    );
  return (
    <Pressable
      {...press}
      asChild={render !== undefined}
      onClick={(event) => {
        if (pending) event.preventDefault();
        else onClick?.(event);
      }}
      aria-disabled={pending ? true : press["aria-disabled"]}
      aria-busy={pending ? true : undefined}
      aria-invalid={invalid ? true : undefined}
      data-slot="item"
      data-selected={selected ? "" : undefined}
      data-pending={pending ? "" : undefined}
      data-invalid={invalid ? "" : undefined}
      className={classes}
    >
      {render === undefined ? body : cloneElement(render, undefined, body)}
    </Pressable>
  );
}

export { Item };
