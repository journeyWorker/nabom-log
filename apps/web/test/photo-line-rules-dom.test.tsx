// @vitest-environment jsdom
/**
 * Taking a photo off its day before it is known to have gone up, and the line it is sent on: what is left on the device,
 * what the server is sent, and that no other photo or record is lost or held up by it.
 */
import { http, HttpResponse } from "msw";
import { describe, expect, onTestFinished, test, vi } from "vite-plus/test";
import { failure, ok } from "../mocks/envelope.ts";
import { newId } from "~/shared/lib/ids.ts";
import {
  forgetSentRequests,
  mockState,
  requestsSent,
  serverIs,
  serverUses,
  useApp,
} from "./support/dom.tsx";
import {
  attachRow,
  launch,
  onLine,
  onServer,
  OWNER,
  photoRows,
  putFiles,
  takeFiles,
  today,
  WITHIN,
} from "./support/photo-line.ts";
import { photoIdIn } from "./support/photo-pick.ts";

useApp();

const start = async () => {
  serverIs({ empty: true });
  forgetSentRequests();
  takeFiles();
  return launch();
};
const NOTHING = { slots: [], originals: [], outbox: [], rejected: [], files: [] };

/** The commands of photos the server was sent, as `attach` or `detach` and the photo. */
const commands = (): ReadonlyArray<string> =>
  requestsSent().flatMap((line) => {
    const [, id, what] = /\/v1\/photos\/([^/]+)\/(attach|detach)$/.exec(line) ?? [];
    return id === undefined ? [] : [`${what} ${id}`];
  });

/** The server takes the attach and its answer does not come. */
const loseAnswersOfAttach = () => {
  let lost = false;
  serverUses(
    http.post("*/v1/photos/:id/attach", async ({ request }) => {
      if (lost) return undefined;
      lost = true;
      // the same request again, answered by the mock: applied, and the answer is dropped
      await fetch(request.clone());
      return HttpResponse.error();
    }),
  );
};

describe("record.photo-status.38: 지우기 of a photo whose attach was never sent", () => {
  test("record.photo-status.38: nothing is left on the device and nothing is sent", async () => {
    const { store, line, flush } = await start();
    const id = await onLine(store, 1);
    await line.erasePhoto(OWNER, id, WITHIN);
    expect(await photoRows(store)).toEqual(NOTHING);
    await flush();
    expect(requestsSent()).toEqual([]);
  });

  test("record.photo-status.10: one erased while its files go up is never put on its day", async () => {
    const { store, line, flush } = await start();
    const id = await onLine(store, 1);
    const beside = await onLine(store, 2);
    serverUses(
      http.post("*/v1/photos", async ({ request }) => {
        if ((await request.clone().text()).includes(id)) await line.erasePhoto(OWNER, id, WITHIN);
        return undefined;
      }),
    );
    expect(await flush()).toBe("idle");
    expect(commands()).toEqual([`attach ${beside}`]);
    expect(onServer()).toEqual([beside]);
    expect(await photoRows(store)).toEqual(NOTHING);
  });
});

describe("record.photo-status.11: 지우기 of a photo whose attach was sent and not answered", () => {
  test("record.photo-status.11: the photo the server had taken goes off its day, nothing is listed or refused, and the sign-out alone counts the detach", async () => {
    const { store, outbox, line, flush, refused } = await start();
    const id = await onLine(store, 1);
    loseAnswersOfAttach();
    expect(await flush()).toBe("unreachable");
    expect(onServer()).toEqual([id]);

    await line.erasePhoto(OWNER, id, WITHIN);
    const waiting = await store.outbox.toArray();
    expect(waiting.map((row) => row.operation)).toEqual(["photos.detach"]);
    expect(outbox.recordsOf(waiting)).toBe(0);
    // signing out would take the detach with the store, and the photo would be on its day again
    expect(await outbox.countLeftOnDevice(OWNER)).toBe(1);
    expect(await flush()).toBe("idle");
    expect(await outbox.countLeftOnDevice(OWNER)).toBe(0);
    expect(onServer()).toEqual([]);
    expect(refused).toEqual([]);
    expect(await photoRows(store)).toEqual(NOTHING);
  });

  test("record.photo-status.11: a server that never had the photo answers so, and no refused record is made of it", async () => {
    const { store, line, flush, refused } = await start();
    // a row of a build before this one says nothing of whether it was sent: it may have been
    const id = await onLine(store, 1, {});
    await line.erasePhoto(OWNER, id, WITHIN);
    expect(await flush()).toBe("idle");
    expect(commands()).toEqual([`detach ${id}`]);
    expect(refused).toEqual([]);
    expect(await photoRows(store)).toEqual(NOTHING);
  });
});

test("record.photo-status.11: one erased while its attach is being sent goes off its day after it", async () => {
  const { store, line, flush } = await start();
  const id = await onLine(store, 1);
  serverUses(
    http.post("*/v1/photos/:id/attach", async () => {
      await line.erasePhoto(OWNER, id, WITHIN);
      return undefined;
    }),
  );
  expect(await flush()).toBe("idle");
  expect(commands()).toEqual([`attach ${id}`, `detach ${id}`]);
  expect(onServer()).toEqual([]);
  expect(await photoRows(store)).toEqual(NOTHING);
});

test("record.photo-status.13 record.photo-status.27: 지우기 of a photo that has gone up, or that another window erased, touches nothing", async () => {
  const { store, line, flush } = await start();
  const up = await onLine(store, 1);
  await flush();
  const other = await onLine(store, 2);
  const before = await photoRows(store);
  expect(await line.erasePhoto(OWNER, up, WITHIN)).toBeUndefined();
  expect(await line.erasePhoto(OWNER, newId("pho"), WITHIN)).toBeUndefined();
  expect(await photoRows(store)).toEqual(before);
  await flush();
  expect(onServer()).toEqual([up, other]);
});

test("record.photo-status.10: 지우기 of a refused photo takes its record and its files, and no other's", async () => {
  const { store, line, flush } = await start();
  const id = await onLine(store, 1);
  const other = await onLine(store, 2);
  serverUses(
    http.post("*/v1/photos/:id/attach", () =>
      failure({ code: "PHOTO_INVALID", message: "not one the server takes" }),
    ),
  );
  await flush();
  expect(await store.rejected.count()).toBe(2);
  await line.erasePhoto(OWNER, id, WITHIN);
  expect(await photoRows(store)).toMatchObject({
    outbox: [],
    rejected: [{ input: { id: other } }],
    files: [other],
  });
});

describe("record.photo-status.39: 떼기 of a photo that has not gone up, and its 되돌리기", () => {
  test("record.photo-status.39: it is put back with its files and its order and goes up there, and the photo behind it was not held", async () => {
    const { store, line, flush } = await start();
    const first = await onLine(store, 1);
    const id = await onLine(store, 2);
    const last = await onLine(store, 3);
    takeFiles(new Set([id]));
    expect(await flush()).toBe("unreachable");
    expect(onServer()).toEqual([first, last]);

    const { taken } = await line.detachPhoto(OWNER, { id, day: today }, WITHIN);
    expect(await store.outbox.count()).toBe(0);
    if (taken === undefined) throw new Error("nothing was taken off");
    await line.putBack(OWNER, taken, WITHIN);
    takeFiles();
    expect(await flush()).toBe("idle");
    expect(onServer()).toEqual([first, id, last]);
    expect(await photoRows(store)).toEqual(NOTHING);
  });

  test("record.photo-status.39: one that may have reached the server is put back without the detach that was to follow it", async () => {
    const { store, line, flush } = await start();
    const id = await onLine(store, 1, {});
    const { taken } = await line.detachPhoto(OWNER, { id, day: today }, WITHIN);
    if (taken === undefined) throw new Error("nothing was taken off");
    await line.putBack(OWNER, taken, WITHIN);
    expect(await flush()).toBe("idle");
    expect(commands()).toEqual([`attach ${id}`]);
    expect(onServer()).toEqual([id]);
  });

  test("record.photo-status.39: the files are left for a day, and only the ones of a photo taken off go then", async () => {
    const { store, line } = await start();
    const kept = await onLine(store, 1);
    const dropped = await onLine(store, 2);
    const now = await onLine(store, 3);
    await line.detachPhoto(OWNER, { id: dropped, day: today }, WITHIN);
    await line.detachPhoto(OWNER, { id: now, day: today }, WITHIN);
    await store.photos.update(dropped, { droppedAt: Date.now() - 25 * 60 * 60 * 1000 });
    await line.sweepDropped(OWNER);
    expect((await photoRows(store)).files.toSorted()).toEqual([kept, now].toSorted());
  });
});

test("record.photo-status.31: 떼기 of a photo that has gone up is the person's own write, and names its day", async () => {
  const { store, outbox, line, flush } = await start();
  const id = await onLine(store, 1);
  await flush();
  await line.detachPhoto(OWNER, { id, day: today }, WITHIN);
  const waiting = await store.outbox.toArray();
  expect(waiting).toMatchObject([{ operation: "photos.detach", day: today }]);
  expect(outbox.recordsOf(waiting)).toBe(1);
  await flush();
  expect(onServer()).toEqual([]);
});

describe("record.photo-status.35: a photo that cannot go now holds up only itself", () => {
  test("record.photo-status.35: a detach the server cannot take is passed over, and the attach of the same photo behind it waits", async () => {
    const { store, line, flush } = await start();
    const id = await onLine(store, 1);
    await flush();
    await line.detachPhoto(OWNER, { id, day: today }, WITHIN);
    // `되돌리기` with no connection between: off and on again, in that order
    await store.outbox.add(attachRow(id, 1, { unsent: true }));
    const next = await onLine(store, 2);
    forgetSentRequests();
    let down = true;
    serverUses(
      http.post("*/v1/photos/:id/detach", () =>
        down ? new HttpResponse("bad gateway", { status: 500 }) : undefined,
      ),
    );
    expect(await flush()).toBe("unreachable");
    expect(commands()).toEqual([`detach ${id}`, `attach ${next}`]);
    down = false;
    expect(await flush()).toBe("idle");
    expect(commands().slice(2)).toEqual([`detach ${id}`, `attach ${id}`]);
    expect(onServer()).toEqual([id, next]);
  });

  test("record.photo-status.35: with a diary waiting between, the failed photo is said to have failed and the one never tried is not", async () => {
    const { store, progress, flush } = await start();
    const failing = await onLine(store, 1);
    await store.outbox.add({
      ...attachRow("", 0),
      operation: "days.diary",
      input: { id: today, text: "일기", today },
    });
    const fresh = await onLine(store, 2);
    const down = new Set([failing]);
    takeFiles(down);
    expect(await flush()).toBe("unreachable");
    expect(progress.uploadFailureOf(failing)).toEqual({ kind: "failed" });
    expect(progress.uploadFailureOf(fresh)).toBeUndefined();
    down.clear();
    expect(await flush()).toBe("idle");
    expect(onServer()).toEqual([failing, fresh]);
  });

  test("record.photo-status.35: with twenty waiting and a server that is down, a try sends the files of three, each try others, and all are on the day in order once it is back", async () => {
    const { store, flush } = await start();
    const ids: string[] = [];
    for (let order = 1; order <= 20; order += 1) ids.push(await onLine(store, order));
    let sent: string[] = [];
    let down = new Set(ids);
    serverUses(
      http.post("*/v1/photos", async ({ request }) => {
        const id = photoIdIn(await request.text()) ?? "";
        sent.push(id);
        if (down.has(id)) return new HttpResponse("unavailable", { status: 503 });
        mockState().record.uploads.push(id);
        return ok({ id });
      }),
    );
    expect(await flush()).toBe("unreachable");
    expect(sent.toSorted()).toEqual(ids.slice(0, 3).toSorted());
    sent = [];
    expect(await flush()).toBe("unreachable");
    expect(sent.toSorted()).toEqual(ids.slice(3, 6).toSorted());

    // it is these three alone now: they keep none of the others
    down = new Set(ids.slice(0, 3));
    expect(await flush()).toBe("unreachable");
    expect(onServer()).toEqual(ids.slice(3));
    down = new Set();
    expect(await flush()).toBe("idle");
    expect(onServer()).toEqual(ids);
  });
});

test("record.photo-status.27: a photo picked here that another window takes off is counted no more with the next one", async () => {
  const { store, outbox } = await start();
  onTestFinished(outbox.watchCounted(OWNER));
  const erased = await onLine(store, 1);
  const kept = await onLine(store, 2);
  outbox.goTogether(today, [erased, kept]);
  await vi.waitFor(() => expect(outbox.waitingRowsOf(OWNER)).toHaveLength(2));
  // what 지우기 in another window does to the device: nobody tells this one
  const [row] = await store.outbox.toArray();
  await store.outbox.delete(row?.seq ?? 0);
  await vi.waitFor(() => expect(outbox.workOf(today)?.line).toEqual(new Set([kept])));
  const next = await onLine(store, 3);
  outbox.goTogether(today, [next]);
  expect(outbox.workOf(today)?.line).toEqual(new Set([kept, next]));
});

describe("record.photo-status.39: what a build before this one left of photos taken off before they went up", () => {
  const detachRow = (id: string) => ({
    ...attachRow(id, 0),
    operation: "photos.detach",
    input: { id, today },
  });

  test("record.photo-status.39: the pair is one detach the server hears once, a photo put back after it goes up, and the sign-out counts each photo once", async () => {
    const { store, outbox, flush, refused } = await start();
    const off = await onLine(store, 1, {});
    await store.outbox.add(detachRow(off));
    const back = await onLine(store, 2, {});
    await store.outbox.add(detachRow(back));
    await store.outbox.add(attachRow(back, 2));
    // the one taken off, whose detach the server has still to hear, and the one put back, whose detach is not counted beside it
    expect(await outbox.countLeftOnDevice(OWNER)).toBe(2);
    expect(await flush()).toBe("idle");
    expect(commands()).toEqual([`detach ${off}`, `detach ${back}`, `attach ${back}`]);
    expect(onServer()).toEqual([back]);
    expect(refused).toEqual([]);
    expect(await photoRows(store)).toEqual(NOTHING);
  });
});

test("record.photo-status.19: a refused photo sent again keeps its files and its order", async () => {
  const { store, outbox, flush } = await start();
  const id = newId("pho");
  await putFiles(store, id);
  await store.rejected.add({
    ...attachRow(id, 1),
    code: "OPERATION_EXPIRED",
    message: "too old",
  });
  const later = await onLine(store, 2);
  const [row] = await store.rejected.toArray();
  expect(await outbox.resendRejected(OWNER, row?.id ?? 0)).toBe(true);
  expect(await flush()).toBe("idle");
  expect(onServer()).toEqual([id, later]);
  expect(await photoRows(store)).toEqual(NOTHING);
});
