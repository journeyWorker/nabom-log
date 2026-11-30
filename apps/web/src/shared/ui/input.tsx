import * as React from "react";
import { cn } from "../lib/classes/index.ts";

/**
 * A one-line field: Avara's `input` (default) in the product's tokens. A sheet of paper (`card`) with the 1px `border`
 * edge and the `control` corner; while it has the focus the edge is `ring` and a soft ring of it stands around; when it
 * is wrong (`aria-invalid`) the edge and the ring are `destructive`. 44px tall, and the text is 16px at every width (a
 * smaller one makes iOS Safari zoom in).
 */
function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-target w-full min-w-0 rounded-control border border-border bg-card px-4 text-base shadow-raised transition-[border-color,box-shadow] duration-fast ease-out outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-4 focus-visible:ring-ring/25 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-4 aria-invalid:ring-destructive/10 motion-reduce:transition-none",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
