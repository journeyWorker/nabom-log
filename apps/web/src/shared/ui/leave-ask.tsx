import { useBlocker, type ShouldBlockFn } from "@tanstack/react-router";
import { useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { m } from "../i18n/index.ts";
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
 * A page that changes or makes something (a plan, a to-do, a rest, a routine, an emotion, a key) asks before it is left
 * with what was not saved: `저장하지 않고 나갈까요?`. Every way out asks: the head's back (`×` beside a screen),
 * `usePageBack()`, the browser's and the phone's back, a tab, another row opened in its place. `나가기` goes where the
 * person was going without saving, and nothing typed is lost: the page's draft stays on the device and the page opens on
 * it again (`DraftNote`); `돌아가기` keeps the page and what was changed on it as it is. A move of the router that keeps
 * the page (its own address following what is chosen on it) is not a way out: `stays` says which (the same path). The
 * page's own way out after its change was dealt with (saved, deleted, postponed) is `leave`.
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
  const back = usePageBack();
  const slot = useContext(AskContext);
  const [asking, setAsking] = useState(false);
  /* set when the person chose to go, or the change was dealt with: the way out that follows is let through */
  const letGo = useRef(false);
  const latest = useRef({ changed, stays });
  latest.current = { changed, stays };

  /* one function for the life of the page: the router's block is not taken off and put back at every render */
  const shouldBlockFn = useCallback<ShouldBlockFn>(
    ({ current, next }) =>
      latest.current.changed && !letGo.current && !latest.current.stays(current, next),
    [],
  );
  const blocker = useBlocker({
    shouldBlockFn,
    disabled: !changed,
    /* what was typed is kept on the device through a reload: the browser's own question is put only for what is not */
    enableBeforeUnload: unload && changed,
    withResolver: true,
  });

  /* the page's own ways out ask before the page plays its exit, so the page is never half gone while it asks */
  useEffect(() => {
    if (slot === undefined) return undefined;
    slot.current = () => {
      if (!latest.current.changed || letGo.current) return false;
      setAsking(true);
      return true;
    };
    return () => {
      slot.current = undefined;
    };
  }, [slot]);

  const blocked = blocker.status === "blocked";
  const ask = (
    <ConfirmDialog
      open={asking || blocked}
      onOpenChange={(open) => {
        if (open) return;
        setAsking(false);
        blocker.reset?.();
      }}
      title={copy?.title ?? m.common_leave_title()}
      detail={copy?.detail}
      cancelLabel={copy?.stay ?? m.common_leave_stay()}
      actions={[
        {
          label: copy?.go ?? m.common_leave_go(),
          onClick: () => {
            letGo.current = true;
            setAsking(false);
            if (blocked) blocker.proceed();
            else back();
          },
        },
      ]}
    />
  );

  return {
    leave: () => {
      letGo.current = true;
      back();
    },
    ask,
  };
}
