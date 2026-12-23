// @vitest-environment jsdom
/**
 * A window the browser froze while it drew one account comes back after another account signed in on the same browser.
 * The cookie is the other's now: the window sends nothing, opens the app anew, and what was written stays in its
 * writer's store. Nor does it erase anything of the other's for an answer that was the first one's.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, onTestFinished, test, vi } from "vite-plus/test";
import {
  cutConnection,
  forgetSentRequests,
  openApp,
  requestsSent,
  restoreConnection,
  serverDoes,
  screen,
  serverSaysViewerIs,
  settle,
  untilReadsHaveLanded,
  useApp,
  waitFor,
  waitingWrites,
} from "./support/dom.tsx";
import { deviceOf } from "./support/device-store.ts";
import { todayCell } from "./support/flows.tsx";
import {
  lapseSession,
  onViewerForgotten,
  personalKey,
  viewerQuery,
  wipeDevice,
} from "~/shared/auth/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import { uuidv7 } from "~/shared/lib/ids.ts";
import { closeDeviceStore, openDeviceStore } from "~/shared/outbox/db.ts";
import { enqueue } from "~/shared/outbox/outbox.ts";
import { SyncProvider } from "~/shared/sync/index.ts";

useApp();
// the sync of a test that draws it alone stops before the store closes under it
afterEach(() => {
  cleanup();
  closeDeviceStore();
});

const MARK = "nabom.lastViewer";
const A = { id: "usr_seed001", name: "A", operator: false };
const B = { id: "usr_other", name: "B", operator: false };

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

/** The app open on the first account, with a line of theirs waiting, as another window signs the other account in. */
const frozenAsTheOtherSignsIn = async (): Promise<void> => {
  await openApp("/calendar");
  await todayCell();
  cutConnection();
  await deviceOf().outbox.add({
    key: uuidv7(),
    owner: A.id,
    operation: "days.line",
    input: { id: todayOf(), text: "얼기 전에 적은 줄", today: todayOf() },
    createdAt: Date.now(),
  });
  await untilReadsHaveLanded();
  // the other window's login, as this one finds it on waking: the cookie and the mark are theirs, no event was heard
  serverSaysViewerIs(B);
  localStorage.setItem(MARK, JSON.stringify(B));
};

/** The first account's window as far as its marks go, with no app around it: `startSession` listens for the mark so. */
const drawsTheFirst = (): void => {
  openDeviceStore(A.id);
  localStorage.setItem(MARK, JSON.stringify(A));
  onTestFinished(onViewerForgotten(() => undefined));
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
      await frozenAsTheOtherSignsIn();
      const opened = watchOpening();
      forgetSentRequests();

      comeBack();

      await waitFor(() => expect(opened).toHaveBeenCalledWith("/"));
      await settle(800);
      expect(requestsSent()).toEqual([]);
      expect(await waitingWrites()).toMatchObject([{ owner: A.id, operation: "days.line" }]);

      // opened anew, the page it left can still be brought back from the back/forward cache: it is opened anew again
      opened.mockClear();
      window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
      expect(opened).toHaveBeenCalledWith("/");
    },
    20_000,
  );

  test("app.logout.13: 로그아웃 pressed in that window asks the server nothing, leaves no sign-out waiting and opens the app anew", async () => {
    const { user } = await openApp("/settings");
    const logout = await screen.findByRole("button", { name: m.auth_logout() });
    await untilReadsHaveLanded();
    serverSaysViewerIs(B);
    localStorage.setItem(MARK, JSON.stringify(B));
    const opened = watchOpening();
    forgetSentRequests();

    await user.click(logout);

    await waitFor(() => expect(opened).toHaveBeenCalledWith("/"));
    await settle(800);
    expect(requestsSent()).toEqual([]);
    expect(localStorage.getItem("nabom.logoutWaiting")).toBeNull();
    expect(localStorage.getItem(MARK)).toBe(JSON.stringify(B));
  }, 20_000);

  test("app.logout.13: with the mark taken and nothing heard of it, the send that runs sends nothing and the write waits", async () => {
    drawsTheFirst();
    await enqueue(A.id, "days.line", { id: todayOf(), text: "남는 줄", today: todayOf() });
    // taken with no event: the other account is signing in, and its cookie may already be the browser's
    localStorage.removeItem(MARK);
    const client = new QueryClient();
    client.setQueryData(viewerQuery.queryKey, A);
    forgetSentRequests();

    render(
      <QueryClientProvider client={client}>
        <SyncProvider onChange={async () => {}} onWrite={async () => {}}>
          {null}
        </SyncProvider>
      </QueryClientProvider>,
    );
    await settle(800);

    expect(requestsSent()).toEqual([]);
    expect(await waitingWrites()).toMatchObject([{ owner: A.id, operation: "days.line" }]);
  });

  test("app.logout.13: a refusal that comes late to the first account's window takes nothing of the other's", async () => {
    drawsTheFirst();
    openDeviceStore(B.id);
    await enqueue(B.id, "days.line", { id: todayOf(), text: "남의 줄", today: todayOf() });
    openDeviceStore(A.id);
    localStorage.setItem(MARK, JSON.stringify(B));
    watchOpening();
    const client = new QueryClient();

    await lapseSession(client);
    await wipeDevice(client);

    expect(localStorage.getItem(MARK)).toBe(JSON.stringify(B));
    expect(await waitingWrites()).toMatchObject([{ owner: B.id, operation: "days.line" }]);
  });

  test("app.logout.13: a sign-out in that window takes the first account's store and keys, and nothing of the other's", async () => {
    drawsTheFirst();
    await enqueue(A.id, "days.line", { id: todayOf(), text: "앞 줄", today: todayOf() });
    openDeviceStore(B.id);
    await enqueue(B.id, "days.line", { id: todayOf(), text: "남의 줄", today: todayOf() });
    openDeviceStore(A.id);
    localStorage.setItem(personalKey("export", A.id), "exp_a");
    localStorage.setItem(personalKey("export", B.id), "exp_b");
    localStorage.setItem(MARK, JSON.stringify(B));
    watchOpening();

    await wipeDevice(new QueryClient());

    expect(localStorage.getItem(MARK)).toBe(JSON.stringify(B));
    expect(localStorage.getItem(personalKey("export", A.id))).toBeNull();
    expect(localStorage.getItem(personalKey("export", B.id))).toBe("exp_b");
    expect(await waitingWrites()).toMatchObject([{ owner: B.id }]);
  });
});
