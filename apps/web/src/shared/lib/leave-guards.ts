/**
 * What a screen that holds a person's writing (a `PageShell` with a `beforeLeave`) lets the rest of the app ask before it
 * takes the person away from it: the side navigation stays pressable beside such a screen, and a press of a tab asks
 * here first. A guard returns true when it has put its question to the person (what would be lost) and the screen stays.
 */
const guards = new Set<() => boolean>();

/** Registers a guard for as long as the screen is there; returns the way to take it away. */
export function registerLeaveGuard(guard: () => boolean): () => void {
  guards.add(guard);
  return () => void guards.delete(guard);
}

/** Whether a screen asked the person and stays: the one who wanted to leave does not go on until it is asked again. */
export function askBeforeLeaving(): boolean {
  let asked = false;
  for (const guard of guards) asked = guard() || asked;
  return asked;
}
