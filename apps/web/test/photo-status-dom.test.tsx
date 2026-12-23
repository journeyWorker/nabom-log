// @vitest-environment jsdom
/**
 * The line of the day's photos and the sheet of one that did not get on, as a person uses them: what the cell says, what
 * its presses and the sheet's do to the photos, and where the focus goes when what was pressed goes away.
 */
import { fireEvent } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, expect, test, vi } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { formatShortWeekday, todayOf } from "~/shared/lib/dates.ts";
import type * as ImageModule from "~/shared/lib/image/index.ts";
import { ok } from "../mocks/envelope.ts";
import {
  goOffline,
  goOnline,
  goTo,
  mockState,
  openApp,
  screen,
  serverIs,
  serverUses,
  useApp,
  waitFor,
  within,
} from "./support/dom.tsx";
import { rowsInTable } from "./support/device-store.ts";
import { eraseFromSheet, photoIdIn, sheet, sheetGone } from "./support/photo-pick.ts";
import {
  chooseFor,
  diary,
  made,
  onServer,
  openDiary,
  openSheet,
  pick,
  reducingOn,
  refuseReads,
  startDiary,
  tagOfId,
  textOf,
  tiles,
  PICK_WAIT,
} from "./support/photo-order.ts";
import { toReviewStep } from "./support/review.ts";
import { slotButton, slotIsEmpty } from "./support/status.ts";

const reduce = vi.hoisted(() => ({ next: vi.fn() }));
vi.mock("~/shared/lib/image/index.ts", async (original) => ({
  ...(await original<typeof ImageModule>()),
  reducePhoto: reduce.next,
}));

useApp();

const reducing = reducingOn(reduce.next);

beforeEach(() => {
  reduce.next.mockReset();
  tagOfId.clear();
  reducing();
});

const line = (): HTMLElement => {
  const found = document.querySelector<HTMLElement>("[data-slot=day-photo-line]");
  if (found === null) throw new Error("the day has no line of photos yet");
  return found;
};
const cell = (): HTMLElement => line().querySelector("[data-slot=photo-status]") as HTMLElement;
const thumbs = (): ReadonlyArray<HTMLElement> => [
  ...line().querySelectorAll<HTMLElement>("[data-slot=day-photos] > li"),
];
const says = (words: string) =>
  waitFor(() => expect(cell().textContent).toContain(words), PICK_WAIT);
const inCell = (name: string): Promise<HTMLElement> =>
  within(cell()).findByRole("button", { name }, PICK_WAIT);

const openDay = async () => {
  const { user } = await openApp("/day");
  await waitFor(() => expect(line().querySelector("input[type=file]")).not.toBeNull(), PICK_WAIT);
  return user;
};
const pickOnLine = (...tags: ReadonlyArray<string>): void => {
  fireEvent.change(line().querySelector("input[type=file]") as HTMLInputElement, {
    target: { files: tags.map((tag) => new File([tag], `${tag}.jpg`, { type: "image/jpeg" })) },
  });
};

/** The server takes uploads once `gate` lets them through, but not of the tags `down` holds then. */
const uploads = () => {
  const server = { down: new Set<string>(), gate: Promise.resolve() };
  serverUses(
    http.post("*/v1/photos", async ({ request }) => {
      const id = photoIdIn(await request.text());
      if (id === undefined) return HttpResponse.error();
      const rows = (await rowsInTable("photos")) as ReadonlyArray<{
        id: string;
        image: { data: ArrayBuffer };
      }>;
      const row = rows.find((each) => each.id === id);
      if (row === undefined) return HttpResponse.error();
      const tag = new TextDecoder().decode(row.image.data);
      tagOfId.set(id, tag);
      await server.gate;
      if (!navigator.onLine) return HttpResponse.error();
      if (server.down.has(tag)) return new HttpResponse("bad gateway", { status: 500 });
      mockState().record.uploads.push(id);
      return ok({ id });
    }),
  );
  return server;
};

/** Holds the uploads until the returned function lets them go. */
const hold = (server: { gate: Promise<void> }): (() => void) => {
  const { promise, resolve } = Promise.withResolvers<void>();
  server.gate = promise;
  return resolve;
};

test("record.photo-status.01: making small, going up and gone up are said one after another, and the cell keeps its place when it has nothing to say", async () => {
  const made3 = Promise.withResolvers<void>();
  reduce.next.mockImplementation(async (photo: Blob) => {
    await made3.promise;
    return made(photo);
  });
  serverIs({ empty: true });
  await openDay();
  const server = uploads();
  const release = hold(server);
  const place = cell();
  pickOnLine("a", "b", "c");
  await says(m.record_photo_status_reducing({ done: 1, total: 3 }));
  made3.resolve();
  await says(m.record_photo_status_sending({ count: 3 }));
  release();
  await says(m.record_photo_status_sent({ count: 3 }));
  await waitFor(() => expect(cell().textContent).toBe(""), { timeout: 8000 });
  expect(cell()).toBe(place);
}, 30_000);

test("record.photo-status.06 record.photo-status.07 record.photo-status.25 record.photo-status.33: 다시 해보기 sends every failed photo of the day, can be pressed again when it fails again, waits out a lost connection, and the focus goes to the photo", async () => {
  serverIs({ empty: true });
  await openDay();
  const server = uploads();
  server.down = new Set(["a", "b"]);
  pickOnLine("a", "b", "c");
  const many = m.record_photo_status_name({ count: 2 });
  await inCell(many);
  await waitFor(() => expect(onServer()).toEqual(["c"]), PICK_WAIT);
  // the third has gone up here too: until then it is one of the photos still going
  await within(line()).findByRole("button", { name: m.record_photo_open({ n: 3 }) }, PICK_WAIT);

  // it fails again: the same two, and the button takes a press again
  let release = hold(server);
  fireEvent.click(await inCell(m.record_photo_retry()));
  await says(m.record_photo_status_sending({ count: 2 }));
  expect(thumbs()[0]?.contains(document.activeElement)).toBe(true);
  release();
  await inCell(many);
  const again = await inCell(m.record_photo_retry());
  expect(again.getAttribute("aria-disabled")).not.toBe("true");

  // the connection is lost right after the press: they wait, and go up by themselves when it is back
  release = hold(server);
  fireEvent.click(again);
  goOffline();
  await says(m.record_photo_status_waiting({ count: 2 }));
  server.down.clear();
  release();
  goOnline();
  await waitFor(() => expect(onServer()).toEqual(["a", "b", "c"]), PICK_WAIT);
}, 30_000);

test("record.photo-status.13: a photo that goes up while its sheet is open keeps the sheet, and 지우기 then takes nothing", async () => {
  serverIs({ empty: true });
  const user = await openDay();
  const server = uploads();
  server.down = new Set(["a"]);
  pickOnLine("a");
  await inCell(m.record_photo_status_name({ count: 1 }));
  await user.click(
    within(line()).getByRole("button", { name: m.record_photo_name_failed({ n: 1 }) }),
  );
  const open = await sheet();
  expect(open.textContent).toContain(m.record_photo_why_upload());
  server.down.clear();
  goOffline();
  goOnline();
  await says(m.record_photo_status_sent({ count: 1 }));
  expect(onServer()).toEqual(["a"]);
  expect(open.isConnected).toBe(true);
  // the sheet is named by what it says now: that it went up, and no longer that it did not
  expect(screen.getByRole("dialog", { name: m.record_photo_sheet_sent() })).toBe(open);
  await user.click(within(open).getByRole("button", { name: m.record_photo_erase() }));
  // by any name: its title is no longer the one `sheetGone` looks for
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull(), PICK_WAIT);
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(onServer()).toEqual(["a"]);
}, 30_000);

test("record.photo-status.13: 지우기 confirmed for a photo that went up while the question stood takes nothing, and the sheet behind it says it went up", async () => {
  serverIs({ empty: true });
  const user = await openDay();
  const server = uploads();
  server.down = new Set(["a"]);
  pickOnLine("a");
  await inCell(m.record_photo_status_name({ count: 1 }));
  await user.click(
    within(line()).getByRole("button", { name: m.record_photo_name_failed({ n: 1 }) }),
  );
  await user.click(within(await sheet()).getByRole("button", { name: m.record_photo_erase() }));
  const question = await screen.findByRole("alertdialog");
  server.down.clear();
  goOffline();
  goOnline();
  await says(m.record_photo_status_sent({ count: 1 }));
  await user.click(within(question).getByRole("button", { name: m.record_photo_erase() }));
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull(), PICK_WAIT);
  const again = await screen.findByRole(
    "dialog",
    { name: m.record_photo_sheet_sent() },
    { timeout: 5000 },
  );
  expect(again).toBeTruthy();
  expect(onServer()).toEqual(["a"]);
}, 30_000);

test("record.photo-status.08: the line to the next failure keeps its place under an open sheet when the other one goes up, and takes no press", async () => {
  serverIs({ empty: true });
  const user = await openDay();
  const server = uploads();
  server.down = new Set(["a", "b"]);
  pickOnLine("a", "b");
  await inCell(m.record_photo_status_name({ count: 2 }));
  await user.click(
    within(line()).getByRole("button", { name: m.record_photo_name_failed({ n: 1 }) }),
  );
  const open = await sheet();
  expect(open.textContent).toContain(m.record_photo_sheet_position({ n: 1, total: 2 }));
  const next = within(open).getByText(m.record_photo_next()).closest("button") as HTMLButtonElement;
  expect(next.disabled).toBe(false);
  next.focus();
  server.down.delete("b");
  goOffline();
  goOnline();
  await waitFor(() => expect(onServer()).toEqual(["b"]), PICK_WAIT);
  await waitFor(
    () => expect(open.textContent).toContain(m.record_photo_sheet_position({ n: 1, total: 1 })),
    PICK_WAIT,
  );
  expect(next.isConnected).toBe(true);
  expect(next.disabled).toBe(true);
  expect(next.classList.contains("invisible")).toBe(true);
  // the focus stays in the sheet, on its first button
  expect(document.activeElement).toBe(
    within(open).getByRole("button", { name: m.record_photo_retry() }),
  );
  expect(
    within(open).getByRole("button", { name: m.record_photo_retry() }).hasAttribute("disabled"),
  ).toBe(false);
}, 30_000);

test("record.photo-status.08 record.photo-status.12 record.photo-status.21 record.photo-status.37: the cell opens the first failure, 다음 사진 and 첫 사진 go round them, an erase the device cannot keep leaves the photo, and the look back says the same", async () => {
  reducing({ a: "format", b: "size" });
  serverIs({ empty: true });
  const user = await openDay();
  pickOnLine("a", "b");
  const two = m.record_photo_status_name({ count: 2 });
  await user.click(await inCell(two));
  const open = await sheet();
  const position = (n: number) => m.record_photo_sheet_position({ n, total: 2 });
  expect(open.textContent).toContain(m.record_photo_why_format());
  expect(open.textContent).toContain(position(1));
  await user.click(within(open).getByText(m.record_photo_next()));
  await waitFor(() => expect(open.textContent).toContain(m.record_photo_why_size()));
  expect(open.textContent).toContain(position(2));
  await user.click(within(open).getByText(m.record_photo_first()));
  await waitFor(() => expect(open.textContent).toContain(m.record_photo_why_format()));

  // oxlint-disable-next-line typescript/unbound-method -- Called with the store as receiver.
  const remove = IDBObjectStore.prototype.delete;
  const full = vi.spyOn(IDBObjectStore.prototype, "delete").mockImplementation(function (
    this: IDBObjectStore,
    ...asked
  ) {
    if (this.name === "photoSlots")
      throw new DOMException("the storage is full", "QuotaExceededError");
    return remove.apply(this, asked);
  });
  try {
    await eraseFromSheet(open);
    expect(await screen.findByText(m.errors_device_full(), {}, PICK_WAIT)).toBeTruthy();
    const still = await sheet();
    expect(still.textContent).toContain(m.record_photo_why_format());
    await user.keyboard("{Escape}");
    await sheetGone();
    await inCell(two);
  } finally {
    full.mockRestore();
  }

  await goTo(`/day/${todayOf()}/review`);
  await toReviewStep(user, "diary");
  await user.click(await within(diary()).findByRole("button", { name: two }, PICK_WAIT));
  expect((await sheet()).textContent).toContain(m.record_photo_why_format());
}, 30_000);

test("record.photo-status.25 record.photo-status.39: 떼기 gives the focus to the photo beside it and 되돌리기 to the one that comes back, a failed one too", async () => {
  serverIs({ empty: true });
  const user = await openDay();
  const server = uploads();
  server.down = new Set(["b"]);
  pickOnLine("a", "b");
  await inCell(m.record_photo_status_name({ count: 1 }));
  await waitFor(() => expect(onServer()).toEqual(["a"]), PICK_WAIT);

  // the failed photo opens its sheet, and is reached large from the one beside it
  await user.click(
    await within(line()).findByRole("button", { name: m.record_photo_open({ n: 1 }) }),
  );
  const viewer = await screen.findByRole("dialog", { name: m.record_photo_viewer() });
  await user.click(within(viewer).getByRole("button", { name: m.record_photo_next() }));
  await user.click(within(viewer).getByRole("button", { name: m.record_photo_detach() }));
  await waitFor(() => expect(thumbs()).toHaveLength(1), PICK_WAIT);
  await waitFor(() => expect(thumbs()[0]?.contains(document.activeElement)).toBe(true), PICK_WAIT);
  await waitFor(() => slotIsEmpty(), PICK_WAIT);

  await user.click(await screen.findByRole("button", { name: m.common_undo() }));
  await waitFor(() => expect(thumbs()).toHaveLength(2), PICK_WAIT);
  await waitFor(() => expect(thumbs()[1]?.contains(document.activeElement)).toBe(true), PICK_WAIT);
  // it is sent again, and counted again when it fails again
  await slotButton(m.sync_photo_failed({ count: 1 }));
}, 30_000);

test("record.photo-status.31: with no connection, a photo only taken off is said by the cell and by nothing beside the title", async () => {
  const there = "pho_00000000-0000-7000-8000-000000000001";
  const user = await startDiary((state) => {
    state.record.uploads.push(there);
    state.record.photos.push({ id: there, day: todayOf(), order: 1 });
  });
  await user.click(
    await within(diary()).findByRole("button", { name: m.record_photo_open({ n: 1 }) }),
  );
  goOffline();
  await user.click(await screen.findByRole("button", { name: m.record_photo_detach() }));
  const said = await within(diary()).findAllByText(m.record_unsent(), {}, PICK_WAIT);
  expect(said.every((each) => each.closest("[data-slot=photo-status]") !== null)).toBe(true);
});

test("record.photo-status.26: several chosen for one unread place fill the unread places of its pick in order, and the rest goes last", async () => {
  await startDiary();
  uploads();
  const reads = refuseReads(["x", "y", "z"]);
  try {
    pick("x", "y", "z");
    await waitFor(() => expect(tiles()).toEqual(["failed", "failed", "failed"]), PICK_WAIT);
    chooseFor(await openSheet(), "p", "q", "r", "s");
    await sheetGone();
    await waitFor(() => expect(onServer()).toEqual(["p", "q", "r", "s"]), PICK_WAIT);
    await openDiary();
    await waitFor(() => expect(tiles()).toEqual(["p", "q", "r", "s"]), PICK_WAIT);
    slotIsEmpty();
  } finally {
    reads.mockRestore();
  }
}, 30_000);

test("record.photo-status.25: another photo chosen from a card's sheet leaves the focus on the card's 사진 추가, which takes no press while the photo is made small", async () => {
  const slow = Promise.withResolvers<void>();
  reducing({ a: "size" });
  const failing = reduce.next.getMockImplementation() as (photo: Blob) => Promise<unknown>;
  reduce.next.mockImplementation(async (photo: Blob) => {
    if ((await textOf(photo)) === "again") await slow.promise;
    return failing(photo);
  });
  serverIs({
    empty: true,
    seed: (state) => {
      state.record.days = [{ day: todayOf(), diary: "처음 적은 일기" }];
    },
  });
  uploads();
  await openApp("/album");
  const name = m.growth_moments_open({ date: formatShortWeekday(todayOf()) });
  const card = (await screen.findByRole("button", { name }, PICK_WAIT)).closest(
    "[data-slot=moment-card]",
  ) as HTMLElement;
  const add = within(card).getByRole("button", { name: m.record_photo_add() });
  const input = add.nextElementSibling as HTMLInputElement;
  fireEvent.change(input, {
    target: { files: [new File(["a"], "a.jpg", { type: "image/jpeg" })] },
  });
  fireEvent.click(
    await within(card).findByRole(
      "button",
      { name: m.record_photo_status_name_on({ date: formatShortWeekday(todayOf()), count: 1 }) },
      PICK_WAIT,
    ),
  );
  chooseFor(await sheet(), "again");
  await sheetGone();
  await waitFor(() => expect(document.activeElement).toBe(add), PICK_WAIT);
  expect(add.getAttribute("aria-disabled")).toBe("true");
  const chooser = vi.spyOn(input, "click");
  fireEvent.click(add);
  expect(chooser).not.toHaveBeenCalled();
  slow.resolve();
  await waitFor(() => expect(add.getAttribute("aria-disabled")).toBeNull(), PICK_WAIT);
  expect(document.activeElement).toBe(add);
}, 30_000);
