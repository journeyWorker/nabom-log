import { AlertDialog as AlertDialogPrimitive } from "@base-ui/react/alert-dialog";
import { useRef } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogPortal,
  AlertDialogTitle,
} from "./alert-dialog.tsx";

export interface ConfirmAction {
  readonly label: string;
  /** What the choice does, in one line under the button. */
  readonly detail?: string;
  readonly onClick: () => void;
}

export interface ConfirmDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly title: string;
  /** What is lost, in one sentence. */
  readonly detail?: string;
  readonly actions: ReadonlyArray<ConfirmAction>;
  /** The button that drops the choice and keeps things as they are. */
  readonly cancelLabel: string;
}

/**
 * Asks before what cannot be undone. The title names the act and the object, each button repeats its verb, and the
 * way out is one button that changes nothing. It is shadcn's `AlertDialog` (its header, footer and buttons) with the
 * footer stacked, so that a question with two acts (this day only, all of them) reads as two full-width buttons each
 * with its line. The shell is ours: it grows from 0.96 in 150ms and leaves in 100ms (CSS transitions on Base UI's
 * `data-starting-style` and `data-ending-style`; none when motion is reduced), where shadcn's has its own animation
 * classes. The `group` and `data-size` on the panel are what the shadcn parts look for.
 *
 * It is an alert dialog: the focus goes to the panel (not to a button that does the act), stays inside and goes back
 * to what had it, Esc and `취소` close it, and a tap outside the panel does not (a question that is asked is answered).
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  detail,
  actions,
  cancelLabel,
}: ConfirmDialogProps) {
  const panel = useRef<HTMLDivElement>(null);
  return (
    <AlertDialog open={open} onOpenChange={(next) => onOpenChange(next)}>
      <AlertDialogPortal>
        <AlertDialogPrimitive.Backdrop className="fixed inset-0 z-50 bg-scrim transition-opacity duration-150 ease-out data-ending-style:opacity-0 data-ending-style:duration-100 data-ending-style:ease-in data-starting-style:opacity-0 motion-reduce:transition-none" />
        <AlertDialogPrimitive.Viewport className="fixed top-0 left-0 z-50 flex h-dvh w-full items-center justify-center p-page">
          <AlertDialogPrimitive.Popup
            ref={panel}
            initialFocus={panel}
            data-size="default"
            className="group/alert-dialog-content relative grid w-full max-w-sm gap-6 rounded-lg bg-popover p-6 text-popover-foreground ring-1 ring-foreground/5 transition-[scale,opacity] duration-150 ease-out outline-none data-ending-style:scale-98 data-ending-style:opacity-0 data-ending-style:duration-100 data-ending-style:ease-in data-starting-style:scale-96 data-starting-style:opacity-0 motion-reduce:transition-none"
          >
            <AlertDialogHeader className="place-items-start text-left">
              <AlertDialogTitle className="text-title font-bold">{title}</AlertDialogTitle>
              {detail !== undefined && <AlertDialogDescription>{detail}</AlertDialogDescription>}
            </AlertDialogHeader>
            <AlertDialogFooter className="flex-col gap-3 sm:flex-col sm:justify-start">
              {actions.map((action) => (
                <div key={action.label} className="flex flex-col gap-1">
                  <AlertDialogAction
                    variant="destructive"
                    size="touch"
                    className="w-full"
                    onClick={action.onClick}
                  >
                    {action.label}
                  </AlertDialogAction>
                  {action.detail !== undefined && (
                    <p className="px-2 text-center text-caption text-muted-foreground">
                      {action.detail}
                    </p>
                  )}
                </div>
              ))}
              <AlertDialogCancel variant="ghost" size="touch" className="w-full">
                {cancelLabel}
              </AlertDialogCancel>
            </AlertDialogFooter>
          </AlertDialogPrimitive.Popup>
        </AlertDialogPrimitive.Viewport>
      </AlertDialogPortal>
    </AlertDialog>
  );
}
