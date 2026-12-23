// @vitest-environment jsdom
/**
 * A photo going up says how far it has gone on its own tile (Avara `upload` with `progress` circular): the value is the
 * one the sending has (D83). The first test draws the day's grid alone; the ones after it pick photos on the screen and
 * say what their tiles and the cell beside `사진 & 일기` tell when the sending stops.
 */
import "./support/dom-env.ts";
import type { PhotoState } from "@nabom/domain";
import type { PhotoStatus } from "~/shared/outbox/index.ts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { createRef } from "react";
import { beforeEach, expect, onTestFinished, test, vi } from "vite-plus/test";
import { PhotoGrid } from "~/entities/day-record/ui/photo-diary/photo-grid.tsx";
import { m } from "~/shared/i18n/index.ts";
import type * as ImageModule from "~/shared/lib/image/index.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import { newId } from "~/shared/lib/ids.ts";
import { inputInvalid, ok } from "../mocks/envelope.ts";
import {
  goOffline,
  goOnline,
  mockState,
  openApp,
  screen,
  serverBackToMock,
  serverIs,
  serverUses,
  settle,
  useApp,
  waitFor,
  waitingWrites,
  within,
} from "./support/dom.tsx";
import { cellSays, diary, retryAll } from "./support/photo-order.ts";
import {
  acceptPhotoUpload,
  chooser,
  photoIdIn,
  pickOnDiary,
  picture,
} from "./support/photo-pick.ts";
import { jpeg } from "./support/photos.ts";
import { toReviewStep } from "./support/review.ts";
import { slotButton } from "./support/status.ts";

const reduce = vi.hoisted(() => ({ next: vi.fn() }));
vi.mock("~/shared/lib/image/index.ts", async (original) => ({
  ...(await original<typeof ImageModule>()),
  reducePhoto: reduce.next,
}));

useApp();

beforeEach(() => reduce.next.mockReset());

test("app.design.82: a photo being sent says the percent it has, one waiting its turn says it waits, one that failed says it did not go up, and the ring is the same value", () => {
  const day = todayOf();
  const first: PhotoState = { id: newId("pho"), day, order: 1 };
  const second: PhotoState = { id: newId("pho"), day, order: 2 };
  const grid = (...statuses: ReadonlyArray<PhotoStatus>) => (
    <QueryClientProvider client={new QueryClient()}>
      <PhotoGrid
        listRef={null}
        tiles={[first, second].map((photo, at) => ({
          id: photo.id,
          order: photo.order,
          photo: { ...photo, waiting: true },
          status: statuses[at],
        }))}
        pending={false}
        done={0}
        total={0}
        earlier={new Set()}
        turn={0}
        onOpen={() => undefined}
        onOpenSheet={() => undefined}
        onPick={() => undefined}
        pickerRef={createRef<HTMLButtonElement>()}
      />
    </QueryClientProvider>
  );
  // the mark is for the eye: a reader is told by the photo's own name
  const ring = () =>
    screen.getByRole("progressbar", { hidden: true }).getAttribute("aria-valuenow");
  const drawn = render(
    grid({ kind: "sending", progress: 0.4 }, { kind: "sending", progress: undefined }),
  );
  expect(ring()).toBe("40");
  expect(screen.getByRole("button", { name: m.record_photo_name_sending({ n: 1 }) })).toBeTruthy();
  expect(screen.getAllByText(m.record_photo_percent({ percent: 40 }))).toHaveLength(1);
  expect(screen.getAllByText(m.record_photo_uploading())).toHaveLength(1);
  drawn.rerender(
    grid({ kind: "sending", progress: 0.75 }, { kind: "failed", why: "send", retryable: true }),
  );
  expect(ring()).toBe("75");
  expect(screen.getByText(m.record_photo_not_up())).toBeTruthy();
  // the failed one is pressed for its sheet, and is named for what it is
  expect(screen.getByRole("button", { name: m.record_photo_name_failed({ n: 2 }) })).toBeTruthy();
});

/** What the tile of each photo that has not gone up says now, in their order (the day's row under the look back has its own marks). */
const tileWords = (): ReadonlyArray<string | null> =>
  [...diary().querySelectorAll("[data-slot=photo-mark] [data-fade-active]")].map(
    (face) => face.textContent,
  );

/** Whether an upload is the first tile's, by the id the request holds: the tiles stand in the order of the waiting writes. */
const ofFirstTile = async (id: string | undefined): Promise<boolean> => {
  const [first] = await waitingWrites();
  return id === (first?.input as { readonly id: string } | undefined)?.id;
};

/** Picks two photos with no connection, so that both wait on the device and are sent side by side once it is back. */
const pickTwoSentTogether = async (server: Parameters<typeof serverUses>[0]) => {
  await pickOnDiary([picture("a.jpg"), picture("b.jpg")], goOffline);
  await waitFor(async () => expect(await waitingWrites()).toHaveLength(2));
  serverUses(server);
  goOnline();
};

test("app.photo.09: a photo that failed says on its tile that it did not go up while the one beside it is still going up", async () => {
  reduce.next.mockResolvedValue({ image: jpeg(), thumbnail: jpeg() });
  const release = Promise.withResolvers<void>();
  try {
    await pickOnDiary([picture("a.jpg"), picture("b.jpg")], () => {
      serverUses(
        http.post("*/v1/photos", async ({ request }) => {
          const id = photoIdIn(await request.text());
          if (await ofFirstTile(id)) return new HttpResponse("bad gateway", { status: 500 });
          await release.promise;
          return ok({ id });
        }),
      );
    });
    // each tile's own words now, not those of a face that is leaving
    await waitFor(() =>
      expect(tileWords()).toEqual([
        m.record_photo_not_up(),
        expect.stringContaining(m.record_photo_uploading()),
      ]),
    );
  } finally {
    release.resolve();
  }
});

test("app.photo.09: a photo the server refuses stops turning while the one beside it is still going up", async () => {
  reduce.next.mockResolvedValue({ image: jpeg(), thumbnail: jpeg() });
  const release = Promise.withResolvers<void>();
  try {
    await pickTwoSentTogether(
      http.post("*/v1/photos", async ({ request }) => {
        const id = photoIdIn(await request.text());
        if (await ofFirstTile(id)) return inputInvalid("not a photo", "image");
        await release.promise;
        return ok({ id });
      }),
    );
    await waitFor(() =>
      expect(tileWords()).toEqual([
        m.record_photo_not_up(),
        expect.stringContaining(m.record_photo_uploading()),
      ]),
    );
  } finally {
    release.resolve();
  }
});

test("app.photo.09: 다시 해보기 pressed while the photo beside it goes up sends the failed one again as soon as that one is done", async () => {
  reduce.next.mockResolvedValue({ image: jpeg(), thumbnail: jpeg() });
  const beside = Promise.withResolvers<void>();
  const again = Promise.withResolvers<void>();
  const askedOnce = Promise.withResolvers<void>();
  let failed = false;
  try {
    await pickTwoSentTogether(
      http.post("*/v1/photos", async ({ request }) => {
        const id = photoIdIn(await request.text());
        if (!(await ofFirstTile(id))) await beside.promise;
        else if (!failed) {
          failed = true;
          return new HttpResponse("bad gateway", { status: 500 });
        } else {
          askedOnce.resolve();
          await again.promise;
        }
        mockState().record.uploads.push(id as string);
        return ok({ id });
      }),
    );
    await retryAll();
    // the timed tries are held back: what sends the photo now is the press alone
    vi.useFakeTimers({ toFake: ["setTimeout"] });
    // also when the test times out waiting, so the tests after it have real timers
    onTestFinished(() => void vi.useRealTimers());
    beside.resolve();
    await askedOnce.promise;
    vi.useRealTimers();
    // the try that had failed before the press is not told again while the new one is on its way
    await waitFor(() =>
      expect(
        within(diary()).queryByRole("button", { name: m.record_photo_status_name({ count: 1 }) }),
      ).toBeNull(),
    );
  } finally {
    beside.resolve();
    again.resolve();
  }
  await waitFor(() => expect(mockState().record.photos).toHaveLength(2));
});

test("app.photo.09 record.photo-status.35: a photo behind a write the server cannot take is not said to have failed, and goes up once that write has", async () => {
  reduce.next.mockResolvedValue({ image: jpeg(), thumbnail: jpeg() });
  serverIs({ empty: true });
  serverUses(http.post("*/v1/days/*/line", () => new HttpResponse("bad gateway", { status: 500 })));
  const { user } = await openApp(`/day/${todayOf()}/review`);
  await toReviewStep(user, "line");
  await user.type(screen.getByRole("textbox", { name: m.record_line_label() }), "한 줄");
  await toReviewStep(user, "diary");
  await waitFor(async () =>
    expect((await waitingWrites()).map((row) => row.operation)).toEqual(["days.line"]),
  );

  fireEvent.change(chooser(), { target: { files: [picture("a.jpg")] } });
  await waitFor(() => expect(tileWords()).toEqual([m.record_photo_uploading()]));
  // the line is what waits; the photo was not tried, and is no failure
  await slotButton(m.sync_pending({ count: 1 }));
  expect(
    within(diary()).queryByRole("button", { name: m.record_photo_status_name({ count: 1 }) }),
  ).toBeNull();

  serverBackToMock();
  acceptPhotoUpload();
  goOffline();
  goOnline();
  await waitFor(() => expect(mockState().record.photos).toHaveLength(1));
});

test("app.photo.10: a connection lost while a photo goes up leaves it standing, to go up when there is one", async () => {
  reduce.next.mockResolvedValue({ image: jpeg(), thumbnail: jpeg() });
  await pickOnDiary([picture("a.jpg")], () => {
    serverUses(
      http.post("*/v1/photos", () => {
        goOffline();
        return HttpResponse.error();
      }),
    );
  });
  await waitFor(() => expect(tileWords()).toEqual([m.record_photo_goes_later()]));
  // nothing failed that the person could try again: the cell says it waits
  await settle(300);
  expect(screen.getAllByText(m.record_photo_status_waiting({ count: 1 }))).not.toHaveLength(0);
  expect(within(diary()).queryByRole("button", { name: m.record_photo_retry() })).toBeNull();

  serverBackToMock();
  acceptPhotoUpload();
  goOnline();
  await waitFor(() => expect(mockState().record.photos).toHaveLength(1));
});

test("app.photo.09: a photo whose files went up and whose attach did not says so, and does not go on turning", async () => {
  reduce.next.mockResolvedValue({ image: jpeg(), thumbnail: jpeg() });
  await pickOnDiary([picture("a.jpg")], () => {
    acceptPhotoUpload();
    serverUses(
      http.post("*/v1/photos/:id/attach", () => new HttpResponse("bad gateway", { status: 500 })),
    );
  });
  await cellSays(1);
  await waitFor(() => expect(tileWords()).toEqual([m.record_photo_not_up()]));
});
