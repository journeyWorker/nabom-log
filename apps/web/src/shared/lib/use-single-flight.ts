import { useCallback, useRef } from "react";

/**
 * Runs the work of a press once at a time: while the work of a name is running, the same name is not begun again and
 * the press is let go. A button that is waited for is drawn as waiting (`pending`), but it is drawn after the press,
 * and a second press can come before that frame (a double tap, Enter and a click, two events handled in one pass of
 * the screen), so the handler holds the line itself. Gives back what the work gave back, or `undefined` for a press
 * that was let go.
 */
export const useSingleFlight = (): (<Result>(
  name: string,
  work: () => Promise<Result>,
) => Promise<Result | undefined>) => {
  const running = useRef(new Set<string>());
  return useCallback(async <Result>(name: string, work: () => Promise<Result>) => {
    if (running.current.has(name)) return undefined;
    running.current.add(name);
    try {
      return await work();
    } finally {
      running.current.delete(name);
    }
  }, []);
};
