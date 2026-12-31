import { Duration } from "effect";
import { AnimatePresence, motion } from "motion/react";
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { afterDelay, monotonicMillis } from "~/shared/runtime/index.ts";
import { Spinner } from "~/shared/ui/index.ts";
import { DURATIONS, EASES } from "~/shared/ui/motion/index.ts";

/** How long the paper waits for the server's answer before it shows that it is waiting (`index.html`'s own spinner waits as long). */
const SPINNER_AFTER = Duration.millis(800);
/** Once the spinner is seen it stays this long at the least, so an answer that comes just after it does not make it blink (J-7). */
const SPINNER_HELD = Duration.millis(300);

/** The body of the paper that is waited on (`PendingBody`), while it stands: while there is one, the app is waited for. */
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

/** `PendingBody`'s element says the app is waited for, while it is drawn. */
export const waitIn = (element: HTMLElement | null): (() => void) => {
  tell(element);
  return () => {
    if (place === element) tell(null);
  };
};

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
  bootSince = typeof started === "number" ? started : monotonicMillis();
};

/** Whether `index.html`'s spinner is seen now, and how far it has come in. */
const bootSeen = (): Seen | undefined => {
  if (bootSince === undefined) return undefined;
  const now = monotonicMillis();
  const at = bootSince + Duration.toMillis(SPINNER_AFTER);
  return now < at ? undefined : { at, from: Math.min(1, (now - at) / (DURATIONS.base * 1000)) };
};

/**
 * The sign that the app is waited for: a spinner with no name in the middle of the window when the wait has lasted
 * 800ms, where `index.html`'s stands (`.boot-wait`), for its whole life: the head that a frame draws, a dialog or the
 * screen coming do not move it (J-15 of the design review of #120). The middle of the window is inside the empty body of
 * every frame and inside the dialog. It comes in over 200ms, stays 300ms at the least once seen, and goes over 150ms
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
  /** When the wait that is not seen yet began: `index.html`'s, until the first wait of the app is over. */
  const since = useRef(bootSince);

  useLayoutEffect(() => {
    if (waited !== null) {
      if (seen !== undefined) return undefined;
      const start = since.current ?? monotonicMillis();
      since.current = start;
      const at = start + Duration.toMillis(SPINNER_AFTER);
      return afterDelay(Duration.millis(Math.max(0, at - monotonicMillis())), () =>
        setSeen({ at, from: 0 }),
      );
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
    return afterDelay(
      Duration.millis(Math.max(0, seen.at + Duration.toMillis(SPINNER_HELD) - monotonicMillis())),
      () => setSeen(undefined),
    );
  }, [waited, seen]);

  return (
    <AnimatePresence>
      {seen !== undefined && (
        <motion.div
          key="wait"
          aria-hidden
          data-slot="wait-mark"
          className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center"
          initial={{ opacity: seen.from }}
          animate={{
            opacity: 1,
            transition: { duration: DURATIONS.base * (1 - seen.from), ease: EASES.enter },
          }}
          exit={{ opacity: 0, transition: { duration: DURATIONS.fast, ease: EASES.exit } }}
        >
          <Turning since={seen.at - Duration.toMillis(SPINNER_AFTER)} />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** The spinner, turned as far as one that began turning at `since` would be: `index.html`'s goes on without a jump. */
function Turning({ since }: { readonly since: number }) {
  const [delay] = useState(() => since - monotonicMillis());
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
