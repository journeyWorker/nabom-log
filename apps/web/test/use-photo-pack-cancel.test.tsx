// @vitest-environment jsdom
/**
 * `사진 받기` stopped by the person (arch-16): the fetch in flight ends, the screen goes back to the button, the photos
 * fetched so far are kept, and the next press goes on from the photo that was being fetched.
 */
import { act, renderHook } from "@testing-library/react";
import { describe, expect, test, vi } from "vite-plus/test";

const api = vi.hoisted(() => ({ download: vi.fn(), saved: vi.fn() }));

vi.mock("~/shared/api/index.ts", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  download: api.download,
  exportFilePath: (id: string, file: string) => `/v1/exports/${id}/${file}`,
  photoFileUrl: (id: string) => `/v1/photos/${id}/image`,
}));
vi.mock("~/shared/lib/save-file.ts", () => ({ saveFile: api.saved }));
vi.mock("~/shared/lib/zip.ts", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  zipOf: async () => new Blob(["zip"]),
}));

import { usePhotoPack } from "~/pages/backup/model/use-photo-pack.ts";

const bundle = JSON.stringify({
  photos: [1, 2].map((n) => ({
    id: `pho_0000000${n}`,
    date: "2026-11-29",
    sha256: "0".repeat(64),
    file: `photos/pho_0000000${n}.jpg`,
  })),
});

describe("app.offline.45: a press of 사진 받기 that is stopped", () => {
  test("app.offline.45: the fetch in flight ends, the status is idle, and the next press goes on and saves one zip of both", async () => {
    let hang = true;
    api.download.mockImplementation((path: string, signal?: AbortSignal) => {
      if (path.endsWith("/bundle")) return Promise.resolve(new Blob([bundle]));
      if (path.endsWith("pho_00000001/image")) return Promise.resolve(new Blob(["one"]));
      if (!hang) return Promise.resolve(new Blob(["two"]));
      const { promise, reject } = Promise.withResolvers<Blob>();
      signal?.addEventListener("abort", () => reject(signal.reason));
      return promise;
    });
    const { result } = renderHook(() =>
      usePhotoPack({
        exportId: "exp_1",
        nameOf: (part) => `p${part}.zip`,
        createdAt: 0,
        onExpired: () => undefined,
      }),
    );
    let pressed: Promise<unknown> = Promise.resolve();
    await act(async () => {
      pressed = result.current.press();
      await vi.waitFor(() => expect(api.download).toHaveBeenCalledTimes(3));
    });
    expect(result.current.status.kind).toBe("making");
    await act(async () => {
      result.current.cancel();
      await pressed;
    });
    expect(result.current.status.kind).toBe("idle");
    expect(api.saved).not.toHaveBeenCalled();

    hang = false;
    await act(async () => {
      await result.current.press();
    });
    expect(api.saved).toHaveBeenCalledTimes(1);
    expect(result.current.status).toEqual({ kind: "done", count: 2, missing: 0 });
  });
});
