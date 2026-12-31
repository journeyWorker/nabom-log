/**
 * The page of a build whose files are gone (C-26 of the design review of 2026.12.02-7, D126). A page drawn from an older
 * build (a tab opened before a deploy, an HTML a cache kept) names files the server does not have any more: the server
 * keeps only the files of the build it serves, and answers a name it does not have with the app's page, so the app's
 * first script is not run and nothing else would say why. `vite:preloadError` (`auto-update.ts`) is only for a part
 * the app asks for later; this is for the first one, before any of the app has run. The app's style sheet is one of
 * the first files too: the page draws nothing of the app before it is on (`app-sheet.ts`), so a sheet that cannot be had
 * goes the same way as a first script that cannot (A242-01 of the review of #120).
 *
 * It runs as a plain script at the head of the page (`vite.config.ts` writes it there), so it needs nothing of the build:
 * the first script of the page not run is read again once, and the newer build opens. Read again a moment ago and still
 * not run, the page says it could not open, with `다시 시도`; it is not read again by itself, so a server that keeps
 * the older page never makes it loop. The moment it was read again is the one `auto-update.ts` keeps for an update: the
 * page is drawn again by itself once in that time, for whichever reason.
 *
 * `다시 시도` lets go of the service worker and of the app's files in the browser's Cache Storage before it reads the
 * page again (D133): a worker whose cache holds the app's page under a script's name (QA 2026.12.03-9 P1-1) answers the
 * script so at every reading, and only the server's own files open the app again. The app asks for a worker again as
 * it opens. What the person wrote and the drafts are in IndexedDB, which is not touched. It reads the page once per press.
 * The worker and its files are all that could open the app with no way to the server, and the page could not be read
 * then: before it lets go of them it asks the server's status (`/v1/status`, which no worker of the app answers) and lets
 * go only once the server answers it as itself, a JSON `200`. The browser saying it is online is not enough: a Wi-Fi with
 * no way out (a captive portal, a router whose line is down) or the moment the browser says `online` before the network
 * is ready says so too (code review 2026.12.04-3 arch-043-03). Not answered, it lets go of nothing, says it opens anew
 * once the connection is back, and asks again when the browser says `online` and every few seconds (a portal signed in
 * to says nothing) (QA 2026.12.04-2 P2-2, D135). Pressed, the button stays pressed and looks so until the page is read
 * again.
 */

import { Duration } from "effect";

/** The page is not drawn again by itself more than once in this time: a build the server keeps turning away must not loop. */
export const RELOAD_GAP_MS = Duration.toMillis(Duration.seconds(30));
/** Where the page keeps the moment it was last drawn again by itself (`sessionStorage`: the tab's own). */
export const RELOADED_KEY = "nabom.update-reloaded-at";
/** Where the server says it is there: a JSON `200` from the server itself (D133: the app's worker never answers it). */
export const STATUS_PATH = "/v1/status";
/** How long the server is given to answer its status before it counts as not reached. */
export const STATUS_WAIT_MS = Duration.toMillis(Duration.seconds(3));
/** How often a card that waits for the server asks it again. */
export const STATUS_EVERY_MS = Duration.toMillis(Duration.seconds(5));

/** The roles the card is drawn with, as values (`tokens.css` read by the build: the page's style sheet may be gone too). */
export interface BootColours {
  readonly background: string;
  readonly card: string;
  readonly "card-foreground": string;
  readonly border: string;
}

export interface BootGuard {
  readonly key: string;
  readonly gap: number;
  /** The mark of the app's style sheet link (`APP_SHEET`). */
  readonly sheet: string;
  /** The words of a page that could not open (`errors_boot_title`, `errors_boot_detail`, `common_retry`). */
  readonly title: string;
  readonly detail: string;
  readonly retry: string;
  /** What the card says once `다시 시도` was pressed and the server was not reached (`errors_boot_waiting`). */
  readonly waiting: string;
  /** The server's status (`STATUS_PATH`), how long it is given (`STATUS_WAIT_MS`) and how often it is asked again (`STATUS_EVERY_MS`). */
  readonly status: string;
  readonly statusWait: number;
  readonly statusEvery: number;
  readonly light: BootColours;
  readonly dark: BootColours;
}

/**
 * What the page runs before its first script: it is written into the page as its own text (`String(bootGuard)`), so it
 * holds nothing from outside itself. The card of a failed read (`ErrorState`) over the page's ground, in the light or
 * dark the device asks for.
 */
export function bootGuard(guard: BootGuard): void {
  let failed = false;
  const show = (): void => {
    const colours = matchMedia("(prefers-color-scheme: dark)").matches ? guard.dark : guard.light;
    document.body.style.cssText = `margin:0;background:${colours.background}`;
    const card = document.createElement("div");
    card.setAttribute("role", "alert");
    card.style.cssText = `box-sizing:border-box;max-width:28rem;margin:max(24px,env(safe-area-inset-top)) max(16px,calc(50% - 14rem));padding:16px;border-radius:16px;background:${colours.card};box-shadow:0 0 0 1px ${colours.border};color:${colours["card-foreground"]};font-family:"Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",system-ui,sans-serif;word-break:keep-all`;
    const title = document.createElement("p");
    title.textContent = guard.title;
    title.style.cssText = "margin:0;font-size:1rem;line-height:1.5;font-weight:700";
    const detail = document.createElement("p");
    detail.textContent = guard.detail;
    detail.style.cssText = "margin:4px 0 0;font-size:0.875rem;line-height:1.5;opacity:0.8";
    const retry = document.createElement("button");
    retry.type = "button";
    retry.textContent = guard.retry;
    retry.style.cssText = `margin-top:12px;min-height:44px;padding:0 16px;border-radius:12px;border:1px solid ${colours.border};background:transparent;color:inherit;font:inherit;font-size:0.875rem;font-weight:700`;
    retry.addEventListener("click", () => {
      // pressed once: it is at work until the page is read again, and looks so (no press is taken twice)
      retry.disabled = true;
      retry.style.opacity = "0.5";
      retry.style.cursor = "default";
      const again = (): void => {
        try {
          sessionStorage.setItem(guard.key, String(Date.now()));
        } catch {
          // failure-policy: the person asked for it; the page is read again whether or not the moment is kept
        }
        /* what the device keeps of the app is let go of: a worker that answers a script with the page (QA 2026.12.03-9
           P1-1) would answer it so again. The app's files only: the person's store (IndexedDB) is not touched */
        const workers =
          "serviceWorker" in navigator
            ? navigator.serviceWorker
                .getRegistrations()
                .then((registrations) =>
                  Promise.all(registrations.map((registration) => registration.unregister())),
                )
            : undefined;
        const files =
          typeof caches === "undefined"
            ? undefined
            : caches.keys().then((names) => Promise.all(names.map((name) => caches.delete(name))));
        // failure-policy: what could not be let go of is not waited for; the page is read again either way, once per press
        void Promise.allSettled([workers, files]).then(() => location.reload());
      };
      /* the server answers as itself: a JSON 200 of its status, asked past every cache */
      const reached = async (): Promise<boolean> => {
        try {
          const answer = await fetch(guard.status, {
            cache: "no-store",
            signal: AbortSignal.timeout(guard.statusWait),
          });
          return (
            answer.ok && (answer.headers.get("content-type") ?? "").includes("application/json")
          );
        } catch {
          // failure-policy: no answer in time is no way to the server; the card waits and asks again
          return false;
        }
      };
      let asking = false;
      let later = 0;
      const tryAgain = async (): Promise<void> => {
        if (asking) return;
        asking = true;
        clearTimeout(later);
        if (navigator.onLine && (await reached())) {
          removeEventListener("online", tryAgain);
          again();
          return;
        }
        // no way to the server: the worker and its files are kept, and it is asked again
        asking = false;
        detail.textContent = guard.waiting;
        later = window.setTimeout(() => void tryAgain(), guard.statusEvery);
      };
      addEventListener("online", tryAgain);
      void tryAgain();
    });
    card.append(title, detail, retry);
    // read out as an alert; the button is the first stop of Tab, as the app's own failed read is (no ring drawn unasked)
    document.body.replaceChildren(card);
  };
  const fail = (): void => {
    if (failed) return;
    failed = true;
    try {
      const at = Number(sessionStorage.getItem(guard.key));
      if (!(at > 0 && Date.now() - at < guard.gap)) {
        sessionStorage.setItem(guard.key, String(Date.now()));
        location.reload();
        return;
      }
    } catch {
      // failure-policy: a tab that cannot keep the moment is not read again by itself (it could loop); it says so instead
    }
    if (document.body === null) addEventListener("DOMContentLoaded", show, { once: true });
    else show();
  };
  // the page's first script, or a file it imports, or the app's style sheet, not had: its `error` does not bubble, so it is heard on the way down
  addEventListener(
    "error",
    (event) => {
      const target = event.target;
      if (
        (target instanceof HTMLScriptElement &&
          target.type === "module" &&
          target.src.startsWith(`${location.origin}/`)) ||
        (target instanceof HTMLLinkElement &&
          target.hasAttribute(guard.sheet) &&
          target.href.startsWith(`${location.origin}/`))
      )
        fail();
    },
    true,
  );
}
