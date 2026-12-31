import { Duration } from "effect";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { m } from "../i18n/index.ts";
import { afterDelay, nowMillis } from "../runtime/index.ts";
import { DURATIONS, EASES, useFootCover, useReducedMotion } from "./motion/index.ts";

export interface ToastMessage {
  readonly message: string;
  /** An undo or a way on: the toast stays at least 6s and while the finger or focus is on it. */
  readonly action?: { readonly label: string; readonly onClick: () => void };
  /** How long it stays, in ms, when it is not the usual (the line that says a to-do was left as done today: 4s). */
  readonly timeout?: number;
}

const DEFAULT_TIMEOUT = Duration.seconds(5);
const ACTION_TIMEOUT = Duration.seconds(6);
/** How many are seen at once; the next waits for one of them to go. */
const SHOWN = 2;

/** What marks the region, so a layer over the screen (a sheet, a dialog) does not take a press on a toast for one outside it. */
const REGION = "data-toast-region";

interface Toast extends ToastMessage {
  readonly id: number;
  /** ms left to stay; the clock stands while the finger or the focus is on the region. */
  left: number;
  since: number;
  stop: (() => void) | undefined;
}

/*
 * The store of Avara's `sonner` (`sonner-store`): the toasts live in the module, so `showToast` is a function any code
 * calls (a model, a sync), and the one region subscribes to it.
 */
let toasts: ReadonlyArray<Toast> = [];
let held = false;
let next = 0;
const listeners = new Set<() => void>();

const publish = (list: ReadonlyArray<Toast>): void => {
  toasts = list;
  for (const listener of listeners) listener();
};

const dismiss = (id: number): void => {
  const toast = toasts.find((each) => each.id === id);
  toast?.stop?.();
  publish(toasts.filter((each) => each.id !== id));
};

const run = (toast: Toast): void => {
  toast.since = nowMillis();
  toast.stop = afterDelay(Duration.millis(toast.left), () => dismiss(toast.id));
};

/** The clocks stand while the region is held (a finger, a pointer or the focus on it) and go on from where they were. */
const hold = (on: boolean): void => {
  if (on === held) return;
  held = on;
  for (const toast of toasts) {
    if (on) {
      toast.stop?.();
      toast.stop = undefined;
      toast.left = Math.max(0, toast.left - (nowMillis() - toast.since));
    } else run(toast);
  }
};

export const showToast = (content: ToastMessage): void => {
  next += 1;
  const toast: Toast = {
    ...content,
    id: next,
    left:
      content.timeout ??
      Duration.toMillis(content.action === undefined ? DEFAULT_TIMEOUT : ACTION_TIMEOUT),
    since: nowMillis(),
    stop: undefined,
  };
  if (!held) run(toast);
  publish([toast, ...toasts]);
};

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/**
 * For the overlays (`onInteractOutside` of a Radix dialog): a press or a focus on a toast is not one outside the layer,
 * so the undo of a toast that stands over an open sheet does not close the sheet.
 */
export const keepToasts = (event: {
  readonly target: EventTarget | null;
  preventDefault: () => void;
}): void => {
  if (event.target instanceof Element && event.target.closest(`[${REGION}]`) !== null)
    event.preventDefault();
};

/**
 * One region for the whole app, on the tab bar's upper edge (so the head and the way back stay free): Avara's `sonner`
 * as an ink pill of one line and at most one button. While something stands over the foot (an open bottom sheet, the
 * evening question that floats over the foot of the day: `useFootCover`) it sits on that thing's upper edge instead, so
 * the undo is never behind it and never over its buttons. A toast comes in from 12px below in 150ms ease-out and leaves in
 * 100ms ease-in (at once when motion is reduced). At most two are seen, one above the other and not stacked. The region
 * is a polite live region, which a modal layer does not hide from a reader (Radix leaves `aria-live` alone), and a toast
 * is read as a status; F6 moves the focus to it.
 */
export function Toasts() {
  const list = useSyncExternalStore(
    subscribe,
    () => toasts,
    () => toasts,
  );
  const cover = useFootCover();
  const reduce = useReducedMotion();
  const region = useRef<HTMLElement>(null);
  useEffect(() => {
    const key = (event: KeyboardEvent): void => {
      if (event.key !== "F6" || toasts.length === 0) return;
      event.preventDefault();
      region.current?.focus();
    };
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("keydown", key);
      /* a toast lives in the region: with the region gone (the app is gone) so are they */
      for (const toast of toasts) toast.stop?.();
      held = false;
      publish([]);
    };
  }, []);
  /* on `<body>`: a page (`PageShell`) makes all behind it inert, and a toast over it, with its button, is not behind */
  return createPortal(
    <section
      ref={region}
      tabIndex={-1}
      aria-label={m.common_app_name()}
      aria-live="polite"
      data-top-layer=""
      {...{ [REGION]: "" }}
      onPointerEnter={() => hold(true)}
      onPointerLeave={() => hold(false)}
      onFocus={() => hold(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) hold(false);
      }}
      style={cover > 0 ? { bottom: cover } : undefined}
      className={`pointer-events-none fixed inset-x-margin z-60 mx-auto mb-2 max-w-md outline-none ${cover > 0 ? "" : "bottom-above-bar"}`}
    >
      <ol className="flex flex-col gap-2">
        <AnimatePresence initial={false}>
          {list.slice(0, SHOWN).map((toast) => (
            <motion.li
              key={toast.id}
              role="status"
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12 }}
              animate={{
                opacity: 1,
                ...(reduce ? {} : { y: 0 }),
                transition: { duration: DURATIONS.fast, ease: EASES.enter },
              }}
              exit={{
                opacity: 0,
                transition: { duration: DURATIONS.instant, ease: EASES.exit },
              }}
              className="pointer-events-auto flex min-h-target items-center gap-3 rounded-surface bg-pen py-2 pr-2 pl-4 text-label text-background shadow-overlay"
            >
              <span className="flex-1">{toast.message}</span>
              {toast.action !== undefined && (
                <button
                  type="button"
                  onClick={() => {
                    toast.action?.onClick();
                    dismiss(toast.id);
                    // the button goes with the focus the press gave it, and an element taken out of the page says no `blur`: the clocks would stand for good
                    hold(false);
                  }}
                  className="inline-flex h-target items-center rounded-full px-4 text-label font-bold text-background underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-background active:bg-background/20"
                >
                  {toast.action.label}
                </button>
              )}
            </motion.li>
          ))}
        </AnimatePresence>
      </ol>
    </section>,
    document.body,
  );
}
