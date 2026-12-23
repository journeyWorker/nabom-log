import { CircleAlertIcon } from "lucide-react";
import { AlertDialog } from "radix-ui";
import { useRef } from "react";
import { useLayerEntry } from "../lib/history/index.ts";
import { useFocusReturn } from "./focus-return.ts";
import { Button } from "./waiting-button.tsx";

export interface ConfirmAction {
  readonly label: string;
  /** What the choice does, in one line under the button. */
  readonly detail?: string;
  readonly onClick: () => void;
  /** The act is waiting for what it asked (the device keeping a write): its button takes no press and says it waits. */
  readonly pending?: boolean;
}

export interface ConfirmDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly title: string;
  /** What is lost, in one sentence. */
  readonly detail?: string | undefined;
  readonly actions: ReadonlyArray<ConfirmAction>;
  /** The button that drops the choice and keeps things as they are. */
  readonly cancelLabel: string;
  /**
   * Whether the open question has an entry of its own in the history, as every layer has (the browser's back is the way
   * out). Off for a question the browser's back put (`useLeaveAsk`): no press put it, that back is the router's, and an
   * entry added with no press would be skipped by Chrome's back.
   */
  readonly entry?: boolean;
  /** The closed question has left the screen and given the focus back: a caller that moves the focus on does it now. */
  readonly onClosed?: (() => void) | undefined;
}

/** Comes in from 0.96 in 150ms, leaves to 0.98 in 100ms. Reduced motion keeps only the fade. */
const MOVE =
  "reduce-fade duration-fast ease-out data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:duration-instant data-[state=closed]:ease-in";

/**
 * Asks before what cannot be undone: Avara's `modal` (confirmation) on Radix `AlertDialog`. A small card in the middle
 * with the mark of a warning on a `destructive` tint, the title that names the act and the object, the line of what is
 * lost, and the buttons: each act repeats its verb, and the way out is one button that changes nothing. One act stands
 * beside the way out, as Avara has it, in two columns of one width (the two answers weigh the same); two acts (this day
 * only, all of them) are stacked full width, each with its line.
 *
 * It is an alert dialog: the focus goes to the card (not to a button that does the act), stays inside and goes back to
 * what had it, Esc, the browser's and the phone's back and the way out close it, and a press outside the card does not
 * (a question that is asked is answered). `stage-overlay` dims the page without blur.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  detail,
  actions,
  cancelLabel,
  entry = true,
  onClosed,
}: ConfirmDialogProps) {
  const panel = useRef<HTMLDivElement>(null);
  const giveBack = useFocusReturn(open);
  useLayerEntry(open && entry, () => onOpenChange(false));
  const side = actions.length === 1 && actions[0]?.detail === undefined;
  const cancel = (
    <AlertDialog.Cancel asChild>
      <Button variant={side ? "outline" : "ghost"} size="touch" className="w-full">
        {cancelLabel}
      </Button>
    </AlertDialog.Cancel>
  );
  return (
    <AlertDialog.Root open={open} onOpenChange={onOpenChange}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className={`fixed inset-0 z-50 bg-stage-overlay ${MOVE}`} />
        <AlertDialog.Content
          ref={panel}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            panel.current?.focus();
          }}
          onCloseAutoFocus={(event) => {
            giveBack(event);
            if (onClosed !== undefined) window.setTimeout(onClosed);
          }}
          {...(detail === undefined ? { "aria-describedby": undefined } : {})}
          className={`fixed top-1/2 left-1/2 z-50 flex w-[calc(100%-2*var(--space-margin))] max-w-sm -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-5 rounded-surface border border-border bg-popover p-6 text-center text-popover-foreground shadow-xl outline-none data-[state=open]:zoom-in-96 data-[state=closed]:zoom-out-98 ${MOVE}`}
        >
          <span
            aria-hidden
            className="flex size-14 items-center justify-center rounded-surface border border-destructive/20 bg-destructive/10 text-destructive"
          >
            <CircleAlertIcon className="size-7" />
          </span>
          <div className="flex flex-col gap-2">
            <AlertDialog.Title className="text-title font-bold">{title}</AlertDialog.Title>
            {detail !== undefined && (
              <AlertDialog.Description className="text-label text-muted-foreground">
                {detail}
              </AlertDialog.Description>
            )}
          </div>
          <div className={side ? "grid w-full grid-cols-2 gap-3" : "flex w-full flex-col gap-3"}>
            {side && cancel}
            {actions.map((action) => (
              <div key={action.label} className="flex min-w-0 flex-col gap-1">
                {/* the act is the caller's to finish: it closes the dialog when it is done, or keeps it while it waits */}
                <Button
                  variant="destructive"
                  size="touch"
                  className="w-full"
                  pending={action.pending === true}
                  onClick={action.onClick}
                >
                  {action.label}
                </Button>
                {action.detail !== undefined && (
                  <p className="px-2 text-caption text-muted-foreground">{action.detail}</p>
                )}
              </div>
            ))}
            {!side && cancel}
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
