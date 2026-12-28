/**
 * The folder of a build served the way the app is deployed (`apps/api/src/app-page.ts`, D133): a file when the path is
 * one, the app's page (`index.html`) for a screen opened by its address (a navigation), a redirect to `/` for the page's
 * own file name, `404` for any other path the
 * build does not have, the server's status (`/v1/status`, what the boot card asks before it lets go of the app's files)
 * as the deployed server answers it, and the server's other paths (`/v1`, `/api`, `/mcp`) answered with "unavailable"
 * since there is no server behind them here. `stop()` ends it, and so ends the connection: what the browser opens
 * afterwards has no network.
 */
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";

const TYPES: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".png": "image/png",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".wasm": "application/wasm",
};

export interface Serving {
  readonly origin: string;
  readonly stop: () => Promise<void>;
}

/** A path the test answers itself (a fake server of the person's account); true when it did. */
export type Answer = (request: IncomingMessage, response: ServerResponse) => boolean;

/** Answers as the server of a signed-in person with nothing written: every list is read and empty (one that could not be read has an error in its place). */
export const emptyAccount: Answer = (request, response) => {
  const who = (request.url ?? "").split("?")[0] === "/v1/whoami";
  if (!who && request.method !== "QUERY") return false;
  const data = who ? { id: "usr_g1", name: "g", operator: false } : { items: [] };
  response.writeHead(200, { "Content-Type": "application/json" });
  response.end(JSON.stringify({ ok: true, data, meta: { requestId: "req_fake" } }));
  return true;
};

export const serveBuild = async (
  dist: string,
  port = 0,
  answer: Answer = () => false,
): Promise<Serving> => {
  const server = createServer((request, response) => {
    if (answer(request, response)) return;
    const path = decodeURIComponent((request.url ?? "/").split("?")[0] ?? "/");
    if (path === "/v1/status") {
      response.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      response.end('{"ok":true,"data":{"build":"test"}}');
      return;
    }
    if (/^\/(v1|api|mcp)(\/|$)/.test(path)) {
      response.writeHead(503, { "Content-Type": "application/json" });
      response.end('{"ok":false}');
      return;
    }
    if (path === "/index.html") {
      response.writeHead(307, { Location: "/" }).end();
      return;
    }
    const file = join(dist, normalize(path));
    const found = file.startsWith(dist) && existsSync(file) && statSync(file).isFile();
    if (!found && path !== "/" && request.headers["sec-fetch-mode"] !== "navigate") {
      response.writeHead(404, { "Content-Type": "application/json" });
      response.end('{"ok":false}');
      return;
    }
    const served = found ? file : join(dist, "index.html");
    response.writeHead(200, {
      "Content-Type": TYPES[extname(served)] ?? "application/octet-stream",
      // a worker's own file is never kept by the browser's cache: the browser looks for a new one at every open
      "Cache-Control": "no-cache",
    });
    response.end(readFileSync(served));
  });
  await new Promise<void>((resolve) => server.listen(port, "127.0.0.1", resolve));
  const { port: bound } = server.address() as AddressInfo;
  return {
    origin: `http://127.0.0.1:${bound}`,
    stop: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
};
