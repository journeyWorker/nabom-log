import { useRouter, type NavigateOptions } from "@tanstack/react-router";
import { screenBefore } from "./layer-history.ts";

/**
 * The way back from a page to where it was opened from: the entry before it in the history when this app has one
 * (so the scroll and the focus the router keeps for that entry come back with it), and `fallback` when the address
 * was opened directly and there is nothing before it. The fallback takes the page's place in the history, so the
 * browser's back does not return to a page that was left. Cancel, the head's back arrow and a saved write all leave
 * with the one function it returns; inside a `PageShell` use `usePageBack()`, which plays the page's exit first. The
 * entries of the page's open layers are not a screen before it: the way back goes past them (`layer-history.ts`).
 */
export function useBackTo(fallback: NavigateOptions): () => void {
  const router = useRouter();
  return () => {
    if (screenBefore(router.history)) router.history.back();
    else void router.navigate({ ...fallback, replace: true });
  };
}
