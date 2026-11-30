import * as React from "react";
import { cn } from "../lib/classes/index.ts";

/** A field of several lines, with the face and the edge of `Input` (Avara has no field of several lines of its own). */
function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex field-sizing-content min-h-16 w-full resize-none rounded-control border border-border bg-card px-4 py-3 text-base shadow-raised transition-[border-color,box-shadow] duration-fast ease-out outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-4 focus-visible:ring-ring/25 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-4 aria-invalid:ring-destructive/10 motion-reduce:transition-none",
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };
