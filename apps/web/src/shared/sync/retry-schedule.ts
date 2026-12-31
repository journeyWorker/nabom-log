/**
 * When the outbox's sync tries again. There is one timer: however many calls found the server out of reach at once
 * (every press that wrote, the connection coming back, the app showing again, each waits on the same flush), the next
 * try is armed once, and the wait doubles once for each try that failed (`first`, twice as long each time, up to
 * `longest`). A try that went through, or the connection coming back, begins again at `first` (`reset`).
 */
export interface RetrySchedule {
  /** What a try runs from here on, in place of what was given before; a try that comes due with none runs nothing. */
  readonly onDue: (run: () => void) => void;
  /** The next try after the current wait, which then doubles; a try already armed stays as it is. */
  readonly backoff: () => void;
  /** The next try after `ms`, in place of any armed (the recheck while another window sends). */
  readonly at: (ms: number) => void;
  /** The wait begins again at `first`. */
  readonly reset: () => void;
  /** No try is armed. */
  readonly cancel: () => void;
}

export const createRetrySchedule = ({
  first,
  longest,
}: {
  readonly first: number;
  readonly longest: number;
}): RetrySchedule => {
  let run: () => void = () => undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let wait = first;
  const arm = (ms: number): void => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      run();
    }, ms);
  };
  return {
    onDue: (next) => {
      run = next;
    },
    backoff: () => {
      if (timer !== undefined) return;
      arm(wait);
      wait = Math.min(wait * 2, longest);
    },
    at: arm,
    reset: () => {
      wait = first;
    },
    cancel: () => {
      clearTimeout(timer);
      timer = undefined;
    },
  };
};
