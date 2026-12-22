/** Picking photos on the day's look back, and the server that takes them: what the screens' photo tests share. */
import { fireEvent } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { expect } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import { ok } from "../../mocks/envelope.ts";
import { mockState, openApp, screen, serverIs, serverUses, waitFor, within } from "./dom.tsx";
import { toReviewStep } from "./review.ts";

/** The strip that says a photo did not get on (the status line of the head, which is also an alert to a reader, is another thing). */
export const stripGone = (): Promise<void> =>
  waitFor(() => expect(document.querySelector("[data-slot=alert]")).toBeNull(), { timeout: 5000 });

export const picture = (name: string): File =>
  new File([new Uint8Array(1000)], name, { type: "image/jpeg" });

// The DOM suites only need the ID. Browser and API suites exercise the multipart JPEG payloads and hashes.
export const photoIdIn = (body: string): string | undefined =>
  /name="id"\r\n\r\n([^\r\n]+)/.exec(body)?.[1];

export const acceptPhotoUpload = () =>
  serverUses(
    http.post("*/v1/photos", async ({ request }) => {
      const id = photoIdIn(await request.text());
      if (id === undefined) return HttpResponse.error();
      mockState().record.uploads.push(id);
      return ok({ id });
    }),
  );

/** Use the input of the visible diary action, rather than one on the day beneath the look back. */
export const chooser = (): HTMLInputElement =>
  within(screen.getByRole("region", { name: m.record_section_diary() })).getByRole("button", {
    name: m.record_photo_add(),
  }).nextElementSibling as HTMLInputElement;

export const pickOnDiary = async (
  files: ReadonlyArray<File>,
  beforePick: () => void = () => undefined,
) => {
  serverIs({ empty: true });
  const { user } = await openApp(`/day/${todayOf()}/review`);
  await toReviewStep(user, "diary");
  await screen.findByRole("button", { name: m.record_photo_add() });
  beforePick();
  fireEvent.change(chooser(), { target: { files } });
};
