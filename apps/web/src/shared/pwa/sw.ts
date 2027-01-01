/// <reference lib="webworker" />
/**
 * The app's service worker (`/sw.js`): it keeps the app's frame on the device, so the app opens with no connection, and
 * the next build's while the app is open, so the app can bring itself up to date (`auto-update.ts`, D82). `vite-plugin-pwa`
 * builds this file and puts the list of the build's files in it (`vite.config.ts`, `injectManifest`).
 *
 * It is Serwist's and not the one Workbox writes, for one option: Workbox's install asks for one file after another, and
 * on a phone that opens the app for seconds at a time over a slow link, the hundred files of a build did not come in
 * before the app was closed (issue 182). What an install that was cut has kept is not asked for again.
 *
 * A new build's worker waits: it takes over only when the page says so (`SKIP_WAITING`, which Serwist listens for), and
 * does not claim the open pages.
 */
import { Duration } from "effect";
import { NetworkFirst, type PrecacheEntry, Serwist } from "serwist";
import { NOTICES_FILE } from "./notices-file.ts";

const NOTICES_NETWORK_TIMEOUT = Duration.seconds(5);

declare const self: ServiceWorkerGlobalScope & {
  /** The build's files, as the build lists them. */
  readonly __WB_MANIFEST: Array<PrecacheEntry>;
};

new Serwist({
  importScripts: ["/push-sw.js"],
  precacheEntries: self.__WB_MANIFEST,
  precacheOptions: {
    // the name the workers made by Workbox keep the files under: what a device already has is not asked for again
    cacheName: `workbox-precache-v2-${self.registration.scope}`,
    cleanupOutdatedCaches: true,
    concurrency: 8,
    navigateFallback: "index.html",
    navigateFallbackDenylist: [/^\/v1\//, /^\/api\//, /^\/mcp/],
  },
  // the notices are no part of an install: the server's as long as it answers (5 s), else the last ones this device was given
  runtimeCaching: [
    {
      matcher: `/${NOTICES_FILE}`,
      handler: new NetworkFirst({
        cacheName: "notices",
        networkTimeoutSeconds: Duration.toSeconds(NOTICES_NETWORK_TIMEOUT),
        plugins: [
          {
            // an error of the server, or a page in the file's place, is no answer: it is not kept, and the kept one is given
            fetchDidSucceed: ({ response }) => {
              const type = response.headers.get("Content-Type") ?? "";
              if (response.ok && type.startsWith("application/json"))
                return Promise.resolve(response);
              return Promise.reject(new Error("the server did not answer with the notices"));
            },
          },
        ],
      }),
    },
  ],
}).addEventListeners();
