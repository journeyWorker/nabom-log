// @vitest-environment jsdom
/**
 * What a read that lands costs the device (arch-11): the copy a closed app shows is kept a read at a time, so one read
 * that landed writes about its own size, however much the app holds, and what the app only asks for on a screen (the
 * invites) is not kept at all.
 */
import { afterEach, expect, vi } from "vite-plus/test";
import { openApp, useApp, waitFor, waitUntilSaved } from "./support/dom.tsx";
import { scenario } from "./support/day-world.ts";

useApp();

const HELD = 40;
/** About what a month of plans weighs when it is read. */
const WEIGHT = 20_000;

const bigRead = (index: number, mark: string): unknown => ({
  items: [{ id: `read-${index}`, title: mark, memo: "가".repeat(WEIGHT) }],
});

afterEach(() => vi.restoreAllMocks());

/** The characters every `put` of the page gives IndexedDB while `during` runs. */
const writtenWhile = async (during: () => Promise<void>): Promise<number> => {
  let written = 0;
  const put = Reflect.get(IDBObjectStore.prototype, "put") as (...args: Array<unknown>) => unknown;
  vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(function (
    this: IDBObjectStore,
    ...args
  ) {
    written += JSON.stringify(args[0]).length;
    return Reflect.apply(put, this, args) as IDBRequest<IDBValidKey>;
  });
  await during();
  return written;
};

scenario(
  "app.reads.11",
  "읽기 하나가 새로 들어오면 기기에는 그 읽기만큼만 쓰고, 이미 담아 둔 읽기 마흔 개는 다시 쓰지 않는다",
  async () => {
    await openApp("/calendar");
    // dynamic on purpose, as `openApp`'s are: the query client is the open launch's own, and `openApp` has brought the reads back and keeps them
    const { queryClient } = await import("~/app/query-client.ts");
    for (let index = 0; index < HELD; index += 1)
      queryClient.setQueryData(
        ["plan-items.list", { n: index }, {}],
        bigRead(index, `held-${index}`),
      );
    await waitUntilSaved(`held-${HELD - 1}`);
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));

    const written = await writtenWhile(async () => {
      queryClient.setQueryData(["plan-items.list", { n: 7 }, {}], bigRead(7, "changed-seven"));
      await waitUntilSaved("changed-seven");
    });
    // the read that changed, and the small row of whose copy it is
    expect(written).toBeGreaterThan(WEIGHT);
    expect(written).toBeLessThan(WEIGHT * 3);
  },
);

scenario(
  "app.reads.12",
  "화면이 열릴 때 다시 읽는 것(초대 목록)은 기기에 담지 않는다",
  async () => {
    await openApp("/calendar");
    // dynamic on purpose, as `openApp`'s are: the query client is the open launch's own, and `openApp` has brought the reads back and keeps them
    const { queryClient } = await import("~/app/query-client.ts");
    queryClient.setQueryData(["plan-items.list", { n: 1 }, {}], bigRead(1, "kept-read"));
    queryClient.setQueryData(["invites.list", {}, {}], {
      items: [{ id: "inv-1", title: "not-kept-read" }],
    });
    await waitUntilSaved("kept-read");
    await expect(waitUntilSaved("not-kept-read")).rejects.toThrow();
  },
);
