// @vitest-environment jsdom
/**
 * A window the browser froze while it drew one account comes back after another account signed in on the same browser.
 * The cookie is the other's now: the window sends nothing, opens the app anew, and what was written stays in its
 * writer's store.
 */
import { describe, expect, onTestFinished, test, vi } from "vite-plus/test";
import { todayOf } from "~/shared/lib/dates.ts";
import { uuidv7 } from "~/shared/lib/ids.ts";
import {
  cutConnection,
  forgetSentRequests,
  openApp,
  requestsSent,
  restoreConnection,
  serverDoes,
  serverSaysViewerIs,
  settle,
  untilReadsHaveLanded,
  useApp,
  waitFor,
  waitingWrites,
} from "./support/dom.tsx";
import { deviceOf } from "./support/device-store.ts";
import { todayCell } from "./support/flows.tsx";

useApp();

const A = "usr_seed001";
const B = { id: "usr_other", name: "봄이" };

/** jsdom cannot open a page: what the window asks the browser to open is what is looked at. */
const watchOpening = () => {
  const opened = vi.fn();
  const real = window.location;
  vi.stubGlobal("location", {
    get href() {
      return real.href;
    },
    get origin() {
      return real.origin;
    },
    get pathname() {
      return real.pathname;
    },
    get search() {
      return real.search;
    },
    get hash() {
      return real.hash;
    },
    replace: opened,
  });
  onTestFinished(() => void vi.unstubAllGlobals());
  return opened;
};

/** The connection is there again, with no `online` event: the window was frozen while it came back. */
const connectionWasBack = (): void => {
  serverDoes("default");
  Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
};

describe("app.logout.13: another window of the device signed another account in", () => {
  test.each([
    ["the connection comes back", restoreConnection],
    [
      "it comes to the front",
      () => {
        connectionWasBack();
        document.dispatchEvent(new Event("visibilitychange"));
      },
    ],
    [
      "it comes back from the back/forward cache",
      () => {
        connectionWasBack();
        window.dispatchEvent(new Event("pageshow"));
      },
    ],
  ])(
    "app.logout.13: the window that still draws the first sends none of their writes as the other when %s",
    async (_, comeBack) => {
      await openApp("/calendar");
      await todayCell();
      cutConnection();
      await deviceOf().outbox.add({
        key: uuidv7(),
        owner: A,
        operation: "days.line",
        input: { id: todayOf(), text: "얼기 전에 적은 줄", today: todayOf() },
        createdAt: Date.now(),
      });
      await untilReadsHaveLanded();
      // the other window's login, as this one finds it on waking: the cookie and the mark are theirs, no event was heard
      serverSaysViewerIs(B);
      localStorage.setItem("nabom.lastViewer", JSON.stringify({ ...B, operator: false }));
      const opened = watchOpening();
      forgetSentRequests();

      comeBack();

      await waitFor(() => expect(opened).toHaveBeenCalledWith("/"));
      await settle(800);
      expect(requestsSent()).toEqual([]);
      expect(await waitingWrites()).toMatchObject([{ owner: A, operation: "days.line" }]);
    },
    20_000,
  );
});
