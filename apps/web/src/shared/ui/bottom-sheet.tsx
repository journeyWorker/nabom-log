import { cn } from "../lib/classes/index.ts";
import { useLayerEntry } from "../lib/history/index.ts";
import { AnimatePresence, motion, useIsPresent } from "motion/react";
import { Dialog as DialogPrimitive } from "radix-ui";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  lastPressedBox,
  placeBeside,
  useVisibleArea,
  useWindowClass,
  watchPresses,
  type Box,
} from "../lib/window/index.ts";
import {
  DURATIONS,
  EASES,
  SHEET_MAX_SHARE,
  useSheetDrag,
  useSheetFit,
  useReducedMotion,
} from "./motion/index.ts";
import { useFocusReturn } from "./focus-return.ts";
import { keepToasts } from "./toast.tsx";

/** The width of the small window a sheet is from 600px. */
const WINDOW_WIDTH = 360;

watchPresses();

/** A style with the sheet's own custom properties. */
type SheetStyle = CSSProperties &
  Partial<Record<`--sheet-${"left" | "top" | "bottom" | "max" | "keyboard-inset"}`, string>>;

/**
 * Where the small window stands, as the custom properties the style reads (`--sheet-left`, `--sheet-top`,
 * `--sheet-bottom`, `--sheet-max`): beside what was pressed when the sheet opened, and again when the window is folded,
 * unfolded or turned while it is open. Under 600px the properties are not read.
 */
function useWindowPlace(open: boolean): SheetStyle {
  const [style, setStyle] = useState<SheetStyle>({});
  /* measured as the sheet is first drawn open, before what that drawing changes on the page */
  const [pressed, setPressed] = useState<{ readonly at: Box | undefined }>();
  if (open && pressed === undefined) setPressed({ at: lastPressedBox() });
  if (!open && pressed !== undefined) setPressed(undefined);
  useEffect(() => {
    if (!open) return undefined;
    const place = (): void => {
      const where = placeBeside(
        pressed?.at,
        { width: window.innerWidth, height: window.innerHeight },
        WINDOW_WIDTH,
      );
      setStyle({
        "--sheet-left": `${where.left}px`,
        "--sheet-top": where.top === undefined ? "auto" : `${where.top}px`,
        "--sheet-bottom": where.bottom === undefined ? "auto" : `${where.bottom}px`,
        "--sheet-max": `${where.maxHeight}px`,
      });
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [open, pressed]);
  return style;
}

/**
 * The title of a sheet (Avara `drawer`'s head): what the sheet is for, which names it for a reader (Radix
 * `Dialog.Title`). Every sheet's body has one, shown or `sr-only` when the sheet has no heading of its own.
 */
export function DrawerTitle({ className, ...props }: ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      data-slot="drawer-title"
      className={cn("text-base font-medium text-foreground", className)}
      {...props}
    />
  );
}

/**
 * The sheet of this app on the bottom edge: Avara's `ui-sheet` (side bottom) on Radix `Dialog`, with the head and the
 * room of Avara's `drawer` bottom sheet. It is the width of the phone column, round at the top (`sheet`, 28px), with the
 * handle, the safe area and the page's side padding; `stage-overlay` dims the page without blur. Many places open one, so the
 * shape is written once.
 *
 * Radix gives what a modal layer is: the focus goes in and comes back to what had it, it stays inside, Esc and a press on
 * the scrim close it, the page behind is locked and hidden from a reader. The focus goes to the sheet itself, not to its
 * first field, unless a field of it takes it (`autoFocus`). A reader names the sheet by its title (`DrawerTitle`) and,
 * when it has one, says its `description` after it: what the sheet holds now, which is not drawn. The sheet and its
 * scrim are in portals on `<body>` marked `data-top-layer`: a page (`PageShell`) makes all that is outside it inert,
 * and this is the way to say a layer is to be left alone. A toast over it is not outside it (`keepToasts`): its undo is
 * pressed without the sheet closing.
 *
 * What is not Radix's, here: the drag down that closes it (`useSheetDrag`, motion's drag); the soft keyboard, which the
 * sheet stands on (VisualViewport: the sheet is lifted by what the keyboard covers, with the `translate` property, which
 * does not transition, and is at most 90% of what is left above it; the field that has the focus is scrolled into view
 * in the body); the body's height, which slides when its content changes (`useSheetFit`, which also tells the toast
 * where the sheet's upper edge is). It comes up in 200ms ease-out and goes down in 150ms ease-in, from where a drag has
 * left it; with reduced motion it is there and gone at once. From 600px it is not a sheet but a small window, 360px
 * wide, beside what was pressed (`placeBeside`), that fades in and out and is not dragged.
 */
export function BottomSheet({
  open,
  onOpenChange,
  description,
  children,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  /** What the sheet holds now (the time of the time sheet), said by a reader after the title (Radix `Dialog.Description`). */
  readonly description?: string | undefined;
  readonly children: ReactNode;
}) {
  const reduce = useReducedMotion();
  const wide = useWindowClass().columns > 1;
  const window_ = useWindowPlace(open);
  const { keyboard } = useVisibleArea();
  const [panel, setPanel] = useState<HTMLDivElement | null>(null);
  const body = useRef<HTMLDivElement>(null);
  const handle = useRef<HTMLDivElement>(null);
  const close = useCallback(() => onOpenChange(false), [onOpenChange]);
  const giveBack = useFocusReturn(open);
  const drag = useSheetDrag({ panel, handle, enabled: !wide, onClose: close });
  /* the browser's and the phone's back close it as Esc does (`useLayerEntry`) */
  useLayerEntry(open, close);

  /* the keyboard came up over a field of the sheet: the field is scrolled into view in the body once the sheet has risen */
  useEffect(() => {
    if (!open || keyboard === 0) return undefined;
    const frame = requestAnimationFrame(() => {
      const focused = document.activeElement;
      if (focused instanceof HTMLElement && body.current?.contains(focused) === true)
        focused.scrollIntoView({ block: "nearest" });
    });
    return () => cancelAnimationFrame(frame);
  }, [open, keyboard]);

  const enter = { duration: reduce ? DURATIONS.fast : DURATIONS.base, ease: EASES.enter };
  const leave = { duration: reduce ? DURATIONS.instant : DURATIONS.fast, ease: EASES.exit };
  const fades = wide || reduce;
  const away = fades ? { opacity: 0, transition: leave } : { y: "100%", transition: leave };
  const placed: SheetStyle = { ...window_, "--sheet-keyboard-inset": `${keyboard}px` };
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open && (
          /* each part is put on `<body>` by itself: a page (`PageShell`) makes all that is outside it inert, and
             `data-top-layer` marks a layer it leaves alone */
          <DialogPrimitive.Portal forceMount>
            <DialogPrimitive.Overlay forceMount asChild>
              <motion.div
                data-top-layer=""
                className="fixed inset-0 z-50 bg-stage-overlay"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1, transition: enter }}
                exit={{ opacity: 0, transition: leave }}
              />
            </DialogPrimitive.Overlay>
            <div
              data-top-layer=""
              style={placed}
              className="pointer-events-none fixed inset-0 z-50 flex items-end justify-center two:block"
            >
              <DialogPrimitive.Content
                forceMount
                asChild
                /* Radix points `aria-describedby` at its `Dialog.Description`, which only a sheet with a description has */
                {...(description === undefined ? { "aria-describedby": undefined } : {})}
                onOpenAutoFocus={(event) => {
                  /* a field that has autofocus keeps it; otherwise the sheet itself takes the focus, not its first field */
                  event.preventDefault();
                  if (panel !== null && !panel.contains(document.activeElement)) panel.focus();
                }}
                onCloseAutoFocus={giveBack}
                onInteractOutside={keepToasts}
              >
                <motion.div
                  ref={setPanel}
                  {...drag}
                  initial={fades ? { opacity: 0 } : { y: "100%" }}
                  animate={fades ? { opacity: 1, transition: enter } : { y: 0, transition: enter }}
                  exit={away}
                  style={{
                    maxHeight: `calc((100% - var(--sheet-keyboard-inset)) * ${SHEET_MAX_SHARE})`,
                  }}
                  className="pointer-events-auto relative flex w-full max-w-md touch-none flex-col overflow-hidden rounded-t-sheet border border-b-0 border-border bg-popover bg-clip-padding pb-[max(0px,calc(env(safe-area-inset-bottom)-var(--sheet-keyboard-inset)))] text-sm text-popover-foreground shadow-float outline-none translate-y-[calc(var(--sheet-keyboard-inset)*-1)] two:absolute two:top-(--sheet-top) two:bottom-(--sheet-bottom) two:left-(--sheet-left) two:w-90 two:max-w-90 two:max-h-(--sheet-max)! two:translate-y-0 two:rounded-sheet two:border-b two:pb-0"
                >
                  <div
                    ref={handle}
                    aria-hidden
                    className="flex h-target shrink-0 cursor-grab items-center justify-center select-none active:cursor-grabbing two:hidden"
                  >
                    <span className="h-1 w-9 rounded-full bg-input" />
                  </div>
                  {/* said, not drawn: a hidden element still describes what points at it */}
                  {description !== undefined && (
                    <DialogPrimitive.Description hidden>{description}</DialogPrimitive.Description>
                  )}
                  <SheetBody panel={panel} body={body}>
                    {children}
                  </SheetBody>
                </motion.div>
              </DialogPrimitive.Content>
            </div>
          </DialogPrimitive.Portal>
        )}
      </AnimatePresence>
    </DialogPrimitive.Root>
  );
}

function SheetBody({
  panel,
  body,
  children,
}: {
  readonly panel: HTMLDivElement | null;
  readonly body: React.RefObject<HTMLDivElement | null>;
  readonly children: ReactNode;
}) {
  const content = useRef<HTMLDivElement>(null);
  /* the body follows its content's height, sliding when it changes; the toast is told where the sheet will end.
     A sheet on its way out has given its height back from the moment it started to go. */
  const height = useSheetFit(panel, body, content, useIsPresent());
  return (
    <motion.div
      ref={body}
      style={{ height }}
      className="min-h-0 touch-auto overflow-y-auto overscroll-contain"
    >
      <div ref={content} className="px-margin pb-6 two:pt-4">
        {children}
      </div>
    </motion.div>
  );
}
