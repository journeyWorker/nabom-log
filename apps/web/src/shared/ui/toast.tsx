import { Toast as ToastPrimitive } from "@base-ui/react/toast";
import { m } from "../i18n/index.ts";
import { useSheetHeight } from "./motion/index.ts";

export interface ToastMessage {
  readonly message: string;
  /** An undo or a way on: the toast stays at least 6s and while the finger or focus is on it. */
  readonly action?: { readonly label: string; readonly onClick: () => void };
  /** How long it stays, in ms, when it is not the usual (the line that says a to-do was left as done today: 4s). */
  readonly timeout?: number;
}

const DEFAULT_TIMEOUT = 5000;
const ACTION_TIMEOUT = 6000;

const manager = ToastPrimitive.createToastManager();

export const showToast = (content: ToastMessage): void => {
  const { action } = content;
  const id: string = manager.add({
    title: content.message,
    timeout: content.timeout ?? (action === undefined ? DEFAULT_TIMEOUT : ACTION_TIMEOUT),
    ...(action === undefined
      ? {}
      : {
          actionProps: {
            children: action.label,
            onClick: () => {
              action.onClick();
              manager.close(id);
            },
          },
        }),
  });
};

function ToastList() {
  const { toasts } = ToastPrimitive.useToastManager();
  return toasts.map((toast) => (
    <ToastPrimitive.Root
      key={toast.id}
      toast={toast}
      // a toast goes by itself or by its button; a swipe does not take it away
      swipeDirection={[]}
      // a toast is a word and at most one button, not a dialog to answer (and a query for a dialog finds only dialogs)
      role="status"
      className="pointer-events-auto flex min-h-target items-center gap-3 rounded-surface bg-pen py-2 pl-4 pr-2 text-label text-background shadow-overlay transition-[translate,opacity] duration-150 ease-out data-ending-style:opacity-0 data-ending-style:duration-100 data-ending-style:ease-in data-limited:hidden data-starting-style:translate-y-3 data-starting-style:opacity-0 motion-reduce:transition-none"
    >
      <ToastPrimitive.Title className="flex-1" />
      {toast.actionProps !== undefined && (
        <ToastPrimitive.Action className="inline-flex h-target items-center rounded-full px-4 text-label font-bold text-background underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-background active:bg-background/20" />
      )}
    </ToastPrimitive.Root>
  ));
}

/**
 * One region for the whole app, on the tab bar's upper edge (so the head and the way back stay free). While a bottom
 * sheet is open it sits on the sheet's upper edge instead, so the undo button is never behind the sheet. A toast
 * comes in from 12px below in 150ms ease-out and leaves in 100ms ease-in. At most two are shown. F6 moves the focus
 * to the region.
 */
export function Toasts() {
  const sheetHeight = useSheetHeight();
  return (
    <ToastPrimitive.Provider toastManager={manager} limit={2}>
      {/* a page (`PageShell`) makes all behind it inert; a toast over it, with its button, is not behind */}
      <ToastPrimitive.Portal data-top-layer="">
        <ToastPrimitive.Viewport
          aria-label={m.common_app_name()}
          style={sheetHeight > 0 ? { bottom: sheetHeight } : undefined}
          className={`pointer-events-none fixed inset-x-page z-60 mx-auto mb-2 flex max-w-md flex-col gap-2 outline-none ${sheetHeight > 0 ? "" : "bottom-above-bar"}`}
        >
          <ToastList />
        </ToastPrimitive.Viewport>
      </ToastPrimitive.Portal>
    </ToastPrimitive.Provider>
  );
}
