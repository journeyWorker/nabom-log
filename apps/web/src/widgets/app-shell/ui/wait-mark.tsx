import { AnimatePresence, motion } from "motion/react";
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { cx } from "~/shared/lib/classes/index.ts";
import { Spinner } from "~/shared/ui/index.ts";
import { DURATIONS, EASES } from "~/shared/ui/motion/index.ts";

/** How long the paper waits for the server's answer before it shows that it is waiting (`index.html`'s own spinner waits as long). */
const SPINNER_AFTER_MS = 800;
/** Once the spinner is seen it stays this long at the least, so an answer that comes just after it does not make it blink (J-7). */
const SPINNER_HELD_MS = 300;

/** The body of the paper that is waited on (`PendingBody`), while it stands. */
let place: HTMLElement | null = null;
const listeners = new Set<() => void>();
const tell = (next: HTMLElement | null): void => {
  place = next;
  for (const listener of listeners) listener();
};
const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** `PendingBody`'s element is the place the wait is shown in, while it is drawn. */
export const waitIn = (element: HTMLElement | null): (() => void) => {
  tell(element);
  return () => {
    if (place === element) tell(null);
  };
};

/** Where the body waited on stands in the window. */
interface Box {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

interface Seen {
  /** When it began to be seen (`performance.now()`). */
  readonly at: number;
  /** Its opacity when this mark is drawn: a spinner `index.html` showed goes on from where it was. */
  readonly from: number;
}

/** When `index.html`'s spinner, which waits for the app itself (C-10), began to wait (`readBootWait`). */
let bootSince: number | undefined;

/**
 * Reads `index.html`'s spinner before the app is first drawn and replaces it (it is in `#root`; `main.tsx` asks first):
 * the app's spinner goes on from where that one is, so the one wait shows one sign, and not a sign, a blank and the sign
 * again.
 */
export const readBootWait = (): void => {
  const boot = document.querySelector<HTMLElement>("[data-slot=boot-wait]");
  if (boot === null) return;
  const started = boot.getAnimations()[0]?.startTime;
  bootSince = typeof started === "number" ? started : performance.now();
};

/** Whether `index.html`'s spinner is seen now, and how far it has come in. */
const bootSeen = (): Seen | undefined => {
  if (bootSince === undefined) return undefined;
  const now = performance.now();
  const at = bootSince + SPINNER_AFTER_MS;
  return now < at ? undefined : { at, from: Math.min(1, (now - at) / (DURATIONS.base * 1000)) };
};

/**
 * The sign that the app is waited for: a spinner with no name in the middle of the paper's empty body (`PendingBody`)
 * when the wait has lasted 800ms. It comes in over 200ms, stays 300ms at the least once seen, and goes over 150ms
 * (J-7, C-8 of the design review of #118): it stands over the paper in a layer of its own, so it can stay and fade out
 * though the frame it was in is replaced by the screen at once (D143). It only fades: with reduced motion it does not
 * turn (`Spinner`). Nothing reads it: the head and `aria-busy` of the frame say that the screen is coming.
 */
export function WaitMark() {
  const waited = useSyncExternalStore(
    subscribe,
    () => place,
    () => null,
  );
  const [seen, setSeen] = useState(bootSeen);
  /* the whole window until a body is waited on: where `index.html`'s spinner stood */
  const [box, setBox] = useState<Box>();
  /** When the wait that is not seen yet began: `index.html`'s, until the first wait of the app is over. */
  const since = useRef(bootSince);

  useLayoutEffect(() => {
    if (waited !== null) {
      if (seen !== undefined) return undefined;
      const start = since.current ?? performance.now();
      since.current = start;
      const at = start + SPINNER_AFTER_MS;
      const timer = setTimeout(() => setSeen({ at, from: 0 }), Math.max(0, at - performance.now()));
      return () => clearTimeout(timer);
    }
    if (seen === undefined) {
      if (since.current === undefined) return undefined;
      /* a wait not seen yet is over; `index.html`'s is the app's first only if the app draws its frame in the frames it
         takes to open (the router draws it a moment after the app's first drawing) */
      let frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          since.current = undefined;
        });
      });
      return () => cancelAnimationFrame(frame);
    }
    since.current = undefined;
    const timer = setTimeout(
      () => setSeen(undefined),
      Math.max(0, seen.at + SPINNER_HELD_MS - performance.now()),
    );
    return () => clearTimeout(timer);
  }, [waited, seen]);

  /* it stands in the middle of the body waited on, and fades out where it stood when that body is gone */
  useLayoutEffect(() => {
    if (waited === null) return undefined;
    const measure = (): void => {
      const { left, top, width, height } = waited.getBoundingClientRect();
      setBox({ left, top, width, height });
    };
    measure();
    const watch = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(measure);
    watch?.observe(waited);
    window.addEventListener("resize", measure);
    return () => {
      watch?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [waited]);

  return (
    <AnimatePresence>
      {seen !== undefined && (
        <motion.div
          key="wait"
          aria-hidden
          data-slot="wait-mark"
          className={cx(
            "pointer-events-none fixed z-50 flex items-center justify-center",
            box === undefined && "inset-0",
          )}
          {...(box === undefined ? {} : { style: box })}
          initial={{ opacity: seen.from }}
          animate={{
            opacity: 1,
            transition: { duration: DURATIONS.base * (1 - seen.from), ease: EASES.enter },
          }}
          exit={{ opacity: 0, transition: { duration: DURATIONS.fast, ease: EASES.exit } }}
        >
          <Turning since={seen.at - SPINNER_AFTER_MS} />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** The spinner, turned as far as one that began turning at `since` would be: `index.html`'s goes on without a jump. */
function Turning({ since }: { readonly since: number }) {
  const [delay] = useState(() => since - performance.now());
  return (
    <Spinner
      aria-hidden
      role="presentation"
      aria-label={undefined}
      className="size-6 text-muted-foreground"
      style={{ animationDelay: `${delay}ms` }}
    />
  );
}
