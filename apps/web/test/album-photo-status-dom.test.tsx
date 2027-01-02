// @vitest-environment jsdom
/**
 * 사진첩 and the picked photos: who speaks of them (the day's card or the head line), what stays as it was while the
 * person is on the screen, what a visit finds after a write (decisions D40), and what it draws of the photos the device
 * still has (D150).
 */
import { fireEvent } from "@testing-library/react";
import { delay, http } from "msw";
import { beforeEach, describe, expect, onTestFinished, test, vi } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { formatShortWeekday, lastDayOf, monthOf, shiftMonth, todayOf } from "~/shared/lib/dates.ts";
import { newId } from "~/shared/lib/ids.ts";
import { ok } from "../mocks/envelope.ts";
import { plan } from "./support/day-world.ts";
import {
  cutConnection,
  forgetSentRequests,
  goOnline,
  goTo,
  mockState,
  openApp,
  requestsSent,
  screen,
  serverIs,
  serverSaysViewerIs,
  serverUses,
  untilReadsHaveLanded,
  useApp,
  waitFor,
  waitingWrites,
  within,
  type Opened,
} from "./support/dom.tsx";
import { methodOf } from "./support/method-of.ts";
import { acceptPhotoUpload, picture } from "./support/photo-pick.ts";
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
const cardName = m.growth_moments_open({ date: formatShortWeekday(today) });

/** Today has a card: a diary and one photo the server holds. */
const todayHasACard = () => {
  serverIs({
    empty: true,
    seed: (state) => {
      const id = newId("pho");
      state.record.days = [{ day: today, diary: "처음 적은 일기" }];
      state.record.photos = [{ id, day: today, order: 1 }];
      state.record.uploads = [id];
    },
  });
  acceptPhotoUpload();
};

/** Today has a card of words: a diary and no photo. */
const todayHasWords = () => {
  serverIs({
    empty: true,
    seed: (state) => {
      state.record.days = [{ day: today, diary: "처음 적은 일기" }];
    },
  });
  acceptPhotoUpload();
};

const card = (): HTMLElement =>
  screen.getByRole("button", { name: cardName }).closest("[data-slot=moment-card]") as HTMLElement;
const cardShown = () => screen.findByRole("button", { name: cardName }).then(card);
const headLine = (within_: ParentNode = document): HTMLElement =>
  within_.querySelector("[data-slot=album-photo-add]") as HTMLElement;
/** What the status cell of a place says of the progress; empty when it says nothing. */
const says = (place: HTMLElement): string =>
  place.querySelector("[data-slot=photo-status] [role=status]")?.textContent ?? "";
/** The pictures of a card's pile. */
const pictures = (of: HTMLElement): number => of.querySelectorAll("img[src*='/thumbnail']").length;
const pickIn = (place: HTMLElement, name: string): void =>
  void fireEvent.change(
    within(place).getByRole("button", { name: m.record_photo_add() }).nextElementSibling as Element,
    { target: { files: [picture(name)] } },
  );
const insightsAsked = (): number =>
  requestsSent().filter((each) => each === "QUERY /v1/insights").length;
/** Every write has gone to the server, and what follows it has been read. */
const allSent = async (): Promise<void> => {
  await waitFor(async () => expect(await waitingWrites()).toEqual([]), { timeout: 5000 });
  await untilReadsHaveLanded();
};
/** Opens today's look back over the screen at its diary. The review is read before a step is drawn. */
const openDiary = async (user: Opened["user"]): Promise<HTMLElement> => {
  await goTo(`/day/${today}/review`);
  // the head says which step it is once one is drawn
  await screen.findByRole("heading", { level: 1, name: /\d\/\d/ }, { timeout: 15_000 });
  await toReviewStep(user, "diary");
  return screen.findByRole("textbox", { name: m.record_diary_label() }, { timeout: 5000 });
};
const typeDiary = async (user: Opened["user"], diary: HTMLElement, text: string): Promise<void> => {
  await user.clear(diary);
  await user.type(diary, text);
  // the diary is saved a moment after the typing stops
  await waitFor(() => expect(mockState().record.days[0]?.diary).toBe(text), { timeout: 6000 });
};
/** Whether a loading shape was drawn while `act` ran and what follows it was drawn. */
const loadingShapeDrawn = async (act: () => Promise<void>): Promise<boolean> => {
  let drawn = false;
  const observer = new MutationObserver((records) => {
    for (const record of records)
      for (const node of record.addedNodes)
        if (
          node instanceof Element &&
          (node.matches("main [data-slot=skeleton]") ||
            node.querySelector("main [data-slot=skeleton]") !== null)
        )
          drawn = true;
  });
  observer.observe(document.body, { childList: true, subtree: true });
  try {
    await act();
  } finally {
    observer.disconnect();
  }
  return drawn;
};

describe("record.photo-status.22 .41: a card while the album is on screen", () => {
  test("record.photo-status.22 record.photo-status.41: what goes up is said on the card and then stands in its pile, on the same card and no new one; the next visit has it too", async () => {
    todayHasACard();
    const { user } = await openApp("/album");
    const shown = await cardShown();
    await waitFor(() => expect(pictures(shown)).toBe(1));
    pickIn(shown, "one.jpg");
    await waitFor(() => expect(mockState().record.photos).toHaveLength(2), { timeout: 5000 });
    await waitFor(() => expect(says(card())).toBe(m.record_photo_status_sent({ count: 1 })), {
      timeout: 5000,
    });
    await allSent();
    // the photo the person added to this card is in its pile once it is up
    await waitFor(() => expect(pictures(card())).toBe(2), { timeout: 5000 });
    expect(screen.getAllByRole("button", { name: cardName })).toHaveLength(1);
    await user.click(screen.getByRole("link", { name: m.common_tab_calendar() }));
    await user.click(screen.getByRole("link", { name: m.common_tab_album() }));
    await waitFor(() => expect(pictures(card())).toBe(2));
    // what the visit held is one person's: another account that signs in while the album is open has none of it
    serverSaysViewerIs({ id: "usr_01890000000070008000000000000002", name: "다른 사람" });
    serverUses(http.all("*/v1/insights", () => ok({ items: [] })));
    goOnline();
    await waitFor(() => expect(screen.queryByRole("button", { name: cardName })).toBeNull(), {
      timeout: 5000,
    });
    // the change of account is over before the app closes: one still going would write that account down over the next test
    await untilReadsHaveLanded();
  });
});

describe("record.photo-status.41: a visit after a write", () => {
  test("record.photo-status.41: the album is read behind once for a batch of writes, and a diary changed and a photo put on are on the card at once", async () => {
    todayHasACard();
    const { user } = await openApp("/album");
    await cardShown();
    await untilReadsHaveLanded();

    // read behind: by the time of the visit the new answer is there, and the visit asks nothing
    forgetSentRequests();
    const first = await openDiary(user);
    // the way to the diary chooses a face: a batch of its own, read behind once
    await waitFor(() => expect(insightsAsked()).toBe(1), { timeout: 5000 });
    await allSent();
    forgetSentRequests();
    await typeDiary(user, first, "고쳐 적은 일기");
    await waitFor(() => expect(insightsAsked()).toBe(1), { timeout: 5000 });
    await allSent();
    expect(insightsAsked()).toBe(1);
    expect(await loadingShapeDrawn(() => goTo("/album"))).toBe(false);
    expect(card().textContent).toContain("고쳐 적은 일기");
    expect(insightsAsked()).toBe(1);

    // still on its way: the words are laid over the card held
    serverUses(
      http.all("*/v1/insights", async () => {
        await delay(2500);
        return undefined;
      }),
    );
    const second = await openDiary(user);
    // a face chosen again on the way is a batch of its own
    await allSent();
    forgetSentRequests();
    await typeDiary(user, second, "세 번째 일기");
    await waitFor(async () => expect(await waitingWrites()).toEqual([]), { timeout: 5000 });
    // a read behind has been asked and is still on its way
    await waitFor(() => expect(insightsAsked()).toBeGreaterThan(0), { timeout: 5000 });
    expect(await loadingShapeDrawn(() => goTo("/album"))).toBe(false);
    expect(card().textContent).toContain("세 번째 일기");
    await untilReadsHaveLanded();

    // a photo the server has taken is laid over too: the card with one photo less than it has is never drawn
    await openDiary(user);
    pickIn(screen.getByRole("region", { name: m.record_section_diary() }), "two.jpg");
    await waitFor(() => expect(mockState().record.photos).toHaveLength(2), { timeout: 5000 });
    await waitFor(async () => expect(await waitingWrites()).toEqual([]), { timeout: 5000 });
    await goTo("/album");
    expect(pictures(card())).toBe(2);
  });
});

/** The server takes no file until the returned function is called. */
const holdUploads = (): (() => void) => {
  const gate = Promise.withResolvers<void>();
  serverUses(
    http.post("*/v1/photos", async () => {
      await gate.promise;
      return undefined;
    }),
  );
  return gate.resolve;
};

/** jsdom has no address for a file in memory: the device's pictures are drawn from one of this. */
const drawFromDevice = (): void => {
  const [make, revoke] = [methodOf(URL, "createObjectURL"), methodOf(URL, "revokeObjectURL")];
  URL.createObjectURL = () => "blob:from-device";
  URL.revokeObjectURL = () => undefined;
  onTestFinished(() => {
    URL.createObjectURL = make;
    URL.revokeObjectURL = revoke;
  });
};

/** A photo picked in today's look back while the server takes none, then the album. */
const enterWhileGoingUp = async (user: Opened["user"]): Promise<void> => {
  await openDiary(user);
  pickIn(screen.getByRole("region", { name: m.record_section_diary() }), "one.jpg");
  await waitFor(
    async () =>
      expect((await waitingWrites()).map((write) => write.operation)).toContain("photos.attach"),
    { timeout: 5000 },
  );
  await goTo("/album");
};

const pileOf = (of: HTMLElement): HTMLElement =>
  of.querySelector("[data-slot=memories-stack]") as HTMLElement;

describe("D150: a visit while a photo is on its way", () => {
  test("record.photo-status.45 record.photo-status.46: the day with no card has one from the first frame, and keeps it as that photo and one added on it go up", async () => {
    drawFromDevice();
    serverIs({ empty: true });
    acceptPhotoUpload();
    const release = holdUploads();
    const { user } = await openApp("/album");
    await untilReadsHaveLanded();
    await enterWhileGoingUp(user);
    // at once: nothing is waited for
    expect(screen.queryByRole("button", { name: cardName })).not.toBeNull();
    await waitFor(() => expect(pileOf(card()).querySelector("img[src^='blob:']")).not.toBeNull());
    const shown = card();
    expect(says(shown)).toBe(m.record_photo_status_sending({ count: 1 }));

    pickIn(shown, "two.jpg");
    await waitFor(() => expect(says(card())).toBe(m.record_photo_status_sending({ count: 2 })), {
      timeout: 5000,
    });
    release();
    await allSent();
    expect(card()).toBe(shown);
    await waitFor(() => expect(pileOf(card()).querySelectorAll("img")).toHaveLength(2), {
      timeout: 5000,
    });
    // the first is still the device's own picture: it is not read again from the server during the visit
    expect(pileOf(card()).querySelectorAll("img[src^='blob:']").length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: cardName })).toHaveLength(1);
  });

  test("record.photo-status.45 record.photo-status.46: a card of words keeps the pile it was given as that photo and one added on it go up", async () => {
    drawFromDevice();
    todayHasWords();
    const release = holdUploads();
    const { user } = await openApp("/album");
    await cardShown();
    await untilReadsHaveLanded();
    await enterWhileGoingUp(user);
    await waitFor(() => expect(pileOf(card())).not.toBeNull());
    const shown = card();
    pickIn(shown, "two.jpg");
    await waitFor(() => expect(says(card())).toBe(m.record_photo_status_sending({ count: 2 })), {
      timeout: 5000,
    });
    release();
    await allSent();
    expect(card()).toBe(shown);
    expect(card().textContent).toContain("처음 적은 일기");
    await waitFor(() => expect(pileOf(card()).querySelectorAll("img")).toHaveLength(2), {
      timeout: 5000,
    });
  });

  test("record.photo-status.49 record.photo-status.46: a photo picked on a card of words stands on it while it goes up, said by the cell that was there, and one added then waits for the day's", async () => {
    drawFromDevice();
    todayHasWords();
    const release = holdUploads();
    await openApp("/album");
    const shown = await cardShown();
    await untilReadsHaveLanded();
    expect(pileOf(shown)).toBeNull();
    const cell = shown.querySelector("[data-slot=photo-status] [role=status]");
    pickIn(shown, "one.jpg");
    // at once: neither the file nor the server is waited for
    expect(pileOf(card())).not.toBeNull();
    await waitFor(() => expect(says(card())).toBe(m.record_photo_status_sending({ count: 1 })), {
      timeout: 5000,
    });
    expect(card().querySelector("[data-slot=photo-status] [role=status]")).toBe(cell);
    await waitFor(() => expect(pileOf(card()).querySelector("img[src^='blob:']")).not.toBeNull());
    expect(card().textContent).toContain("처음 적은 일기");

    pickIn(card(), "two.jpg");
    await waitFor(() => expect(says(card())).toBe(m.record_photo_status_sending({ count: 2 })), {
      timeout: 5000,
    });
    expect(pileOf(card()).querySelectorAll("img")).toHaveLength(1);
    release();
    await allSent();
    expect(card()).toBe(shown);
    await waitFor(() => expect(pileOf(card()).querySelectorAll("img")).toHaveLength(2), {
      timeout: 5000,
    });
  });

  test("record.photo-status.59: a photo picked at the head line for a card of words makes no pile on it until the next visit", async () => {
    todayHasWords();
    await openApp("/album");
    await cardShown();
    await untilReadsHaveLanded();
    pickIn(headLine(), "one.jpg");
    await waitFor(() => expect(mockState().record.photos).toHaveLength(1), { timeout: 5000 });
    await allSent();
    expect(pileOf(card())).toBeNull();
    await goTo("/calendar");
    await goTo("/album");
    await waitFor(() => expect(pictures(card())).toBe(1), { timeout: 5000 });
  });

  test("record.photo-status.48: another account that signs in while a photo goes up sees neither its card nor its picture", async () => {
    drawFromDevice();
    serverIs({ empty: true });
    acceptPhotoUpload();
    const release = holdUploads();
    onTestFinished(release);
    const { user } = await openApp("/album");
    await untilReadsHaveLanded();
    await enterWhileGoingUp(user);
    await waitFor(() => expect(pileOf(card()).querySelector("img[src^='blob:']")).not.toBeNull());

    serverSaysViewerIs({ id: "usr_01890000000070008000000000000002", name: "다른 사람" });
    serverUses(http.all("*/v1/insights", () => ok({ items: [] })));
    goOnline();
    await waitFor(() => expect(screen.queryByRole("button", { name: cardName })).toBeNull(), {
      timeout: 5000,
    });
    // the card that was on the screen fades out in a layer that takes no press and is not read: nothing of it is in what comes
    const blobs = () => [...document.querySelectorAll("img[src^='blob:']")];
    expect(blobs().filter((each) => each.closest("[data-fade-leaving]") === null)).toEqual([]);
    await waitFor(() => expect(blobs()).toEqual([]), { timeout: 5000 });
    // as above: the change of account ends in this test
    await untilReadsHaveLanded();
  });
});

describe("record.photo-status.48: another account's write that is heard late", () => {
  test("record.photo-status.48: a photo another account put on the day is not laid over this one's card", async () => {
    todayHasACard();
    await openApp("/album");
    await cardShown();
    await waitFor(() => expect(pictures(card())).toBe(1));
    await untilReadsHaveLanded();
    // the read behind is still on its way at the next visit: what the server applied since is laid over the card held
    serverUses(
      http.all("*/v1/insights", async () => {
        await delay(2500);
        return undefined;
      }),
    );
    const { holdApplied } = await import("~/shared/outbox/index.ts");
    holdApplied({
      owner: "usr_01890000000070008000000000000002",
      key: newId("key"),
      operation: "photos.attach",
      input: { id: newId("pho"), day: today, order: Date.now() },
      createdAt: Date.now(),
      head: 0,
    });
    await goTo("/calendar");
    await goTo("/album");
    expect(pictures(card())).toBe(1);
  });
});

describe("record.photo-status.29: who speaks of the day picked at the head", () => {
  test("record.photo-status.29: the card in sight does; with the card out of sight the head line does, and goes on when the card comes into sight", async () => {
    todayHasACard();
    await openApp("/album");
    await cardShown();
    await untilReadsHaveLanded();
    cutConnection();

    pickIn(headLine(), "one.jpg");
    await waitFor(() => expect(says(card())).toBe(m.record_photo_status_waiting({ count: 1 })));
    expect(says(headLine())).toBe("");

    // the card is below the screen; jsdom draws nothing, so every other box is empty at the top, which is in sight
    const spy = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (
      this: Element,
    ) {
      return this.getAttribute("data-slot") === "card-photo-status"
        ? new DOMRect(0, 5000, 154, 44)
        : new DOMRect();
    });
    pickIn(headLine(), "two.jpg");
    const both = m.record_photo_status_waiting({ count: 2 });
    await waitFor(() => expect(says(headLine())).toBe(both));
    expect(says(card())).toBe("");
    spy.mockRestore();
    fireEvent.scroll(window);
    expect(says(headLine())).toBe(both);
    expect(says(card())).toBe("");
  });
});

describe("record.photo-status.43: a month never read, with no connection", () => {
  test("record.photo-status.43: the head line says where the picked photo stands", async () => {
    serverIs({ empty: true });
    const { user } = await openApp("/calendar");
    await untilReadsHaveLanded();
    cutConnection();
    await user.click(screen.getByRole("link", { name: m.common_tab_album() }));
    await screen.findByText(m.growth_moments_load_title());
    pickIn(headLine(), "one.jpg");
    await waitFor(() => expect(says(headLine())).toBe(m.record_photo_status_waiting({ count: 1 })));
  });
});

describe("record.photo-status.42: a month with no record, while its screens are on", () => {
  test("record.photo-status.42: a photo put on it shows in no folder and on no card of 이 달의 한 장 until the next visit", async () => {
    const last = shiftMonth(monthOf(today), -1);
    serverIs({ empty: true, seed: (state) => void state.items.push(plan(`${last}-05`, "산책")) });
    acceptPhotoUpload();
    const { user } = await openApp(`/album?m=${last}`);
    const folder = { name: m.growth_month_page_open() };
    await user.click(await screen.findByRole("button", folder, { timeout: 5000 }));
    const page = screen.getByRole("dialog");
    await untilReadsHaveLanded();
    const count = m.growth_month_page_photos({ count: 1 });
    const pile = () => within(page).queryByRole("img", { name: count });
    expect(pile()).toBeNull();
    pickIn(headLine(page), "one.jpg");
    await waitFor(() => expect(mockState().record.photos).toHaveLength(1), { timeout: 5000 });
    expect(mockState().record.photos[0]?.day).toBe(lastDayOf(last));
    await waitFor(
      () => expect(says(headLine(page))).toBe(m.record_photo_status_sent({ count: 1 })),
      { timeout: 5000 },
    );
    await allSent();
    expect(pile()).toBeNull();
    expect(screen.queryByText(count)).toBeNull();
    await user.click(within(page).getByRole("button", { name: m.common_close() }));
    expect(screen.queryByText(count)).toBeNull();
    await goTo("/calendar");
    await goTo(`/album?m=${last}`);
    expect(await screen.findByText(count, {}, { timeout: 5000 })).toBeTruthy();
  });
});
