import { cn } from "../lib/classes/index.ts";
import { useLayerEntry } from "../lib/history/index.ts";
import { Dialog as DialogPrimitive } from "radix-ui";
import { useState, type ComponentProps, type CSSProperties, type ReactNode } from "react";
import { useVisibleArea } from "../lib/window/index.ts";
import { useFocusReturn } from "./focus-return.ts";

/**
 * A screen of its own over the screen that opened it, one the person can leave with the same gesture they came with:
 * a photo large, the page of a month. It is Avara's `dialog` at its `full` size (the whole window, no corner, no edge)
 * on Radix `Dialog`: what is behind it is hidden from Tab and from a reader, the focus stays inside (on the screen's
 * title, an `h1` with `tabIndex` -1 and no ring, or on its first control when it has none) and goes back to what had it
 * when the layer closes, and Esc and the browser's and the phone's back close it (`onOpenChange(false)`). There is nothing outside it to press. It is named by
 * `aria-label`. `className` is the paper: its colour and scroll.
 *
 * It is as tall as what the person sees (VisualViewport: iOS Safari leaves a layer fixed to the foot behind the soft
 * keyboard). It stands above the tab bar (`z-35`) and under a page (`z-40`, `PageShell`) unless it is `above`, opened from
 * a page (a photo large over the look back). It comes in from the right in 200ms ease-out and leaves to the right in
 * 150ms ease-in (Radix's `data-state` with `tw-animate-css`), faded when motion is reduced. A layer that is open when
 * it is drawn (a reload, back from a page) is simply there; a caller that mounts its layer because of a press says so
 * (`appear`), and it comes in.
 */
export function FullLayer({
  open,
  onOpenChange,
  above = false,
  appear = false,
  className,
  children,
  "aria-label": label,
  ...props
}: Omit<ComponentProps<typeof DialogPrimitive.Content>, "className" | "children" | "asChild"> & {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  /** Over the pages too (`z-45`): the layer a page opens. */
  readonly above?: boolean;
  /** Comes in although it is open when it is first drawn: the press that opens it is what mounts it. */
  readonly appear?: boolean | undefined;
  readonly "aria-label": string;
  readonly className?: string;
  readonly children: ReactNode;
}) {
  const { height } = useVisibleArea();
  const giveBack = useFocusReturn(open);
  useLayerEntry(open, () => onOpenChange(false));
  /* a page makes all that is outside it inert; a layer that is `above` was opened by a page and is not left so */
  const top = above ? { "data-top-layer": "" } : {};
  /* open from the first draw: no way in is played until it has closed once */
  const [there, setThere] = useState(open && !appear);
  if (!open && there) setThere(false);
  const seen: CSSProperties & { "--visual-viewport-height": string } = {
    "--visual-viewport-height": height === undefined ? "100dvh" : `${height}px`,
  };
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        {/* the page behind does not scroll while the layer is over it */}
        <DialogPrimitive.Overlay
          {...top}
          className={cn("fixed inset-0", above ? "z-45" : "z-35")}
        />
        <DialogPrimitive.Content
          {...props}
          {...top}
          aria-describedby={undefined}
          onOpenAutoFocus={(event) => {
            /* a reader starts at the name of the screen; Tab goes on to the way back */
            const layer = event.currentTarget;
            const title =
              layer instanceof HTMLElement ? layer.querySelector<HTMLElement>("h1") : null;
            if (title === null) return;
            event.preventDefault();
            title.focus({ preventScroll: true });
          }}
          onCloseAutoFocus={giveBack}
          /* there is nothing outside it to press (and a toast over it is not outside it) */
          onInteractOutside={(event) => event.preventDefault()}
          style={seen}
          className={cn(
            "fixed top-0 left-0 h-(--visual-viewport-height) w-full outline-none",
            above ? "z-45" : "z-35",
            there
              ? "animate-none"
              : "reduce-fade duration-base ease-out data-[state=open]:animate-in data-[state=open]:slide-in-from-right data-[state=closed]:animate-out data-[state=closed]:slide-out-to-right data-[state=closed]:duration-fast data-[state=closed]:ease-in",
          )}
        >
          <DialogPrimitive.Title className="sr-only">{label}</DialogPrimitive.Title>
          <div className={className}>{children}</div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
