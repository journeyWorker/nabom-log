/**
 * Whether a read the album draws may be out of date (`readOutdated`): a write of a photo, a day or an emotion was applied
 * after it was asked, kept or not, or the device brought it back from before what the journal has come to.
 */
import { afterEach, expect, test } from "vite-plus/test";
import { hearHead, heardHead } from "~/shared/api/journal-head.ts";
import {
  holdApplied,
  readAsked,
  readBroughtBack,
  readLanded,
  readOutdated,
  releaseApplied,
} from "~/shared/outbox/settling.ts";

const apply = (operation: string): void =>
  holdApplied({ key: operation, head: 0, owner: "usr_a", operation, input: {}, createdAt: 0 });
const readNow = (read: object): void => {
  readAsked(read);
  readLanded(read);
};

afterEach(() => {
  releaseApplied(() => true);
});

test("record.photo-status.41: a photo that went up makes the reads before it old, also once the write is let go, until they are read again", () => {
  const read = {};
  // never read: there is nothing to be old
  expect(readOutdated(read)).toBe(false);
  readNow(read);
  apply("plan-items.complete");
  expect(readOutdated(read)).toBe(false);
  apply("photos.attach");
  releaseApplied(() => true);
  expect(readOutdated(read)).toBe(true);
  readNow(read);
  expect(readOutdated(read)).toBe(false);
});

test("record.photo-status.41: a read under way as the photo goes up lands old", () => {
  const read = {};
  readAsked(read);
  apply("photos.attach");
  readLanded(read);
  expect(readOutdated(read)).toBe(true);
});

test("record.photo-status.41: a read the device brought back is old when the journal has gone on since", () => {
  // of another launch: nothing this page applied is before it
  const head = heardHead() + 10;
  hearHead(head);
  const read = {};
  readBroughtBack(read, head - 1);
  expect(readOutdated(read)).toBe(true);
  readNow(read);
  expect(readOutdated(read)).toBe(false);
});
