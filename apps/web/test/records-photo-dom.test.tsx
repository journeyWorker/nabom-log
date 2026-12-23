// @vitest-environment jsdom
/** `반영하지 못한 기록`: the lines of the photos, which stay where the list showed them and open the sheet of their day. */
import { fireEvent } from "@testing-library/react";
import { http } from "msw";
import { beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { formatShortWeekday, todayOf } from "~/shared/lib/dates.ts";
import { failure } from "../mocks/envelope.ts";
import {
  cutConnection,
  goOnline,
  goTo,
  openApp,
  restoreConnection,
  screen,
  serverDoes,
  serverIs,
  serverSaysViewerIs,
  serverUses,
  useApp,
  waitFor,
  waitingWrites,
  within,
} from "./support/dom.tsx";
import { acceptPhotoUpload, chooser, picture } from "./support/photo-pick.ts";
import { jpeg } from "./support/photos.ts";
import { toReviewStep } from "./support/review.ts";

const reduce = vi.hoisted(() => ({ next: vi.fn() }));
/* jsdom draws no picture: a picked file is made small by a stand-in */
vi.mock("~/shared/lib/image/index.ts", async (original) => ({
  ...(await original<typeof import("~/shared/lib/image/index.ts")>()),
  reducePhoto: reduce.next,
}));

useApp();

beforeEach(() => reduce.next.mockResolvedValue({ image: jpeg(), thumbnail: jpeg() }));

const today = todayOf();

/** Two photos picked on today's look back with no connection, so that both wait on the device, then the list of records. */
const twoWaiting = async () => {
  serverIs({ empty: true });
  acceptPhotoUpload();
  const app = await openApp(`/day/${today}/review`);
  await toReviewStep(app.user, "diary");
  await screen.findByRole("button", { name: m.record_photo_add() });
  // the way to the diary chose a face: it has gone before the connection does
  await waitFor(async () => expect(await waitingWrites()).toEqual([]), { timeout: 5000 });
  cutConnection();
  fireEvent.change(chooser(), { target: { files: [picture("one.jpg"), picture("two.jpg")] } });
  await waitFor(async () => expect(await waitingWrites()).toHaveLength(2), { timeout: 5000 });
  await goTo("/rejected");
  return app;
};

const lines = (): ReadonlyArray<HTMLElement> => [
  ...document.querySelectorAll<HTMLElement>("[data-line]"),
];
const keys = () => lines().map((line) => line.dataset["line"]);
const pressOf = (line: HTMLElement) =>
  within(line).queryByRole("button", {
    name: m.record_photo_line_name({ date: formatShortWeekday(today) }),
  });
/* the whole words: `못 올렸어요 ›` holds `올렸어요` */
const saysSent = (line: HTMLElement) =>
  within(line).queryByText(m.record_photo_line_sent()) !== null;
const saysFailed = (line: HTMLElement) =>
  within(line).queryByText(m.record_photo_line_failed()) !== null;

/** The server takes every attach but the first it is asked, which it refuses. */
const refuseOneAttach = () => {
  let asked = 0;
  serverUses(
    http.post("*/v1/photos/:id/attach", () => {
      asked += 1;
      return asked === 1
        ? failure({ code: "PLAN_ITEM_CONFLICT", message: "the server did not accept it" })
        : undefined;
    }),
  );
};

describe("record.photo-status.30 .44: a photo's line holds its place", () => {
  test("record.photo-status.30 record.photo-status.44: one goes up and one is refused where they stand; a changed picture keeps the line and the focus; the next opening puts the list in order", async () => {
    const { user } = await twoWaiting();
    await waitFor(() => expect(lines()).toHaveLength(2));
    const order = keys();
    for (const line of lines()) expect(pressOf(line)).toBeNull();
    refuseOneAttach();
    restoreConnection();
    await waitFor(
      () => {
        expect(lines().filter(saysSent)).toHaveLength(1);
        expect(lines().filter(saysFailed)).toHaveLength(1);
      },
      { timeout: 8000 },
    );
    expect(keys()).toEqual(order);
    expect(
      screen.getByRole("heading", { name: m.rejected_pending_title({ count: 2 }) }),
    ).toBeTruthy();

    // .44: another picture in the place of the refused one
    const failed = lines().find(saysFailed) as HTMLElement;
    const key = failed.dataset["line"];
    await user.click(pressOf(failed) as HTMLElement);
    const sheet = await screen.findByRole("dialog", { name: m.record_photo_sheet_title() });
    fireEvent.change(
      within(sheet).getByRole("button", { name: m.record_photo_choose_other() })
        .nextElementSibling as Element,
      { target: { files: [picture("three.jpg")] } },
    );
    await waitFor(() => expect(lines().filter(saysSent)).toHaveLength(2), { timeout: 8000 });
    expect(keys()).toEqual(order);
    await waitFor(() =>
      expect(document.activeElement?.closest<HTMLElement>("[data-line]")?.dataset["line"]).toBe(
        key,
      ),
    );

    await goTo("/calendar");
    await goTo("/rejected");
    expect(await screen.findByText(m.rejected_empty())).toBeTruthy();
  });
});

describe("record.photo-status.19 .20: a photo the server refused", () => {
  test("record.photo-status.19 record.photo-status.20: it is still listed after the app is opened again, is sent again from its sheet, and another account never sees it", async () => {
    await twoWaiting();
    serverDoes("expired");
    goOnline();
    await waitFor(() => expect(lines().filter(saysFailed)).toHaveLength(2), { timeout: 8000 });

    const { user } = await openApp("/rejected");
    serverDoes("default");
    await waitFor(() => expect(lines().filter(saysFailed)).toHaveLength(2));
    await user.click(pressOf(lines()[0] as HTMLElement) as HTMLElement);
    const sheet = await screen.findByRole("dialog", { name: m.record_photo_sheet_title() });
    await user.click(within(sheet).getByRole("button", { name: m.rejected_resend() }));
    // the words that leave are still drawn while the new ones come in
    await waitFor(
      () => {
        expect(lines().filter(saysSent)).toHaveLength(1);
        expect(lines().filter(saysFailed)).toHaveLength(1);
      },
      { timeout: 8000 },
    );
    expect(lines()).toHaveLength(2);

    serverSaysViewerIs({ id: "usr_01890000000070008000000000000002", name: "다른 사람" });
    await openApp("/rejected");
    expect(await screen.findByText(m.rejected_empty(), {}, { timeout: 5000 })).toBeTruthy();
    expect(lines()).toHaveLength(0);
  });
});
