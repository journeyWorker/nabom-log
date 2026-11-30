import { Avatar as AvatarPrimitive } from "radix-ui";
import { cn } from "../lib/classes/index.ts";

/**
 * Avara's `ui-avatar` (Radix `Avatar`) in the product's tokens: the round face of a person. The account has no picture,
 * so what is drawn is the first letter of the name on the brand's pale face; it is a picture of the name beside it, and a
 * reader is told nothing of it.
 */
export function Avatar({
  name,
  className,
}: {
  readonly name: string;
  readonly className?: string;
}) {
  return (
    <AvatarPrimitive.Root
      aria-hidden
      data-slot="avatar"
      className={cn("relative flex size-14 shrink-0 overflow-hidden rounded-full", className)}
    >
      <AvatarPrimitive.Fallback className="flex size-full items-center justify-center rounded-full bg-brand/15 text-title font-bold text-foreground">
        {new Intl.Segmenter("ko").segment(name.trim())[Symbol.iterator]().next().value?.segment ??
          ""}
      </AvatarPrimitive.Fallback>
    </AvatarPrimitive.Root>
  );
}
