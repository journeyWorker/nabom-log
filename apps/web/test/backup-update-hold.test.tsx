// @vitest-environment jsdom
/**
 * A restore's photos going up (`가져오기` of a pack, after the records are restored): a newer build that is ready does not
 * draw the page again in the middle of it, which would leave half the photos on the device; it takes over when they are
 * done.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { expect, test, vi } from "vite-plus/test";
import "./support/dom-env.ts";
import { aNewBuildIsReady } from "./support/new-build.ts";

const restore = vi.hoisted(() => ({ upload: vi.fn() }));

vi.mock("~/shared/auth/index.ts", () => ({
  useViewer: () => ({ data: { id: "usr_a" } }),
  personalKey: (kind: string, owner: string) => `${kind}:${owner}`,
}));
vi.mock("~/shared/api/index.ts", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  call: async () => ({ id: "imp_1", state: "done", planDigest: "digest" }),
}));
vi.mock("~/shared/lib/zip.ts", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  openPack: async () => ({ ids: ["pho_1"], read: () => new Blob(["one"]) }),
}));
vi.mock("~/pages/backup/model/restore-photos.ts", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  uploadPack: restore.upload,
}));

import { useImport } from "~/pages/backup/model/use-import.ts";

test("app.pwa.13: a newer build that is ready while a restore's photos go up waits for the last one", async () => {
  localStorage.setItem("import:usr_a", "imp_1");
  const tally = { total: 1, uploaded: 1, already: 0, unreadable: 0, refused: 0, network: 0 };
  const sent = Promise.withResolvers<typeof tally>();
  restore.upload.mockReturnValueOnce(sent.promise);
  const client = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const { result } = renderHook(() => useImport(), { wrapper });
  await vi.waitFor(() => expect(result.current.view.kind).toBe("done"));
  await act(async () => result.current.pickPack(new File(["zip"], "photos.zip")));
  await vi.waitFor(() => expect(restore.upload).toHaveBeenCalledTimes(1));

  const build = await aNewBuildIsReady();
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
  expect(build.tookOver()).toBe(false);

  await act(async () => sent.resolve(tally));
  await vi.waitFor(() => expect(build.tookOver()).toBe(true));
});
