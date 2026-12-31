import { createRequire } from "node:module";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vite-plus/test";

const listeners = new Map<string, (event: unknown) => void>();
const shown: Array<{ title: string; options: { body?: string; data: { url: string } } }> = [];
const opened: Array<string> = [];

/* the worker's script is loaded as it is shipped, over a stand-in for its global scope: the listeners it adds are what
   the browser calls. It adds them once, as a worker does when it starts */
beforeAll(() => {
  vi.stubGlobal("self", {
    location: { origin: "https://nabom.example" },
    addEventListener: (name: string, listener: (event: unknown) => void) =>
      listeners.set(name, listener),
    registration: {
      showNotification: async (title: string, options: never) =>
        void shown.push({ title, options }),
    },
    clients: {
      matchAll: async () => [],
      openWindow: async (url: string) => void opened.push(url),
    },
  });
  createRequire(import.meta.url)("../public/push-sw.js");
});
afterAll(() => {
  vi.unstubAllGlobals();
});
beforeEach(() => {
  shown.length = 0;
  opened.length = 0;
});

/** What the browser does with an event: calls the worker's listener and waits for what it asks to be waited for. */
const worker = () => {
  const waits: Array<Promise<unknown>> = [];
  const fire = async (name: string, event: object): Promise<void> => {
    listeners.get(name)?.({ ...event, waitUntil: (work: Promise<unknown>) => waits.push(work) });
    await Promise.all(waits);
  };
  return { fire, shown, opened };
};

describe("the worker shows what a push brings, and opens only the app's own addresses", () => {
  test("weather.web.16: a push whose body is not JSON still shows a notification with the app's name", async () => {
    const { fire, shown } = worker();
    await fire("push", {
      data: {
        json: () => {
          throw new SyntaxError("not JSON");
        },
      },
    });
    expect(shown).toHaveLength(1);
    expect(shown[0]?.title).toBe("나봄로그");
    expect(shown[0]?.options.data.url).toBe("/day");
  });

  test("weather.web.17: a push with a body shows its words", async () => {
    const { fire, shown } = worker();
    await fire("push", {
      data: {
        json: () => ({
          title: "토요일 '한강 산책'에 비 소식이 있어요.",
          body: "옮길까요?",
          url: "/day",
        }),
      },
    });
    expect(shown[0]?.title).toContain("비 소식");
    expect(shown[0]?.options.body).toBe("옮길까요?");
  });

  test("weather.web.18: a press opens the day, whatever address the notification holds from another origin", async () => {
    const { fire, opened } = worker();
    const close = vi.fn();
    await fire("notificationclick", {
      notification: { close, data: { url: "https://evil.example/phish" } },
    });
    await fire("notificationclick", { notification: { close, data: { url: "/day/2026-12-01" } } });
    expect(opened).toEqual(["https://nabom.example/day", "https://nabom.example/day/2026-12-01"]);
  });
});
