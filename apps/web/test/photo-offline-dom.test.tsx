// @vitest-environment jsdom
/**
 * A day's card opened with no connection (the app was closed and opened again in the train): the photos already on the
 * server could not be read, and when the connection comes back the pictures are asked for again. QA 2026-11-30 P1-1: the
 * card kept the empty places for ever, though the photos were on the server.
 */
import { DEFAULT_EMOTIONS, type PhotoState } from "@nabom/domain";
import { fireEvent, within } from "@testing-library/react";
import { delay, http } from "msw";
import { expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { monthOf, shiftMonth, todayOf } from "~/shared/lib/dates.ts";
import { newId } from "~/shared/lib/ids.ts";
import {
  cutConnection,
  goOffline,
  goOnline,
  mockState,
  openApp,
  restoreConnection,
  settle,
  serverIs,
  serverUses,
  useApp,
  waitFor,
} from "./support/dom.tsx";

useApp();

const [FEELING] = DEFAULT_EMOTIONS.map((emotion) => emotion.id);
const DAY = `${shiftMonth(monthOf(todayOf()), -1)}-17`;

/** The thumbnails a card draws. */
const pictures = (card: HTMLElement): ReadonlyArray<HTMLImageElement> =>
  [...card.querySelectorAll<HTMLImageElement>("img:not([inert] *)")].filter((img) =>
    (img.getAttribute("src") ?? "").includes("/thumbnail"),
  );

const withFourPhotos = (): void => {
  serverIs({
    seed: (state) => {
      const photos = [1, 2, 3, 4].map((order): PhotoState => ({
        id: newId("pho"),
        day: DAY,
        order,
      }));
      state.record.days = [{ day: DAY, mood: FEELING as string, line: "독서 모임 책을 골랐다" }];
      state.record.photos = photos;
      state.record.uploads = photos.map((each) => each.id);
    },
  });
};

/** The card's pile draws three of the day's four photos (`+1` for the rest). */
const SHOWN = 3;

const cardOf = (): Promise<HTMLElement> =>
  waitFor(() => {
    const found = document.querySelector<HTMLElement>("[data-slot=day-card]");
    if (found === null || pictures(found).length !== SHOWN)
      throw new Error("the card has not drawn its photos");
    return found;
  });

test("a card opened with no connection says its photos show when the connection is back, and asks for them again then", async () => {
  withFourPhotos();
  // the card was opened with a connection, then the app was closed; it is opened again in the train
  await openApp(`/day/${DAY}/review`);
  await cardOf();
  cutConnection();
  await openApp(`/day/${DAY}/review`);
  const card = await cardOf();
  // the browser could not open them: it has no connection
  for (const img of pictures(card)) fireEvent.error(img);
  expect(pictures(card)).toHaveLength(0);
  // the places are not blank: each says the photo shows once the connection is back
  // the front photo of the pile is what a reader is told; the two behind it are drawn the same
  expect(within(card).getAllByRole("img", { name: m.record_photo_offline() })).toHaveLength(1);
  expect(within(card).getAllByText(m.record_photo_offline())).toHaveLength(SHOWN);
  expect(mockState().record.photos).toHaveLength(4);
  restoreConnection();
  await waitFor(() => expect(pictures(card)).toHaveLength(SHOWN), { timeout: 3000 });
  expect(within(card).queryAllByRole("img", { name: m.record_photo_offline() })).toHaveLength(0);
  // they opened: a connection lost again does not take back the pictures that are there
  for (const img of pictures(card)) fireEvent.load(img);
  cutConnection();
  await settle(200);
  expect(pictures(card)).toHaveLength(SHOWN);
}, 30_000);

test("a picture that could not be opened while the browser still said it was online is asked for again when the connection comes back", async () => {
  withFourPhotos();
  await openApp(`/day/${DAY}/review`);
  const card = await cardOf();
  for (const img of pictures(card)) fireEvent.error(img);
  // no word of a connection that was not lost: the picture could not be opened
  expect(within(card).getAllByText(m.record_photo_load_failed())).toHaveLength(SHOWN);
  goOffline();
  await settle(200);
  expect(pictures(card)).toHaveLength(0);
  goOnline();
  await waitFor(() => expect(pictures(card)).toHaveLength(SHOWN), { timeout: 3000 });
}, 30_000);

test("a written day opens at its card with its pile, though its photos are read later than the day: the diary's lines are not pushed down when they come (C-1)", async () => {
  withFourPhotos();
  serverUses(
    http.all("*/v1/photos", async ({ request }) => {
      if (request.method === "QUERY") await delay(600);
      return undefined;
    }),
  );
  await openApp(`/day/${DAY}/review`);
  // the first time the card is there, the pile is in it
  const card = await waitFor(
    () => {
      const found = document.querySelector<HTMLElement>("[data-slot=day-card]");
      if (found === null) throw new Error("no card yet");
      return found;
    },
    { timeout: 5000, interval: 5 },
  );
  expect(within(card).getByRole("button", { name: m.record_card_edit_photos() })).toBeDefined();
}, 30_000);
