import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { cn } from "cn";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

/**
 * How tall what the person can see is, as a style for the layer. iOS Safari does not shrink the layout viewport for
 * the keyboard, so a layer fixed to `bottom: 0` goes behind it; the VisualViewport API tells what is left. Until it
 * has told (and where there is none) the layer is as tall as the dynamic viewport.
 */
function useVisibleHeight(): CSSProperties {
  const [height, setHeight] = useState<number | undefined>(undefined);
  useEffect(() => {
    // a browser without the API (and jsdom) answers undefined, an old one null
    const viewport: VisualViewport | null | undefined = window.visualViewport;
    if (!viewport) return undefined;
    const update = (): void => setHeight(viewport.height);
    update();
    viewport.addEventListener("resize", update);
    return () => viewport.removeEventListener("resize", update);
  }, []);
  return {
    "--visual-viewport-height": height === undefined ? "100dvh" : `${height}px`,
  } as CSSProperties;
}

function Layer({
  still,
  above,
  className,
  children,
  ...props
}: Omit<DialogPrimitive.Popup.Props, "className" | "children" | "render"> & {
  readonly still: boolean;
  readonly above: boolean;
  readonly className: string | undefined;
  readonly children: ReactNode;
}) {
  const style = useVisibleHeight();
  const popup = useRef<HTMLDivElement>(null);
  return (
    <DialogPrimitive.Viewport
      style={style}
      /* above the tab bar (`z-30`), under a page (`z-40`, `PageShell`) unless it is `above` (opened from a page: a photo large over the look back): the bar is hidden from a reader while the
         layer is open, and a bar that is seen and cannot be pressed is not left showing, so the layer covers it */
      className={cn(
        "fixed top-0 left-0 h-(--visual-viewport-height) w-full",
        above ? "z-45" : "z-35",
      )}
    >
      <DialogPrimitive.Popup
        {...props}
        ref={popup}
        /* a reader starts at the name of the screen (a heading takes the focus with no ring drawn); Tab goes on to the way back. A layer with no title (a photo) takes the first control */
        initialFocus={() => popup.current?.querySelector<HTMLElement>("h1") ?? true}
        className={cn(
          "group/layer",
          still
            ? /* the paper is there at once; it is only kept for as long as the body takes to leave (a transition of
                 `visibility` runs with nothing to see, and Base UI keeps the popup while it runs) */
              "transition-[visibility] duration-150 data-ending-style:invisible motion-reduce:transition-none"
            : "transition-[translate] duration-200 ease-out data-ending-style:translate-x-full data-ending-style:duration-150 data-ending-style:ease-in data-starting-style:translate-x-full motion-reduce:transition-none",
          className,
        )}
      >
        {children}
      </DialogPrimitive.Popup>
    </DialogPrimitive.Viewport>
  );
}

/**
 * A screen of its own over the screen that opened it, one the person can leave with the same gesture they came with:
 * the day over the calendar, a photo large, the page of a month. It is a modal dialog: what is behind it is hidden from
 * Tab and from a reader, the focus stays inside (on the screen's title, `tabIndex` -1 and no ring; Tab goes to the way back) and goes back to what had it when
 * the layer closes, and Esc closes it (`onOpenChange(false)`). Name it with `aria-label`. `className` is the paper:
 * its size, colour and scroll.
 *
 * It comes in from the right in 200ms ease-out and leaves to the right in 150ms ease-in, by CSS transitions on
 * Base UI's `data-starting-style` and `data-ending-style`; at once when motion is reduced. A layer that is open when it
 * is drawn (a reload, back from a page) is simply there. What it shows while it leaves is what the caller still gives it.
 *
 * A `still` layer does not move: its paper covers what is behind at once and the head of the screen on it stands where
 * it will stay. What moves is the `FullLayerBody` in it, the part under the head.
 */
export function FullLayer({
  open,
  onOpenChange,
  still = false,
  above = false,
  className,
  children,
  ...props
}: Omit<DialogPrimitive.Popup.Props, "className" | "children" | "render"> & {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly still?: boolean;
  /** Over the pages too (`z-45`): the layer a page opens. */
  readonly above?: boolean;
  readonly className?: string;
  readonly children: ReactNode;
}) {
  return (
    <DialogPrimitive.Root
      open={open}
      onOpenChange={(next) => onOpenChange(next)}
      // there is nothing outside it to press
      disablePointerDismissal
    >
      {/* a page makes all that is outside it inert; a layer that is `above` was opened by a page and is not left so */}
      <DialogPrimitive.Portal {...(above ? { "data-top-layer": "" } : {})}>
        <Layer {...props} still={still} above={above} className={className}>
          {children}
        </Layer>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

/**
 * The part of a `still` `FullLayer` under its head: it comes in from the right in 200ms ease-out and leaves to the
 * right in 150ms ease-in, the head and the paper standing still. Past the right edge of the screen is `100vw`, not the
 * edge of the phone column (the layer clips there: `overflow-x-clip`).
 */
export function FullLayerBody({
  className,
  children,
}: {
  readonly className?: string;
  readonly children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "transition-[translate] duration-200 ease-out group-data-ending-style/layer:translate-x-[100vw] group-data-ending-style/layer:duration-150 group-data-ending-style/layer:ease-in group-data-starting-style/layer:translate-x-[100vw] motion-reduce:transition-none",
        className,
      )}
    >
      {children}
    </div>
  );
}
