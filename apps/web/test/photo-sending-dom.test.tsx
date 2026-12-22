// @vitest-environment jsdom
/**
 * A photo going up says how far it has gone on its own tile (Avara `upload` with `progress` circular): the value is the
 * one the sending has (D83). Kept apart from the screens' tests: it draws the day's grid alone.
 */
import "./support/dom-env.ts";
import type { PhotoState } from "@nabom/domain";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, describe, expect, test } from "vite-plus/test";
import { PhotoGrid } from "~/entities/day-record/ui/photo-diary/photo-grid.tsx";
import { m } from "~/shared/i18n/index.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import { newId } from "~/shared/lib/ids.ts";
import { clearProgress, noteProgress, noteUploadFailed } from "~/shared/outbox/photo-progress.ts";

afterEach(cleanup);

describe("app.design.82: a photo going up shows how far it has gone", () => {
  test("app.design.82: a photo being sent says the percent it has, one waiting its turn says it waits, and the ring is the same value", () => {
    const day = todayOf();
    const sending: PhotoState = { id: newId("pho"), day, order: 1 };
    const queued: PhotoState = { id: newId("pho"), day, order: 2 };
    noteProgress(sending.id, 0.4);
    render(
      <QueryClientProvider client={new QueryClient()}>
        <PhotoGrid
          photos={[
            { ...sending, waiting: true },
            { ...queued, waiting: true },
          ]}
          reducing={0}
          done={0}
          total={0}
          onOpen={() => undefined}
          onPick={() => undefined}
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
          photos={[{ ...photo, waiting: true }]}
          reducing={0}
          done={0}
          total={0}
          onOpen={() => undefined}
          onPick={() => undefined}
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
