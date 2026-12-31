import { Clock, Duration, Effect, Layer, ManagedRuntime } from "effect";
import { describe, expect, test } from "vite-plus/test";
import { Blobs, type BlobsShape } from "../src/ports/blobs.ts";
import { PhotoFiles } from "../src/ports/photo-files.ts";
import { RecordStore, type RecordStoreShape } from "../src/ports/record-store.ts";
import { PhotoFilesService, UNATTACHED } from "../src/record/photo-files.ts";

/** A store that knows only what the sweep asks of it; anything else is a bug of the test. */
const storeOf = (stale: ReadonlyArray<{ owner: string; id: string }>, claimed: boolean) => {
  const claims: Array<string> = [];
  const nothing = () => Effect.die(new Error("the sweep asked for something it need not"));
  const store: RecordStoreShape = {
    listDays: nothing,
    findDay: nothing,
    listEmotions: nothing,
    listPhotos: nothing,
    write: nothing,
    findUpload: nothing,
    saveUpload: nothing,
    staleUploads: () => Effect.succeed(stale),
    claimUpload: (owner, id) => {
      claims.push(`${owner}/${id}`);
      return Effect.succeed(claimed);
    },
  };
  return { store, claims };
};

const blobsOf = () => {
  const deleted: Array<string> = [];
  const nothing = () => Effect.die(new Error("the sweep asked for something it need not"));
  const blobs: BlobsShape = {
    put: nothing,
    list: nothing,
    get: nothing,
    delete: (key) => Effect.sync(() => void deleted.push(key)),
  };
  return { blobs, deleted };
};

/** The runtime's clock, but wall time is `at`. */
const clockAt = (at: number): Clock.Clock => {
  const real = Effect.runSync(Clock.clockWith(Effect.succeed));
  return {
    currentTimeMillisUnsafe: () => at,
    currentTimeMillis: Effect.succeed(at),
    currentTimeNanosUnsafe: () => BigInt(at) * 1_000_000n,
    currentTimeNanos: Effect.succeed(BigInt(at) * 1_000_000n),
    monotonicTimeNanosUnsafe: () => real.monotonicTimeNanosUnsafe(),
    monotonicTimeNanos: real.monotonicTimeNanos,
    sleep: (duration) => real.sleep(duration),
  };
};

const sweepWith = (store: RecordStoreShape, blobs: BlobsShape) => {
  const runtime = ManagedRuntime.make(
    PhotoFilesService.pipe(
      Layer.provide(Layer.mergeAll(Layer.succeed(RecordStore, store), Layer.succeed(Blobs, blobs))),
    ),
  );
  return runtime
    .runPromise(
      Effect.gen(function* () {
        return yield* (yield* PhotoFiles).sweepUploads;
      }).pipe(Effect.provideService(Clock.Clock, clockAt(Duration.toMillis(UNATTACHED) * 3))),
    )
    .finally(() => runtime.dispose());
};

describe("the sweep of uploads nobody put on a day", () => {
  test("photo.sweep.01: the files of an upload are deleted only by the call that took its row, so one put on a day while the sweep ran keeps its files", async () => {
    const stale = [{ owner: "usr_a", id: "pho_1" }];
    const lost = storeOf(stale, false);
    const kept = blobsOf();
    expect(await sweepWith(lost.store, kept.blobs)).toBe(0);
    expect(lost.claims).toEqual(["usr_a/pho_1"]);
    expect(kept.deleted).toEqual([]);

    const won = storeOf(stale, true);
    const gone = blobsOf();
    expect(await sweepWith(won.store, gone.blobs)).toBe(1);
    expect(gone.deleted).toEqual(["u/usr_a/p/pho_1/image.jpg", "u/usr_a/p/pho_1/thumbnail.jpg"]);
  });
});
