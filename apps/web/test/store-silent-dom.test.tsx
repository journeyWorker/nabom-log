// @vitest-environment jsdom
/**
 * A write the device's store does not keep says so, and does not wait for ever (`shared/outbox/outbox.ts` `enqueue`,
 * `shared/sync/sync.tsx` `write`). The page stays where it is with what was typed, the toast says why and what to do,
 * and a store that answers late keeps nothing of the write that was told as not kept.
 */
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import { rowsIn, SEED_OWNER, storeNameOf } from "./support/device-store.ts";
import {
  deviceStopsAnswering,
  forgetSentRequests,
  openApp,
  requestsSent,
  screen,
  useApp,
  waitFor,
} from "./support/dom.tsx";
import { seenThenCutOff } from "./support/flows.tsx";

useApp();

const today = todayOf();
const TITLE = "방 정리";
const TYPED = "저장소가 답하지 않을 때 적은 일정";

/** The page that adds a plan is open and a title is typed. */
const typedOnTheForm = async () => {
  const { user } = await openApp(`/day/${today}/new`);
  await user.type(await screen.findByRole("textbox", { name: m.day_title_label() }), TYPED);
  return user;
};

const titleBox = () =>
  screen.getByRole("textbox", { name: m.day_title_label() }) as HTMLInputElement;

describe("app.offline.19: a store that does not answer", () => {
  test("app.offline.19: the add ends with the reason and what to do, the page and the draft stay, and a store that answers later keeps no row", async () => {
    await seenThenCutOff(TITLE);
    const user = await typedOnTheForm();
    // what was typed is kept on the device as a draft before the store stops answering
    await waitFor(async () =>
      expect(await rowsIn(storeNameOf(SEED_OWNER), "drafts")).toMatchObject([
        { key: expect.stringContaining("schedule-new") },
      ]),
    );
    const store = await deviceStopsAnswering();

    await user.click(screen.getByRole("button", { name: m.common_save() }));
    // the limit is the write's own (`STORE_ANSWER_MS`); the wait is for the toast
    expect(await screen.findByText(m.errors_store_silent(), {}, { timeout: 8000 })).toBeTruthy();
    expect(titleBox().value).toBe(TYPED);
    expect(await rowsIn(storeNameOf(SEED_OWNER), "outbox")).toEqual([]);
    expect(await rowsIn(storeNameOf(SEED_OWNER), "drafts")).toHaveLength(1);

    // the store answers late: the write that was told as not kept is not made then
    store.answer();
    await waitFor(async () => expect(await rowsIn(storeNameOf(SEED_OWNER), "outbox")).toEqual([]));
    expect(titleBox().value).toBe(TYPED);
  }, 20_000);
});

describe("app.offline.20: a store that is not open", () => {
  test("app.offline.20: the add says why when the person is still here, and says nothing when they have gone", async () => {
    await seenThenCutOff(TITLE);
    const user = await typedOnTheForm();
    // dynamic on purpose, as `openApp`'s are: the store is the open launch's own
    const { closeDeviceStore } = await import("~/shared/outbox/db.ts");
    closeDeviceStore();

    await user.click(screen.getByRole("button", { name: m.common_save() }));
    expect(await screen.findByText(m.errors_store_silent())).toBeTruthy();
    expect(titleBox().value).toBe(TYPED);

    // the person who was here is gone (a sign-out, the server's 403 take the mark first): nobody is left to tell
    localStorage.removeItem("nabom.lastViewer");
    await user.click(screen.getByRole("button", { name: m.common_save() }));
    expect(titleBox().value).toBe(TYPED);
    expect(screen.queryAllByText(m.errors_store_silent())).toHaveLength(1);
  }, 20_000);
});

describe("app.logout.12: a store another window deleted", () => {
  test("app.logout.12: the add says nothing of a full device, and the window asks who is signed in, so the login that ended is heard now", async () => {
    const user = await typedOnTheForm();
    // another window signs the person out: it deletes their database and takes the mark of who was here
    const deleting = indexedDB.deleteDatabase(storeNameOf(SEED_OWNER));
    await new Promise<void>((resolve, reject) => {
      deleting.onsuccess = () => resolve();
      deleting.onerror = () => reject(deleting.error);
    });
    localStorage.removeItem("nabom.lastViewer");
    forgetSentRequests();

    await user.click(screen.getByRole("button", { name: m.common_save() }));
    await waitFor(() => expect(requestsSent()).toContain("GET /v1/whoami"));
    expect(screen.queryAllByText(m.errors_device_full())).toHaveLength(0);
    expect(screen.queryAllByText(m.errors_store_silent())).toHaveLength(0);
    expect(titleBox().value).toBe(TYPED);
  }, 20_000);
});
