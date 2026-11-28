import type { ReactNode } from "react";
import { cn } from "cn";
import { Pressable } from "./pressable.tsx";
import { Spinner } from "./spinner.tsx";

/** What a press on a row shows: the row takes the `accent` face. The same for the pointer and for a finger. */
const FACE = "hover:bg-accent active:bg-accent";
/** The same face drawn on the positioned parent of the row (see `spread`), under the mark that stands beside it. */
const FACE_SPREAD =
  "before:absolute before:inset-0 before:-z-10 before:transition-colors before:duration-instant before:ease-out hover:before:bg-accent active:before:bg-accent motion-reduce:before:transition-none";

type PressProps = Omit<
  React.ComponentProps<typeof Pressable>,
  "className" | "children" | "title" | "aria-busy"
>;

/**
 * A line that can be pressed: a place in front (a mark, a sticker), the title, a quiet line under it, what stands at
 * the end (a count, a state). A line that opens a screen has no mark at its end: it is told by being a line (visual v4). It is one 44px-or-taller press target, square and
 * flat (a list runs to the edge of the screen: the rule between lines is the caller's `border-b`), and has the states
 * of every press target: the `accent` face while pressed, the focus ring inside the line, `disabled`, `selected`,
 * `invalid` (the title in the error colour) and `pending` (faded, a turning mark at the end, takes no press).
 *
 * `render` turns it into a link (`render={<Link to="/menu" />}` with `nativeButton={false}`); it is the same line.
 * `spread` is for a line that has a control beside it in one row (a sticker to tick, then this): the face of a press
 * covers the whole row, the positioned parent, not only the line.
 */
export function ListRow({
  leading,
  title,
  subtitle,
  trailing,
  selected = false,
  invalid = false,
  pending = false,
  spread = false,
  card = false,
  disabled,
  className,
  ...press
}: PressProps & {
  /** In a 44px place at the start. Leave it out and the title starts 16px from the edge. */
  readonly leading?: ReactNode;
  readonly title: ReactNode;
  readonly subtitle?: ReactNode;
  /** At the end: a count, a tag, a state. */
  readonly trailing?: ReactNode;
  readonly selected?: boolean;
  readonly invalid?: boolean;
  /** Something begun by pressing it is being waited for. */
  readonly pending?: boolean;
  readonly spread?: boolean;
  /** A card that is pressed (a day of the album), not a line of a list: it stands on `tile` and its corners are `group`. */
  readonly card?: boolean;
  readonly className?: string;
}) {
  return (
    <Pressable
      {...press}
      disabled={disabled === true || pending}
      focusableWhenDisabled={pending}
      aria-busy={pending ? true : undefined}
      aria-invalid={invalid ? true : undefined}
      data-slot="list-row"
      data-selected={selected ? "" : undefined}
      data-pending={pending ? "" : undefined}
      data-invalid={invalid ? "" : undefined}
      className={cn(
        "flex min-h-row w-full items-center gap-2 text-left text-body transition-colors duration-instant ease-out focus-visible:ring-inset disabled:pointer-events-none disabled:opacity-50 data-pending:pointer-events-none data-pending:opacity-40 motion-reduce:transition-none",
        card ? "rounded-group bg-tile" : "rounded-none",
        spread
          ? FACE_SPREAD
          : cn(FACE, "data-selected:bg-selected data-selected:text-selected-foreground"),
        leading === undefined ? "px-4" : "pr-4",
        className,
      )}
    >
      {leading !== undefined && (
        <span aria-hidden className="flex size-target shrink-0 items-center justify-center">
          {leading}
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col py-2">
        {typeof title === "string" ? (
          <span className={cn("line-clamp-2 break-words", invalid && "text-destructive")}>
            {title}
          </span>
        ) : (
          title
        )}
        {subtitle !== undefined && (
          <span className="tabular truncate text-caption text-muted-foreground">{subtitle}</span>
        )}
      </span>
      {trailing !== undefined && (
        <span className="flex shrink-0 items-center gap-1 text-label text-muted-foreground">
          {trailing}
        </span>
      )}
      {pending && (
        <Spinner aria-hidden role="presentation" aria-label={undefined} className="shrink-0" />
      )}
    </Pressable>
  );
}
