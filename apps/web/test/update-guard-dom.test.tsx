// @vitest-environment jsdom
/**
 * What the app's update and the person's photos and words do to each other (D82: a write is never cut). A newer build that
 * is ready does not draw the page again while photos are being made smaller or a text that was just typed is being put on
 * the device, and takes over when they are kept; and photos that failed on one day are not made again on another.
 */
import { fireEvent, within } from "@testing-library/react";
import { http } from "msw";
import { beforeEach, expect, onTestFinished, test, vi } from "vite-plus/test";
import { failure } from "../mocks/envelope.ts";
import { m } from "~/shared/i18n/index.ts";
import { addDays, todayOf } from "~/shared/lib/dates.ts";
import { PhotoUnreadable, type ReducedPhoto } from "~/shared/lib/image/index.ts";
import {
  deviceStopsAnswering,
  goOffline,
  goTo,
  openApp,
  screen,
  serverCannotTakeWrites,
  serverIs,
  serverUses,
  settle,
  useApp,
  waitFor,
  waitingWrites,
} from "./support/dom.tsx";
import { cellSays, diary, tiles } from "./support/photo-order.ts";
import { jpeg } from "./support/photos.ts";
import { toReviewStep } from "./support/review.ts";
import { aNewBuildIsReady, theBrowserHasANewBuild } from "./support/new-build.ts";
import { openStatus } from "./support/status.ts";

const reduce = vi.hoisted(() => ({ next: vi.fn() }));
vi.mock("~/shared/lib/image/index.ts", async (original) => ({
  ...(await original<typeof import("~/shared/lib/image/index.ts")>()),
  reducePhoto: reduce.next,
}));

useApp();
beforeEach(() => reduce.next.mockReset());

const today = todayOf();
const picture = (name: string): File =>
  new File([new Uint8Array(1000)], name, { type: "image/jpeg" });

/** The input opened by the visible action, not a hidden chooser on a covered page. */
const chooser = (): HTMLInputElement =>
  screen.getByRole("button", { name: m.record_photo_add() }).nextElementSibling as HTMLInputElement;

const onDiary = async (day = today) => {
  serverIs({ empty: true });
  const { user } = await openApp(`/day/${day}/review`);
  await toReviewStep(user, "diary");
  await screen.findByRole("button", { name: m.record_photo_add() });
  return user;
};

test.each(["diary", "day"])(
  "app.pwa.13: a newer build waits for photos being made small from the %s",
  async (surface) => {
    const reduced = Promise.withResolvers<ReducedPhoto>();
    reduce.next.mockReturnValueOnce(reduced.promise);
    if (surface === "diary") await onDiary();
    else {
      serverIs({ empty: true });
      await openApp("/day");
      await screen.findByRole("button", { name: m.record_photo_add() });
    }
    fireEvent.change(chooser(), { target: { files: [picture("a.jpg")] } });
    await screen.findByRole(surface === "diary" ? "status" : "img", {
      name: m.record_photo_reducing(),
    });

    const build = await aNewBuildIsReady();
    await settle(50);
    expect(build.tookOver()).toBe(false);

    reduced.resolve({ image: jpeg(), thumbnail: jpeg() });
    await waitFor(() => expect(build.tookOver()).toBe(true));
  },
);

test("app.pwa.14: the server turns the build away while photos are being made small: they are kept first, then the page is drawn again", async () => {
  vi.stubEnv("PROD", true);
  onTestFinished(() => void vi.unstubAllEnvs());
  const reduced = Promise.withResolvers<ReducedPhoto>();
  reduce.next.mockReturnValueOnce(reduced.promise);
  await onDiary();
  // no connection: what is kept stays in the outbox, as a write turned away by the server does
  goOffline();
  fireEvent.change(chooser(), { target: { files: [picture("a.jpg")] } });
  await screen.findByRole("status", { name: m.record_photo_reducing() });

  const build = theBrowserHasANewBuild();
  const { updateNow } = await import("~/shared/pwa/auto-update.ts");
  void updateNow();
  await settle(100);
  expect(build.tookOver()).toBe(false);

  reduced.resolve({ image: jpeg(), thumbnail: jpeg() });
  await waitFor(() => expect(build.tookOver()).toBe(true));
  // the photo was put on the device before the page was drawn again: it goes up from the new build
  expect(JSON.stringify(await waitingWrites())).toContain("photos.attach");
});

test("app.pwa.13: a diary that was just typed and left is put on the device before the newer build takes over", async () => {
  const user = await onDiary();
  serverCannotTakeWrites();
  const store = await deviceStopsAnswering();
  const field = await screen.findByRole("textbox", { name: m.record_diary_label() });
  await user.click(field);
  await user.type(field, "오늘은 초록해");

  // the build is ready while the field has the focus: it waits for the field to be left
  const build = await aNewBuildIsReady();
  await settle(50);
  expect(build.tookOver()).toBe(false);

  // the field is left, and the text is on its way to the device's store but is not in it yet
  await user.tab();
  await settle(50);
  expect(build.tookOver()).toBe(false);

  store.answer();
  await waitFor(() => expect(build.tookOver()).toBe(true));
  expect(JSON.stringify(await waitingWrites())).toContain("오늘은 초록해");
});

test("app.photo.03: photos that failed on one day are not made again on another day, and nothing of them is put on it", async () => {
  const yesterday = addDays(today, -1);
  reduce.next.mockRejectedValueOnce(new PhotoUnreadable("cannot open", "format"));
  const user = await onDiary();
  fireEvent.change(chooser(), { target: { files: [picture("a.jpg")] } });
  await cellSays(1);
  expect(tiles()).toEqual(["failed"]);

  // the same app, on another day's look back (not opened again)
  await goTo(`/day/${yesterday}/review`);
  await toReviewStep(user, "diary");
  await screen.findByRole("button", { name: m.record_photo_add() });
  await settle(100);
  // the app bar goes on counting it, as it does the failures of every day
  expect(screen.getByRole("alert").textContent).toBe(m.sync_photo_failed({ count: 1 }));
  // it is a failure of that day: this one has no place for it, says nothing of it, and has nothing to try again
  expect(tiles()).toEqual([]);
  expect(
    within(diary()).queryByRole("button", { name: m.record_photo_status_name({ count: 1 }) }),
  ).toBeNull();
  expect(screen.queryByRole("button", { name: m.record_photo_retry() })).toBeNull();
  expect(reduce.next).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(await waitingWrites())).not.toContain("photos.attach");
});

test("app.design.30: the server turns a build away on a read, and the page was drawn again a moment ago: the line says the app is out of date", async () => {
  // the build of a real page (the update does nothing in development), drawn again for this 5 seconds ago
  vi.stubEnv("PROD", true);
  onTestFinished(() => void vi.unstubAllEnvs());
  sessionStorage.setItem("nabom.update-reloaded-at", String(Date.now() - 5000));
  serverIs();
  // only reads are turned away, and what is asked of the server about who is signed in is answered
  serverUses(
    http.all("*/v1/*", ({ request }) =>
      (request.method === "GET" || request.method === "QUERY") && !request.url.endsWith("/whoami")
        ? failure({ code: "CLIENT_UNSUPPORTED", message: "this app is out of date" })
        : undefined,
    ),
  );
  const { user } = await openApp("/settings");
  // said in the head at once, beside the name, with its press: the sheet is not where it hides
  const press = await screen.findByRole("button", {
    name: new RegExp(m.errors_reload()),
  });
  expect(press.getAttribute("data-slot")).toBe("status-prompt");
  const sheet = await openStatus(user, new RegExp(m.errors_unsupported_title()));
  expect(within(sheet).getByRole("button", { name: m.errors_reload() })).toBeTruthy();
});
