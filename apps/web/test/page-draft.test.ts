import { Duration, Schema } from "effect";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import {
  createPageDraftKeeper,
  PAGE_DRAFT_AFTER,
  pageDraftKey,
  type DraftStore,
} from "~/shared/outbox/page-draft.ts";

const Fields = Schema.Struct({
  title: Schema.String,
  repeat: Schema.Boolean,
  day: Schema.Finite,
  days: Schema.Array(Schema.Finite),
});
type Value = typeof Fields.Type;

const BLANK: Value = { title: "", repeat: false, day: 26, days: [] };

/** The device's rows without a database: a row is under its owner and its key, as the `drafts` table's is. */
const memoryStore = (): DraftStore & { readonly rows: Map<string, string> } => {
  const rows = new Map<string, string>();
  const at = (owner: string, key: string): string => `${owner}\u0000${key}`;
  return {
    rows,
    load: (owner, key) => {
      const text = rows.get(at(owner, key));
      return Promise.resolve(text === undefined ? undefined : { text });
    },
    save: (owner, key, text) => {
      rows.set(at(owner, key), text);
      return Promise.resolve();
    },
    clear: (owner, key) => {
      rows.delete(at(owner, key));
      return Promise.resolve();
    },
  };
};

const open = (store: DraftStore, owner = "usr_a", page = "schedule-new:2026-11-26") =>
  createPageDraftKeeper({ store, owner, page, schema: Fields });

/** The timers run and what they started has settled. */
const rest = async (ms = Duration.toMillis(PAGE_DRAFT_AFTER)): Promise<void> => {
  await vi.advanceTimersByTimeAsync(ms);
};

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("what is typed on a page of its own is there when the page is opened again", () => {
  test("typed, rested, left, opened again: the fields come back, all of them", async () => {
    const store = memoryStore();
    const typed: Value = { title: "병원 예약", repeat: true, day: -1, days: [1, 3] };
    open(store).keep(typed, BLANK);
    await rest();

    const again = await open(store).load(BLANK);
    expect(again).toEqual(typed);
  });

  test("it is kept under the page's key, which is apart from the day's own drafts", async () => {
    const store = memoryStore();
    open(store).keep({ ...BLANK, title: "a" }, BLANK);
    await rest();

    expect([...store.rows.keys()]).toEqual([
      `usr_a\u0000${pageDraftKey("schedule-new:2026-11-26")}`,
    ]);
    expect(pageDraftKey("routine-new")).toBe("page:routine-new");
    expect(await open(store, "usr_a", "schedule-new:2026-11-27").load(BLANK)).toBeUndefined();
  });

  test("it waits for the typing to rest, and writes only the last of it", async () => {
    const store = memoryStore();
    const keeper = open(store);
    const pageDraftAfter = Duration.toMillis(PAGE_DRAFT_AFTER);
    keeper.keep({ ...BLANK, title: "a" }, BLANK);
    await rest(pageDraftAfter - 100);
    keeper.keep({ ...BLANK, title: "ab" }, BLANK);
    await rest(pageDraftAfter - 100);
    expect(store.rows.size).toBe(0);

    await rest(100);
    expect((await open(store).load(BLANK))?.title).toBe("ab");
  });

  test("a page that goes before the typing rests writes what waits at once", async () => {
    const store = memoryStore();
    const keeper = open(store);
    keeper.keep({ ...BLANK, title: "ab" }, BLANK);
    keeper.flush();
    await rest(0);

    expect((await open(store).load(BLANK))?.title).toBe("ab");
    // and the timer that was left does not write it a second time
    keeper.flush();
    await rest();
    expect(store.rows.size).toBe(1);
  });
});

describe("whose draft it is", () => {
  test("another person on the same device does not read it", async () => {
    const store = memoryStore();
    open(store, "usr_a").keep({ ...BLANK, title: "비밀" }, BLANK);
    await rest();

    expect(await open(store, "usr_b").load(BLANK)).toBeUndefined();
    expect((await open(store, "usr_a").load(BLANK))?.title).toBe("비밀");
  });

  test("another person's page is not cleared by one who opens the same page", async () => {
    const store = memoryStore();
    open(store, "usr_a").keep({ ...BLANK, title: "a" }, BLANK);
    await rest();
    open(store, "usr_b").drop();
    await rest(0);

    expect(store.rows.size).toBe(1);
  });
});

describe("when the draft goes", () => {
  test("saved: the draft is cleared, and a page that goes after writes nothing", async () => {
    const store = memoryStore();
    const keeper = open(store);
    keeper.keep({ ...BLANK, title: "ab" }, BLANK);
    await rest();
    expect(store.rows.size).toBe(1);

    keeper.drop();
    await rest(0);
    expect(store.rows.size).toBe(0);

    // the page is unmounting after it saved: its last typing does not come back as a draft
    keeper.keep({ ...BLANK, title: "abc" }, BLANK);
    keeper.flush();
    await rest();
    expect(store.rows.size).toBe(0);
  });

  test("dropped while a write of it is still waiting: that write does not happen", async () => {
    const store = memoryStore();
    const keeper = open(store);
    keeper.keep({ ...BLANK, title: "ab" }, BLANK);
    keeper.drop();
    await rest();

    expect(store.rows.size).toBe(0);
  });

  test("fields that are the same as they were when the page opened leave no draft", async () => {
    const store = memoryStore();
    const keeper = open(store);
    keeper.keep({ ...BLANK, title: "ab" }, BLANK);
    await rest();
    expect(store.rows.size).toBe(1);

    keeper.keep(BLANK, BLANK);
    await rest();
    expect(store.rows.size).toBe(0);
  });

  test("a page that changes a record: a draft equal to the record's values is not one, and is cleared", async () => {
    const store = memoryStore();
    const server: Value = { ...BLANK, title: "산책", days: [1, 2] };
    open(store).keep({ ...server, title: "달리기" }, server);
    await rest();
    expect((await open(store).load(server))?.title).toBe("달리기");

    // the record now says what the draft says (written from another device, say): nothing is left to continue
    const changed: Value = { ...server, title: "달리기" };
    expect(await open(store).load(changed)).toBeUndefined();
    await rest(0);
    expect(store.rows.size).toBe(0);
  });
});

describe("what the device holds that is not the page's record", () => {
  const holds = async (text: string): Promise<{ found: Value | undefined; left: number }> => {
    const store = memoryStore();
    store.rows.set(`usr_a\u0000${pageDraftKey("schedule-new:2026-11-26")}`, text);
    const found = await open(store).load(BLANK);
    await rest(0);
    return { found, left: store.rows.size };
  };

  test("a text that is not JSON is no draft, and is cleared", async () => {
    expect(await holds("{not json")).toEqual({ found: undefined, left: 0 });
    expect(await holds("")).toEqual({ found: undefined, left: 0 });
  });

  test("a record of another shape is no draft, and is cleared", async () => {
    for (const text of [
      "null",
      "[]",
      '"title"',
      '{"title":5,"repeat":false,"day":26,"days":[]}',
      '{"title":"a","repeat":"yes","day":26,"days":[]}',
      '{"title":"a","repeat":false,"day":"26","days":[]}',
      '{"title":"a","repeat":false,"day":26,"days":["1"]}',
      '{"title":"a","repeat":false}',
    ])
      expect(await holds(text), text).toEqual({ found: undefined, left: 0 });
  });

  test("a record the page can read is a draft", async () => {
    const text = '{"title":"a","repeat":false,"day":26,"days":[0,6]}';
    expect((await holds(text)).found).toEqual({ title: "a", repeat: false, day: 26, days: [0, 6] });
  });

  test("a store that cannot be reached is no draft, and does not stop the page", async () => {
    const broken: DraftStore = {
      load: () => Promise.reject(new Error("closed")),
      save: () => Promise.reject(new Error("full")),
      clear: () => Promise.reject(new Error("closed")),
    };
    const keeper = open(broken);
    expect(await keeper.load(BLANK)).toBeUndefined();
    keeper.keep({ ...BLANK, title: "ab" }, BLANK);
    keeper.flush();
    keeper.drop();
    await rest();
  });

  test("fields that cannot be written as the record (a number that is not finite) are not kept", async () => {
    const store = memoryStore();
    open(store).keep({ ...BLANK, day: Number.NaN }, BLANK);
    await rest();

    expect(store.rows.size).toBe(0);
  });
});
