import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer";
import { motion } from "motion/react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { lastPressedBox, placeBeside, watchPresses } from "../lib/window/index.ts";
import { Drawer, DrawerOverlay, DrawerPortal } from "./drawer.tsx";
import { SHEET_MAX_SHARE, useSheetFit } from "./motion/index.ts";

/** The width of the small window a sheet is from 600px. */
const WINDOW_WIDTH = 360;

watchPresses();

/**
 * Where the small window stands, as the custom properties the style reads (`--sheet-left`, `--sheet-top`,
 * `--sheet-bottom`, `--sheet-max`): beside what was pressed when the sheet opened, and again when the window is folded,
 * unfolded or turned while it is open. Under 600px the properties are not read.
 */
function useWindowPlace(open: boolean): CSSProperties {
  const [style, setStyle] = useState<CSSProperties>({});
  const pressedAt = useRef<DOMRect | undefined>(undefined);
  if (open && pressedAt.current === undefined) pressedAt.current = lastPressedBox();
  if (!open) pressedAt.current = undefined;
  useEffect(() => {
    if (!open) return undefined;
    const place = (): void => {
      const where = placeBeside(
        pressedAt.current,
        { width: window.innerWidth, height: window.innerHeight },
        WINDOW_WIDTH,
      );
      setStyle({
        "--sheet-left": `${where.left}px`,
        "--sheet-top": where.top === undefined ? "auto" : `${where.top}px`,
        "--sheet-bottom": where.bottom === undefined ? "auto" : `${where.bottom}px`,
        "--sheet-max": `${where.maxHeight}px`,
      } as CSSProperties);
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [open]);
  return style;
}

/**
 * The sheet of this app on the bottom edge: the width of the phone column, round at the top, with the handle, the
 * safe area and the page's side padding. Six places open one, so the shape is written once. The body names itself
 * with a `DrawerTitle` (shown, or `sr-only` when the sheet has no heading of its own): Base UI names the sheet by it.
 *
 * It stands on Base UI's `Drawer` (shadcn's `drawer.tsx` has the root, the portal and the scrim): focus goes in and
 * comes back to what had it, Esc and a tap on the scrim close it, the page behind is locked, and a drag down
 * anywhere on it closes it. A body that scrolls and a sheet that is swiped do not fight: a drag that starts on a
 * body that is scrolled down scrolls it, and one that starts at its top swipes the sheet. `VirtualKeyboardProvider`
 * scrolls the focused field into view in the body and gives `--drawer-keyboard-inset`; the sheet is lifted by that
 * much (the `translate` property, which does not transition, so the keyboard's own measuring sees it at once), so its
 * bottom edge is on top of the keyboard and it is at most 90% of what is left above it.
 *
 * The sheet is in a portal on `<body>` marked `data-top-layer`: a page (`PageShell`) makes all that is outside it
 * inert, and this is the way to say a layer is to be left alone. Base UI's
 * thresholds are its own: a release closes past 50% of the sheet's height (not 30%) or faster than 500px/s.
 *
 * The movement is CSS transitions on `transform` and `opacity` (Base UI moves the sheet by its own swipe variables,
 * so this is the one place the movement is not `motion`; docs/design/system/motion.md): 200ms ease-out in, 150ms
 * ease-in out, and the finger's release speed shortens the way out. From 600px it is not a sheet but a small window,
 * 360px wide, beside what was pressed (`placeBeside`): the same element, its style changed, so what is in it stays. What is not Base UI's: the body's height slides
 * when its content changes (`useSheetFit`, which also tells the toast where the sheet's upper edge is).
 */
export function BottomSheet({
  open,
  onOpenChange,
  children,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly children: ReactNode;
}) {
  const popup = useRef<HTMLDivElement | null>(null);
  const window_ = useWindowPlace(open);
  const [panel, setPanel] = useState<HTMLDivElement | null>(null);
  const take = useCallback((element: HTMLDivElement | null) => {
    popup.current = element;
    setPanel(element);
  }, []);
  return (
    <Drawer open={open} onOpenChange={(next) => onOpenChange(next)}>
      <DrawerPrimitive.VirtualKeyboardProvider>
        {/* a page (`PageShell`) makes all that is outside it inert; this is a top layer it leaves alone */}
        <DrawerPortal data-top-layer="">
          <DrawerOverlay className="bg-scrim duration-150 ease-out supports-backdrop-filter:backdrop-blur-none motion-reduce:transition-none data-ending-style:duration-[max(75ms,calc(var(--drawer-swipe-strength)*100ms))] data-ending-style:ease-in" />
          <DrawerPrimitive.Viewport
            style={window_}
            className="fixed inset-0 z-50 flex touch-none items-end justify-center two:block"
          >
            <DrawerPrimitive.Popup
              ref={take}
              /* a field that has autofocus keeps it; otherwise the sheet itself takes the focus, not its first field */
              initialFocus={() => {
                const sheet = popup.current;
                if (sheet === null) return true;
                return sheet.contains(sheet.ownerDocument.activeElement) ? false : sheet;
              }}
              style={{
                maxHeight: `calc((100% - var(--drawer-keyboard-inset, 0px)) * ${SHEET_MAX_SHARE})`,
              }}
              className="two:absolute two:top-(--sheet-top) two:bottom-(--sheet-bottom) two:left-(--sheet-left) two:w-90 two:max-w-90 two:max-h-(--sheet-max)! two:rounded-sheet two:border two:data-starting-style:transform-none two:data-ending-style:transform-none pb-[max(0px,calc(env(safe-area-inset-bottom)-var(--drawer-keyboard-inset,0px)))] relative flex w-full max-w-md touch-none flex-col rounded-t-2xl border-t bg-popover bg-clip-padding text-sm text-popover-foreground shadow-lg transition-[transform,opacity] duration-200 ease-out outline-none translate-y-[calc(var(--drawer-keyboard-inset,0px)*-1)] transform-[translate3d(0,var(--drawer-swipe-movement-y),0)] will-change-transform data-ending-style:transform-[translate3d(0,100%,0)] data-ending-style:opacity-0 data-ending-style:duration-[max(75ms,calc(var(--drawer-swipe-strength)*150ms))] data-ending-style:ease-in data-starting-style:transform-[translate3d(0,100%,0)] data-starting-style:opacity-0 data-swiping:duration-0 motion-reduce:transition-none"
            >
              <div
                aria-hidden
                className="flex h-target shrink-0 cursor-grab select-none items-center justify-center two:hidden"
              >
                <span className="h-1 w-9 rounded-full bg-input" />
              </div>
              <SheetBody panel={panel} active={open}>
                {children}
              </SheetBody>
            </DrawerPrimitive.Popup>
          </DrawerPrimitive.Viewport>
        </DrawerPortal>
      </DrawerPrimitive.VirtualKeyboardProvider>
    </Drawer>
  );
}

function SheetBody({
  panel,
  active,
  children,
}: {
  readonly panel: HTMLDivElement | null;
  readonly active: boolean;
  readonly children: ReactNode;
}) {
  const body = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  /* the body follows its content's height, sliding when it changes; the toast is told where the sheet will end */
  const height = useSheetFit(panel, body, content, active);
  return (
    <DrawerPrimitive.Content className="flex min-h-0 flex-col">
      <motion.div
        ref={body}
        style={{ height }}
        className="min-h-0 touch-auto overflow-y-auto overscroll-contain"
      >
        <div ref={content} className="px-page pb-6">
          {children}
        </div>
      </motion.div>
    </DrawerPrimitive.Content>
  );
}
