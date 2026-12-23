// @vitest-environment jsdom
/**
 * A photo going up says how far it has gone on its own tile (Avara `upload` with `progress` circular): the value is the
 * one the sending has (D83). The first tests draw the day's grid alone; the ones after them pick photos on the screen and
 * say what their tiles and the strip under them tell when the sending stops.
 */
import "./support/dom-env.ts";
import type { PhotoState } from "@nabom/domain";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { createRef } from "react";
import { beforeEach, describe, expect, onTestFinished, test, vi } from "vite-plus/test";
import { PhotoGrid } from "~/entities/day-record/ui/photo-diary/photo-grid.tsx";
import { m } from "~/shared/i18n/index.ts";
import type * as ImageModule from "~/shared/lib/image/index.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import { newId } from "~/shared/lib/ids.ts";
import { clearProgress, noteProgress, noteUploadFailed } from "~/shared/outbox/photo-progress.ts";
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
import {
  acceptPhotoUpload,
  chooser,
  photoIdIn,
  pickOnDiary,
  picture,
  stripGone,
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

describe("app.design.82: a photo going up shows how far it has gone", () => {
  test("app.design.82: a photo being sent says the percent it has, one waiting its turn says it waits, and the ring is the same value", () => {
    const day = todayOf();
    const sending: PhotoState = { id: newId("pho"), day, order: 1 };
    const queued: PhotoState = { id: newId("pho"), day, order: 2 };
    noteProgress(sending.id, 0.4);
    render(
      <QueryClientProvider client={new QueryClient()}>
        <PhotoGrid
          listRef={null}
          photos={[
            { ...sending, waiting: true },
            { ...queued, waiting: true },
          ]}
          places={[]}
          pending={false}
          done={0}
          total={0}
          earlier={new Set()}
          turn={0}
          onOpen={() => undefined}
          onOpenPlace={() => undefined}
          onPick={() => undefined}
          onPress={() => undefined}
          pickerRef={createRef<HTMLButtonElement>()}
        />
      </QueryClientProvider>,
    );
    const ring = screen.getByRole("progressbar", { name: m.record_photo_percent({ percent: 40 }) });
    expect(ring.getAttribute("aria-valuenow")).toBe("40");
    expect(screen.getAllByText(m.record_photo_percent({ percent: 40 }))).toHaveLength(1);
    expect(screen.getAllByText(m.record_photo_uploading())).toHaveLength(1);
    act(() => noteProgress(sending.id, 0.75));
    expect(
      screen
        .getByRole("progressbar", { name: m.record_photo_percent({ percent: 75 }) })
        .getAttribute("aria-valuenow"),
    ).toBe("75");
  });

  test("app.design.82: a photo whose upload failed says it did not go up, and says how far it has gone again once it is sent again", async () => {
    const photo: PhotoState = { id: newId("pho"), day: todayOf(), order: 1 };
    noteProgress(photo.id, 0.95);
    render(
      <QueryClientProvider client={new QueryClient()}>
        <PhotoGrid
          listRef={null}
          photos={[{ ...photo, waiting: true }]}
          places={[]}
          pending={false}
          done={0}
          total={0}
          earlier={new Set()}
          turn={0}
          onOpen={() => undefined}
          onOpenPlace={() => undefined}
          onPick={() => undefined}
          onPress={() => undefined}
          pickerRef={createRef<HTMLButtonElement>()}
        />
      </QueryClientProvider>,
    );
    act(() => {
      clearProgress(photo.id);
      noteUploadFailed(photo.id);
    });
    expect(screen.getByText(m.record_photo_not_up())).toBeTruthy();
    await waitFor(() =>
      expect(screen.queryByText(new RegExp(m.record_photo_uploading()))).toBeNull(),
    );
    act(() => noteProgress(photo.id, 0.1));
    expect(
      screen.getByRole("progressbar", { name: m.record_photo_percent({ percent: 10 }) }),
    ).toBeTruthy();
    await waitFor(() => expect(screen.queryByText(m.record_photo_not_up())).toBeNull());
  });
});

/** What the tile of each photo that has not gone up says now, in their order. */
const tileWords = (): ReadonlyArray<string | null> =>
  [...document.querySelectorAll("[data-slot=photo-sending] [data-fade-active]")].map(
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
    const alert = await screen.findByRole("alert", {}, { timeout: 5000 });
    fireEvent.click(within(alert).getByRole("button", { name: m.record_photo_retry() }));
    // the timed tries are held back: what sends the photo now is the press alone
    vi.useFakeTimers({ toFake: ["setTimeout"] });
    // also when the test times out waiting, so the tests after it have real timers
    onTestFinished(() => void vi.useRealTimers());
    beside.resolve();
    await askedOnce.promise;
    vi.useRealTimers();
    // the try that had failed before the press is not told again while the new one is on its way
    await stripGone();
  } finally {
    beside.resolve();
    again.resolve();
  }
  await waitFor(() => expect(mockState().record.photos).toHaveLength(2));
});

test("app.photo.09: a photo behind a write the server cannot take says it did not go up, and a closed one stays closed", async () => {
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
  const first = await screen.findByRole("alert", {}, { timeout: 5000 });
  expect(first.textContent).toContain(m.record_photo_upload_failed({ count: 1 }));
  await waitFor(() => expect(tileWords()).toEqual([m.record_photo_not_up()]));
  // the line and the photo
  await slotButton(m.sync_pending({ count: 2 }));
  fireEvent.click(within(first).getByRole("button", { name: m.common_close() }));
  await stripGone();

  // the line stops at the same write again: only the new photo is told of
  fireEvent.change(chooser(), { target: { files: [picture("b.jpg")] } });
  const second = await screen.findByRole("alert", {}, { timeout: 5000 });
  expect(second.textContent).toContain(m.record_photo_upload_failed({ count: 1 }));
  await waitFor(() =>
    expect(tileWords()).toEqual([m.record_photo_not_up(), m.record_photo_not_up()]),
  );

  serverBackToMock();
  acceptPhotoUpload();
  fireEvent.click(within(second).getByRole("button", { name: m.record_photo_retry() }));
  await waitFor(() => expect(mockState().record.photos).toHaveLength(2));
  await stripGone();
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
  // nothing failed that the person could try again: no words under the photos
  await settle(300);
  expect(document.querySelector("[data-slot=alert]")).toBeNull();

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
  expect(await screen.findByText(m.record_photo_upload_failed({ count: 1 }))).toBeTruthy();
  await waitFor(() => expect(tileWords()).toEqual([m.record_photo_not_up()]));
});

test("app.photo.10: with no connection a waiting photo stands still and says it goes up when there is one", async () => {
  reduce.next.mockResolvedValue({ image: jpeg(), thumbnail: jpeg() });
  await pickOnDiary([picture("a.jpg")], goOffline);
  await waitFor(() => expect(tileWords()).toEqual([m.record_photo_goes_later()]));
  expect(screen.queryByRole("status", { name: m.record_photo_uploading() })).toBeNull();
});
