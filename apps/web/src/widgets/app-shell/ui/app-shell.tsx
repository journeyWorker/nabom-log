import { Outlet, useCanGoBack, useRouter, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef } from "react";
import { useDayStartSync } from "~/features/weather/index.ts";
import { cx } from "~/shared/lib/cx.ts";
import { useDayStart } from "~/shared/lib/day/index.ts";
import { useRememberFocusedOpener, useRestoreOpenerOnReturn } from "~/shared/lib/opener-focus.ts";
import { useWindowClass } from "~/shared/lib/window/index.ts";
import { isOverlaidRead, SyncProvider } from "~/shared/sync/index.ts";
import { TABS } from "../model/tabs.ts";
import { useTabs } from "../model/use-tabs.ts";
import { DeviceStatus } from "./device-status.tsx";
import { Navigation } from "./tab-bar.tsx";

/**
 * The window of a dialog: from 600px a screen the person entered from a tab (`opensAsDialog`) stands in the middle of
 * the window as a dialog, 560px wide and 80% of the height at most, over the scrim. It is the same screen as the one
 * under 600px, drawn by style alone, so what was written in it is there when the window is folded or unfolded.
 */
const DIALOG_BACKDROP =
  "two:fixed two:inset-0 two:z-40 two:flex two:items-center two:justify-center two:bg-scrim";
const DIALOG_PANEL =
  "two:min-h-0 two:w-[560px] two:max-h-[80dvh] two:max-w-[560px] two:overflow-y-auto two:rounded-sheet two:bg-background two:pb-0 two:shadow-modal";

/**
 * A dialog is left with Esc, back to where it was opened from (the first screen of the tab that stands when there is
 * nothing behind it). A layer of its own that is open over it (a sheet, a question) takes Esc first.
 */
function useDialogEscape(active: boolean, home: string): void {
  const router = useRouter();
  const canGoBack = useCanGoBack();
  useEffect(() => {
    if (!active) return undefined;
    const leave = (event: KeyboardEvent): void => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (document.querySelector("[role=dialog], [role=alertdialog]") !== null) return;
      if (canGoBack) router.history.back();
      else void router.navigate({ to: home });
    };
    window.addEventListener("keydown", leave);
    return () => window.removeEventListener("keydown", leave);
  }, [active, canGoBack, home, router]);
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
  // after the server applied writes every read is read again once; a read that left before a write must not land over it.
  // The two are the same functions at every render: the sync restarts what it does when they change
  const invalidate = useCallback(async () => {
    await client.invalidateQueries();
    // a tab that was left keeps what it read; that is read again too, so what it shows (and what the device keeps) is not older than the write
    await client.refetchQueries({ type: "inactive", predicate: isOverlaidRead });
  }, [client]);
  const cancel = useCallback(() => client.cancelQueries(), [client]);
  useDayStartSync();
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
  return (
    <SyncProvider onChange={invalidate} onWrite={cancel}>
      <DeviceStatus>
        <Navigation tabs={tabs} wide={wide} where="side" covered={asDialog} />
        <div className={cx(wide && "pl-rail", tabs.dialog && DIALOG_BACKDROP)}>
          <div
            ref={panel}
            className={cx(
              "mx-auto flex min-h-dvh flex-col pb-above-bar",
              tabs.fills ? "w-full" : "max-w-md two:max-w-[560px]",
              tabs.dialog && DIALOG_PANEL,
            )}
          >
            {/* the hour the day begins at changed (chosen here or on another device): every screen is drawn for the new today */}
            <Outlet key={dayStart} />
          </div>
        </div>
        <Navigation tabs={tabs} wide={wide} where="under" covered={asDialog} />
      </DeviceStatus>
    </SyncProvider>
  );
}
