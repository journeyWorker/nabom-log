import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cn } from "cn";

/**
 * A button with no look of its own: what a screen draws for a row, a tile or a mark that takes a press. It has what
 * every press target has and nothing else: the focus ring (the keyboard's, not a tap's) and the 44px of the target.
 * Its shape, colour and the face of a press are the screen's, written on it as classes: `hover:` and `active:` for the
 * pointer, `group-hover:` and `group-active:` for what is inside it. The 44px is written at no specificity so that a
 * class on the button (`min-h-28`, `min-h-row`) replaces it: `cn` does not know `min-h-target` and `min-h-28` to be the
 * same property, and the later rule would win.
 */
export function Pressable({
  className,
  ...props
}: Omit<ButtonPrimitive.Props, "className"> & { readonly className?: string }) {
  return (
    <ButtonPrimitive
      data-slot="pressable"
      className={cn(
        "[:where(&)]:min-h-target [:where(&)]:min-w-target outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
      {...props}
    />
  );
}
