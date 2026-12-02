/**
 * The page of a build whose files are gone (C-26 of the design review of 2026.12.02-7, D126). A page drawn from an older
 * build (a tab opened before a deploy, an HTML a cache kept) names files the server does not have any more: the server
 * keeps only the files of the build it serves, and answers a name it does not have with the app's page, so the app's
 * first script is not run and nothing else would say why. `vite:preloadError` (`auto-update.ts`) is only for a part
 * the app asks for later; this is for the first one, before any of the app has run.
 *
 * It runs as a plain script at the head of the page (`vite.config.ts` writes it there), so it needs nothing of the build:
 * the first script of the page not run is read again once, and the newer build opens. Read again a moment ago and still
 * not run, the page says it could not load, with `다시 시도`; it is not read again by itself, so a server that keeps
 * the older page never makes it loop. The moment it was read again is the one `auto-update.ts` keeps for an update: the
 * page is drawn again by itself once in that time, for whichever reason.
 */

/** The page is not drawn again by itself more than once in this time: a build the server keeps turning away must not loop. */
export const RELOAD_GAP_MS = 30_000;
/** Where the page keeps the moment it was last drawn again by itself (`sessionStorage`: the tab's own). */
export const RELOADED_KEY = "nabom.update-reloaded-at";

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
  /** The words of the app's failed read (`errors_load_title`, `errors_load_detail`, `common_retry`). */
  readonly title: string;
  readonly detail: string;
  readonly retry: string;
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
      try {
        sessionStorage.setItem(guard.key, String(Date.now()));
      } catch {
        // failure-policy: the person asked for it; the page is read again whether or not the moment is kept
      }
      location.reload();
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
  // the page's first script, or a file it imports, not had: its `error` does not bubble, so it is heard on the way down
  addEventListener(
    "error",
    (event) => {
      const target = event.target;
      if (
        target instanceof HTMLScriptElement &&
        target.type === "module" &&
        target.src.startsWith(`${location.origin}/`)
      )
        fail();
    },
    true,
  );
}
