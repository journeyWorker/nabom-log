/**
 * The photos of a restored pack go up one at a time (the architecture audit's arch-16): the person's stop reaches the
 * upload that is in flight, and an answer that says to try again leaves the photo for another try instead of counting
 * it refused for good.
 */
import { beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { ApiError, NetworkError } from "~/shared/api/errors.ts";

const api = vi.hoisted(() => ({ upload: vi.fn() }));

vi.mock("~/shared/api/index.ts", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  callAll: async () => ({ items: [{ id: "pho_1" }, { id: "pho_2" }, { id: "pho_3" }] }),
  photoForm: async () => new FormData(),
  upload: api.upload,
}));
vi.mock("~/shared/lib/image/index.ts", () => ({ reducePhoto: async (file: Blob) => file }));
vi.mock("~/shared/telemetry/index.ts", () => ({ reportPhotoFailure: () => undefined }));

import { EMPTY_TALLY, uploadPack } from "~/pages/backup/model/restore-photos.ts";

beforeEach(() => api.upload.mockReset());

const busy = new ApiError(
  { code: "STORE_UNAVAILABLE", message: "busy", hint: "again", retryable: true },
  503,
  "req_1",
);

describe("app.offline.45: the photos of a pack that go up", () => {
  test("app.offline.45: the person's signal is given to each upload", async () => {
    api.upload.mockResolvedValue(null);
    const stop = new AbortController();
    await uploadPack({
      ids: ["pho_1"],
      read: () => new Blob(["x"]),
      onPhoto: () => undefined,
      signal: stop.signal,
    });
    expect(api.upload).toHaveBeenCalledWith(
      expect.any(String),
      expect.any(FormData),
      undefined,
      stop.signal,
    );
  });

  test("app.offline.45: an answer that says to try again leaves that photo and the ones after it for another try, not refused", async () => {
    api.upload.mockResolvedValueOnce(null).mockRejectedValueOnce(busy);
    const tally = await uploadPack({
      ids: ["pho_1", "pho_2", "pho_3"],
      read: () => new Blob(["x"]),
      onPhoto: () => undefined,
      signal: new AbortController().signal,
    });
    expect(tally).toEqual({ ...EMPTY_TALLY, total: 3, uploaded: 1, network: 2 });
    expect(api.upload).toHaveBeenCalledTimes(2);
  });

  test("app.offline.45: a lost connection is the same", async () => {
    api.upload.mockRejectedValueOnce(new NetworkError());
    const tally = await uploadPack({
      ids: ["pho_1", "pho_2"],
      read: () => new Blob(["x"]),
      onPhoto: () => undefined,
      signal: new AbortController().signal,
    });
    expect(tally).toEqual({ ...EMPTY_TALLY, total: 2, network: 2 });
  });
});
