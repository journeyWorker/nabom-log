/**
 * The mock server (`apps/web/mocks`) answering the web's own requests: the paths the web writes are relative, so a
 * request is given the origin the mock answers for. A test that sends through `call`, `send`, `upload` or `download`
 * calls `serveMock()` once at its top; `inScenario` runs a body with the mock in one of its scenarios (`offline`,
 * `reject`, …), which the mock keeps in `localStorage` (a test has none).
 */
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, vi } from "vite-plus/test";
import { handlers } from "../../mocks/handlers.ts";
import { installFetchXhr } from "./fetch-xhr.ts";

export const ORIGIN = "http://localhost";

export const serveMock = (): void => {
  const server = setupServer(...handlers);
  const unpatched = globalThis.fetch;
  let restoreXhr: (() => void) | undefined;
  beforeAll(() => {
    server.listen();
    // the fetch the mock server patched in is the one that answers; it is given an absolute address
    const patched = globalThis.fetch;
    globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) =>
      patched(
        typeof input === "string" && input.startsWith("/") ? `${ORIGIN}${input}` : input,
        init,
      )) as typeof fetch;
    restoreXhr = installFetchXhr();
  });
  afterEach(() => {
    server.resetHandlers();
  });
  afterAll(() => {
    restoreXhr?.();
    server.close();
    globalThis.fetch = unpatched;
  });
};

export const inScenario = async (name: string, body: () => Promise<void>): Promise<void> => {
  const kept = new Map<string, string>([["nabom.mock.scenario", name]]);
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  });
  try {
    await body();
  } finally {
    vi.unstubAllGlobals();
  }
};
