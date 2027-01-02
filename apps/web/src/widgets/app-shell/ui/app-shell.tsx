import { Outlet, useCanGoBack, useRouter, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { rereadAlbum } from "~/entities/insight/index.ts";
import { useDayStartSync, useKeptDevice } from "~/features/weather/index.ts";
import { cx } from "~/shared/lib/classes/index.ts";
import { useDayStart } from "~/shared/lib/day/index.ts";
import { useRememberFocusedOpener, useRestoreOpenerOnReturn } from "~/shared/lib/opener-focus.ts";
import { ESCAPE_RANK, useEscape, useWindowClass } from "~/shared/lib/window/index.ts";
import { cancelTouched, readLacking, SyncProvider } from "~/shared/sync/index.ts";
import { TABS } from "../model/tabs.ts";
import { useTabs } from "../model/use-tabs.ts";
import { DeviceStatus } from "./device-status.tsx";
import { Navigation } from "./tab-bar.tsx";
import { useDialogHeight } from "../model/dialog-height.ts";
import { arrivingNow, standingFrameHeight } from "./app-frame.tsx";
import { DIALOG_BACKDROP, DIALOG_PANEL, panelClass } from "./panel.ts";

/**
 * A dialog is left with Esc, back to where it was opened from (the first screen of the tab that stands when there is
 * nothing behind it). It is the last of the chain (D107): a layer of its own that is open over it (a sheet, a question)
 * takes Esc first.
 */
function useDialogEscape(active: boolean, home: string): void {
  const router = useRouter();
  const canGoBack = useCanGoBack();
  useEscape(ESCAPE_RANK.screen, active, () => {
    if (canGoBack) router.history.back();
    else void router.navigate({ to: home });
  });
}

/** How long a dialog's screen is given to be drawn (it is loaded when it is first asked for), in frames. */
const FRAMES = 60;

/**
 * A dialog that opens takes the focus to its name, so a reader starts there and Tab goes round inside it. The name may be
 * drawn twice (the frame shown while the screen loads, then the screen), so for about a second the focus is put on the
 * name again when it has been lost to the page; a focus that is on a field or a button of the dialog is left alone.
 */
function useDialogFocus(
  active: boolean,
  path: string,
  panel: React.RefObject<HTMLElement | null>,
): void {
  useEffect(() => {
    if (!active) return undefined;
    let frame = 0;
    let tries = 0;
    const find = (): void => {
      const title = panel.current?.querySelector<HTMLElement>("h1");
      const held = document.activeElement;
      const lost =
        held === null || held === document.body || panel.current?.contains(held) !== true;
      if (title !== null && title !== undefined && lost) title.focus({ preventScroll: true });
      if ((tries += 1) < FRAMES) frame = requestAnimationFrame(find);
    };
    find();
    return () => cancelAnimationFrame(frame);
  }, [active, path, panel]);
}

/** The frame of every signed-in screen: what is true about the writes, the screen, the tabs. */
export function AppShell() {
  const client = useQueryClient();
  // after the server applied writes the reads that lack one are read again (the open ones now, the others when they open; the album's at once, so its tab finds the new answer), and a read of what a write touches that was under way is dropped. The two are the same functions at every render: the sync restarts what it does when they change
  const invalidate = useCallback(
    (refused: ReadonlyArray<string>) => {
      const landed = readLacking(client, refused);
      // not waited for: the writes drawn over the open screens do not wait for a screen that is not open
      rereadAlbum(client);
      return landed;
    },
    [client],
  );
  const cancel = useCallback((operation: string) => cancelTouched(client, operation), [client]);
  useDayStartSync();
  useKeptDevice();
  const dayStart = useDayStart();
  const tabs = useTabs();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const { nav, columns } = useWindowClass();
  const wide = nav === "rail";
  useRememberFocusedOpener();
  useRestoreOpenerOnReturn();
  const asDialog = tabs.dialog && columns >= 2;
  const panel = useRef<HTMLDivElement>(null);
  useDialogEscape(asDialog, TABS.find((tab) => tab.id === tabs.lit)?.root ?? "/day");
  useDialogFocus(asDialog, pathname, panel);
  /* the first screen after what stood while the app opened fades in once where that had nothing of it (`data-arriving`, `index.css`): under a frame that left its body empty, what comes under the screen's head (its head and the tabs were drawn by the frame and stand); over the bare paper, all of it. Another screen comes as it always does, and so does a body drawn again for a new hour the day begins at; the whole of it goes on fading in when that hour is read meanwhile, as its box is not drawn again */
  const [arrival, setArrival] = useState(() => {
    const what = arrivingNow();
    return what === undefined ? undefined : { what, pathname, dayStart };
  });
  if (
    arrival !== undefined &&
    (arrival.pathname !== pathname || (arrival.what === "body" && arrival.dayStart !== dayStart))
  )
    setArrival(undefined);
  /* the dialog of that frame, as tall as it stood: the screen's dialog opens from there to its own height */
  const [opensFrom] = useState(() => (asDialog ? standingFrameHeight() : undefined));
  useDialogHeight(asDialog, pathname, panel, opensFrom);
  return (
    <SyncProvider onChange={invalidate} onWrite={cancel}>
      <DeviceStatus>
        {/* one box round the tabs and the screen, so the whole of it can come in as one (it has no look of its own) */}
        <div
          data-arriving={arrival?.what}
          onAnimationEnd={(event) => {
            if (event.animationName === "nabom-arrive") setArrival(undefined);
          }}
        >
          <Navigation tabs={tabs} wide={wide} where="side" />
          <div className={cx(wide && "pl-rail", tabs.dialog && DIALOG_BACKDROP)}>
            <div
              ref={panel}
              data-scroll-restoration-id="panel"
              className={cx(panelClass(tabs.fills, tabs.dialog), tabs.dialog && DIALOG_PANEL)}
            >
              {/* the hour the day begins at changed (chosen here or on another device): every screen is drawn for the new today */}
              <Outlet key={dayStart} />
            </div>
          </div>
          <Navigation tabs={tabs} wide={wide} where="under" covered={asDialog} />
        </div>
      </DeviceStatus>
    </SyncProvider>
  );
}
