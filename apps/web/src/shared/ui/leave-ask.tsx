import { useRouter, type HistoryLocation } from "@tanstack/react-router";
import { useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { m } from "../i18n/index.ts";
import { onLayerEntry } from "../lib/history/index.ts";
import { ConfirmDialog } from "./confirm-dialog.tsx";
import { AskContext, usePageBack } from "./page-shell.tsx";

/** Where the router is, or is going: what `stays` compares. */
export interface LeavePlace {
  readonly pathname: string;
  readonly search: object;
}

export interface LeaveAsk {
  /** The way out once the change was dealt with (saved, deleted, postponed): it asks nothing. */
  readonly leave: () => void;
  /** The question, drawn by the page that asks it. */
  readonly ask: ReactNode;
}

/** What the question says, for a page whose leaving loses what no draft keeps (a made key that was not copied). */
export interface LeaveCopy {
  readonly title: string;
  /** What is lost, in one sentence. */
  readonly detail: string;
  readonly go: string;
  readonly stay: string;
}

/**
 * The way out the question holds, which `나가기` takes: the page's own (`page`: the head's back, `usePageBack()`), the
 * browser's or the phone's back or forward by `delta` entries (`go`: the history was already put back), or the move the
 * router was asked for (`push`, `replace`: a tab, another row).
 */
type Held =
  | { readonly kind: "page" }
  | { readonly kind: "go"; readonly delta: number }
  | { readonly kind: "push" | "replace"; readonly href: string; readonly state: object };

/**
 * A page that changes or makes something (a plan, a to-do, a rest, a routine, an emotion, a key) asks before it is left
 * with what was not saved: `저장하지 않고 나갈까요?`. Every way out asks: the head's back (`×` beside a screen),
 * `usePageBack()`, the browser's and the phone's back, a tab, another row opened in its place. `나가기` goes where the
 * person was going without saving, and nothing typed is lost: the page's draft stays on the device and the page opens on
 * it again (`DraftNote`); `돌아가기` keeps the page and what was changed on it as it is. A move of the router that keeps
 * the page (its own address following what is chosen on it) is not a way out: `stays` says which (the same path). The
 * page's own way out after its change was dealt with (saved, deleted, postponed) is `leave`.
 *
 * The router's block answers at once: the history is put back on the page by the router's own history, so the page's
 * entry is where the person is while the question is open (a second back from the first screen after it does not close
 * the app). A question put by the browser's or the phone's back is the page's state with no entry of its own (no press
 * put it, and Chrome's back skips an entry added with no press): a back while it is open is `돌아가기`. A question put by a
 * press (the head's back, `usePageBack()`, a tab, another row) has its entry as every layer has, so the back closes it
 * even on a page opened by its address with nothing before it. `나가기` sends the move the question held once more, past
 * the block: the back by as many entries as it went, the tab or the row by the router's own move (it takes the question's
 * entry), the page's own by its way out. Each passes the block once: the next way out asks again (a page whose part stays
 * drawn, as a plan's page beside the calendar is for the next row, or whose way out was taken by `beforeLeave`).
 *
 * What no draft keeps is lost by leaving: such a page says what (`copy`), and a reload or a closed tab asks too
 * (`unload`, the browser's own question).
 */
export function useLeaveAsk({
  changed,
  stays = (current, next) => current.pathname === next.pathname,
  copy,
  unload = false,
}: {
  readonly changed: boolean;
  readonly stays?: ((current: LeavePlace, next: LeavePlace) => boolean) | undefined;
  readonly copy?: LeaveCopy | undefined;
  readonly unload?: boolean | undefined;
}): LeaveAsk {
  const router = useRouter();
  const back = usePageBack();
  const askRef = useContext(AskContext);
  const [asking, setAsking] = useState<Held | undefined>(undefined);
  /* the page's own way out, once the person chose to go or the change was dealt with: the move it makes is let through,
     that one move only */
  const letGo = useRef(false);
  /* what the blocker and the page's way out find when they are called, not when they were set */
  const latest = useRef({ changed, stays, asking });
  useLayoutEffect(() => {
    latest.current = { changed, stays, asking };
  });

  useEffect(() => {
    if (!changed) return undefined;
    const place = (location: HistoryLocation): LeavePlace => router.parseLocation(location);
    return router.history.block({
      blockerFn: ({ currentLocation, nextLocation, action }) => {
        if (letGo.current) {
          letGo.current = false;
          return false;
        }
        if (latest.current.stays(place(currentLocation), place(nextLocation))) return false;
        if (latest.current.asking !== undefined) {
          /* a way out while the question is open: the question goes, the page stays */
          setAsking(undefined);
          return true;
        }
        setAsking(
          action === "PUSH" || action === "REPLACE"
            ? {
                /* a screen opened from a layer that closed with it comes as a replace of the layer's entry */
                kind: action === "PUSH" || onLayerEntry(currentLocation) ? "push" : "replace",
                href: nextLocation.href,
                state: nextLocation.state,
              }
            : {
                kind: "go",
                delta: nextLocation.state.__TSR_index - currentLocation.state.__TSR_index,
              },
        );
        return true;
      },
      /* what was typed is kept on the device through a reload: the browser's own question is put only for what is not */
      enableBeforeUnload: unload,
    });
  }, [changed, unload, router]);

  /* the page's own ways out ask before the page plays its exit, so the page is never half gone while it asks */
  useEffect(() => {
    if (askRef === undefined) return undefined;
    askRef.current = () => {
      if (!latest.current.changed || letGo.current) return false;
      setAsking({ kind: "page" });
      return true;
    };
    return () => {
      askRef.current = undefined;
    };
  }, [askRef]);

  /* the page's own way out, past the block once; when the page stays (`beforeLeave` took the way out) nothing is let go */
  const leave = (): void => {
    letGo.current = true;
    if (!back()) letGo.current = false;
  };

  const go = (held: Held): void => {
    setAsking(undefined);
    if (held.kind === "page") leave();
    else if (held.kind === "go") router.history.go(held.delta, { ignoreBlocker: true });
    else router.history[held.kind](held.href, held.state, { ignoreBlocker: true });
  };

  const ask = (
    <ConfirmDialog
      open={asking !== undefined}
      entry={asking !== undefined && asking.kind !== "go"}
      onOpenChange={(open) => {
        if (!open) setAsking(undefined);
      }}
      title={copy?.title ?? m.common_leave_title()}
      detail={copy?.detail}
      cancelLabel={copy?.stay ?? m.common_leave_stay()}
      actions={[
        {
          label: copy?.go ?? m.common_leave_go(),
          onClick: () => {
            if (asking !== undefined) go(asking);
          },
        },
      ]}
    />
  );

  return { leave, ask };
}
