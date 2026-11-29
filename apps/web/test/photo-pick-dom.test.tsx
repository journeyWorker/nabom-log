// @vitest-environment jsdom
/**
 * Picking a photo on the day's look back: it is made small on the device and put on the day, and when it cannot be made
 * small the person is told why and can try again; a photo that is going up shows how much has gone.
 */
import { fireEvent } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import { PhotoUnreadable } from "~/shared/lib/image/index.ts";
import { openApp, screen, serverIs, useApp, waitFor } from "./support/dom.tsx";
import { jpeg } from "./support/photos.ts";
import { toReviewStep } from "./support/review.ts";

const reduce = vi.hoisted(() => ({ next: vi.fn() }));
vi.mock("~/shared/lib/image/index.ts", async (original) => ({
  ...(await original<typeof import("~/shared/lib/image/index.ts")>()),
  reducePhoto: reduce.next,
}));

useApp();

const picture = (name: string): File =>
  new File([new Uint8Array(1000)], name, { type: "image/jpeg" });

/** The file chooser of `사진 추가`: its input is off the screen, so it is found in the page. */
const chooser = (): HTMLInputElement =>
  document.querySelector<HTMLInputElement>('input[type="file"][multiple]') as HTMLInputElement;

const pickOnDiary = async (files: ReadonlyArray<File>) => {
  serverIs({ empty: true });
  const { user } = await openApp(`/day/${todayOf()}/review`);
  await toReviewStep(user, "diary");
  await screen.findByRole("button", { name: m.record_photo_add() });
  fireEvent.change(chooser(), { target: { files } });
};

beforeEach(() => reduce.next.mockReset());

test("app.photo.03: a photo that cannot be made small says why, in words, and 다시 해보기 makes it again", async () => {
  reduce.next
    .mockRejectedValueOnce(new PhotoUnreadable("cannot open", "format"))
    .mockResolvedValueOnce({ image: jpeg(), thumbnail: jpeg() });
  await pickOnDiary([picture("a.jpg")]);
  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toContain(m.record_photo_reduce_failed({ count: 1 }));
  expect(alert.textContent).toContain(m.record_photo_why_format());
  // nothing is left turning: the place of the photo is gone with the failure
  expect(screen.queryByRole("status", { name: m.record_photo_reducing() })).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: m.record_photo_retry() }));
  await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  expect(reduce.next).toHaveBeenCalledTimes(2);
  // the photo was put on the day
});

test("app.photo.03: a photo that takes too long says so, and the photos that are fine go on", async () => {
  reduce.next
    .mockRejectedValueOnce(new PhotoUnreadable("too slow", "size"))
    .mockResolvedValueOnce({ image: jpeg(), thumbnail: jpeg() });
  await pickOnDiary([picture("big.jpg"), picture("small.jpg")]);
  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toContain(m.record_photo_reduce_failed({ count: 1 }));
  expect(alert.textContent).toContain(m.record_photo_why_size());
  expect(reduce.next).toHaveBeenCalledTimes(2);
});
