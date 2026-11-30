import { cn } from "../lib/classes/index.ts";

/**
 * Avara's `skeleton` (rect, shimmer) in the product's tokens: the room of what is being read, a quiet `muted` block at
 * a `control` corner with a light that crosses it. It holds the size of what it stands for (`className`), so what comes
 * moves nothing (D40). With reduced motion the light is not drawn: the block stands still.
 */
function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn("relative overflow-hidden rounded-control bg-muted", className)}
      {...props}
    >
      <span
        aria-hidden
        className="absolute inset-0 -translate-x-full animate-shimmer bg-linear-to-r from-transparent via-card/70 to-transparent motion-reduce:hidden dark:via-foreground/10"
      />
    </div>
  );
}

export { Skeleton };
