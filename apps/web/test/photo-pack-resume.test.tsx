// @vitest-environment jsdom
/**
 * The photos of an export as zips (the architecture audit's arch-16): one photo that fails does not take the ones
 * already fetched with it, the next press goes on from the one that failed, and a press that is waiting can be stopped.
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";

afterEach(cleanup);
import { makePack } from "~/pages/backup/model/photo-pack.ts";
import { PhotoBlock } from "~/pages/backup/ui/photo-block.tsx";
import { m } from "~/shared/i18n/index.ts";

const photos = [1, 2, 3, 4, 5].map((n) => ({
  id: `pho_0000000${n}`,
  date: "2026-11-29",
  sha256: "0".repeat(64),
  file: `photos/pho_0000000${n}.jpg`,
}));

const noop = (): void => undefined;

describe("app.offline.45: a zip of photos goes on from the photo that failed", () => {
  test("app.offline.45: the photo that cannot be fetched stops the zip with what was fetched kept, and the next try ends it with all five", async () => {
    let failing = true;
    const fetchPhoto = async (photo: (typeof photos)[number]): Promise<Blob> => {
      if (photo.id === "pho_00000003" && failing) throw new Error("the line dropped");
      return new Blob([new Uint8Array(100)]);
    };
    const first = await makePack({
      photos,
      from: 0,
      carried: undefined,
      fetchPhoto,
      onPhoto: noop,
    });
    expect(first.failure).toBeInstanceOf(Error);
    expect(first.entries.map((entry) => entry.name)).toEqual([photos[0]?.file, photos[1]?.file]);
    expect(first.next).toBe(2);

    failing = false;
    const second = await makePack({
      photos,
      from: first.next,
      carried: first.carried,
      entries: first.entries,
      used: first.used,
      fetchPhoto,
      onPhoto: noop,
    });
    expect(second.failure).toBeUndefined();
    expect(second.next).toBe(5);
    expect(second.entries.map((entry) => entry.name)).toEqual(photos.map((photo) => photo.file));
  });
});

describe("app.offline.45: a press that is being made can be stopped", () => {
  const block = (onCancel: () => void, kind: "making" | "idle") =>
    // the page is one form (`data-form-scope`): the press that is waited for locks every other control of it, but not the one that stops it
    render(
      <div data-form-scope="">
        <PhotoBlock
          status={kind === "making" ? { kind, done: 1, total: 5 } : { kind }}
          waiting={0}
          online
          onClick={noop}
          onCancel={onCancel}
        />
      </div>,
    );

  test("app.offline.45: while the zip is made there is 그만두기, and pressing it says so", () => {
    const onCancel = vi.fn();
    block(onCancel, "making");
    const cancel = screen.getByRole("button", { name: m.backup_export_photos_cancel() });
    expect(cancel.hasAttribute("inert")).toBe(false);
    expect((cancel as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(cancel);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  test("app.offline.45: when nothing is being made there is none", () => {
    block(noop, "idle");
    expect(screen.queryByRole("button", { name: m.backup_export_photos_cancel() })).toBeNull();
  });
});
