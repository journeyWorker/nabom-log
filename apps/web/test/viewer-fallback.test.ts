/**
 * Who the device opens for when the server's answer to "who is signed in" is not one (arch-14): the last person for a
 * connection that failed and for a server that says it cannot answer now; nobody for the server's 401 and 403, which end
 * the login, and for any other refusal.
 */
import { QueryClient } from "@tanstack/react-query";
import { describe, expect, test, vi } from "vite-plus/test";
import { ApiError, NetworkError } from "~/shared/api/errors.ts";

const mocks = vi.hoisted(() => ({ whoami: vi.fn() }));

vi.mock("~/shared/auth/session.ts", () => ({ fetchWhoami: mocks.whoami }));
vi.mock("~/shared/auth/forget.ts", () => ({ noteViewer: async () => undefined }));
vi.mock("~/shared/auth/device.ts", () => ({
  lastViewer: () => ({ id: "usr_last", name: "사용자 A", operator: false }),
  viewerReplaced: () => false,
}));

import { viewerQuery } from "~/shared/auth/viewer.ts";

const refusal = (code: string, retryable: boolean, status: number): ApiError =>
  new ApiError({ code, message: code, hint: code, retryable } as never, status, "req_1");

const ask = (): Promise<unknown> => {
  const client = new QueryClient();
  const run = viewerQuery.queryFn as (context: unknown) => Promise<unknown>;
  return run({ signal: new AbortController().signal, client });
};

describe("app.offline.42: who the device opens for", () => {
  test.each([
    ["no connection", () => new NetworkError()],
    ["the store is busy (503)", () => refusal("STORE_UNAVAILABLE", true, 503)],
    ["the store failed (500)", () => refusal("STORE_FAILED", true, 500)],
  ])("app.offline.42: %s: the last person", async (_, error) => {
    mocks.whoami.mockRejectedValueOnce(error());
    expect(await ask()).toMatchObject({ id: "usr_last" });
  });

  test.each([
    ["the login ran out (401)", () => refusal("AUTH_EXPIRED", false, 401)],
    ["no login (401)", () => refusal("AUTH_REQUIRED", false, 401)],
    ["the invite was withdrawn (403)", () => refusal("MEMBER_DENIED", false, 403)],
    ["another refusal", () => refusal("INPUT_INVALID", false, 400)],
  ])("app.offline.42: %s: nobody, the error is the login's to hear", async (_, error) => {
    const refused = error();
    mocks.whoami.mockRejectedValueOnce(refused);
    await expect(ask()).rejects.toBe(refused);
  });
});
