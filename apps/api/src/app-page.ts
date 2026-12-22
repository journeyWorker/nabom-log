/**
 * The app's page for a screen opened by its address (QA 2026.12.03-9 P1-1, D133). The Worker's static assets answer the
 * files of the build; a path they do not have comes here (`notFoundHandling: "none"` in `cloudflare.config.ts`). A browser
 * opening a screen (`/day/2026-12-03`) gets the app's page, which draws that screen. Anything else is the server's to
 * answer, and a path the server does not have is its `404`: a script or a file of a build that is gone is never answered
 * with the page, so a service worker filling its cache with it fails instead of keeping HTML under the script's name, and
 * the page that loads it hears that it is not there.
 *
 * A screen is opened when the browser says it navigates (`Sec-Fetch-Mode: navigate`, Fetch Metadata). A browser that says
 * nothing of it sends no `Sec-Fetch-*` at all (an address with no HTTPS, as an emulator's `http://10.0.2.2`; an old in-app
 * web view): it opens a screen when it takes HTML and the path names no file (no extension), as the browsers of before
 * Fetch Metadata were told apart. A browser that says another mode (a script, a `fetch`, a service worker's cache) never
 * gets the page (code review 2026.12.04-1 arch-041-04).
 *
 * `runWorkerFirst` sends the server's own paths here before the assets; a navigation to one (Google sending the browser
 * back to the sign-in's callback, a file the server hands out) is the server's too.
 */

/** The server's own paths: the same as `runWorkerFirst` of `cloudflare.config.ts`. */
const SERVER_PATH = /^\/(?:v1|api|mcp)(?:\/|$)/;
/** A path whose last segment has an extension names a file, not a screen. */
const FILE_PATH = /\.[^/]*$/;

const navigates = (request: Request, path: string): boolean => {
  const mode = request.headers.get("sec-fetch-mode");
  if (mode !== null) return mode === "navigate";
  return (request.headers.get("accept") ?? "").includes("text/html") && !FILE_PATH.test(path);
};

/** `serve` with the app's page in front of it for a screen opened by its address; the page is the build's `/`. */
export const withAppPage =
  (assets: Env["ASSETS"], serve: (request: Request) => Promise<Response>) =>
  (request: Request): Promise<Response> => {
    const path = new URL(request.url).pathname;
    const opensScreen =
      (request.method === "GET" || request.method === "HEAD") &&
      !SERVER_PATH.test(path) &&
      navigates(request, path);
    return opensScreen
      ? assets.fetch(new Request(new URL("/", request.url), request))
      : serve(request);
  };
