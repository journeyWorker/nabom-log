import {
  type DaySummary,
  type EmotionState,
  type PhotoState,
  replayRecord,
  summaryOfDay,
} from "@nabom/domain";
import { Result } from "effect";
import { expect } from "vite-plus/test";
import type { StartedApi } from "../../../tools/test-support/api.ts";
import { as, TODAY, uuid7 } from "./support.ts";

export type Person = { readonly id: string; readonly cookie: string };

export const PAST = "2026-11-20";
export const TOMORROW = "2026-11-26";

export const emotionId = (): string => `emo_${uuid7()}`;
export const photoId = (): string => `pho_${uuid7()}`;

/** What a calendar reads: each day with something left, the diary only as its length. */
export const daysOf = async (api: StartedApi, p: Person): Promise<Array<DaySummary>> =>
  (await as(api, p.cookie).query("/v1/days", {})).body.data.items;

/** One day whole, with its diary. */
export const dayOf = async (api: StartedApi, p: Person, day: string) =>
  (await as(api, p.cookie).get(`/v1/days/${day}`)).body.data;

export const emotionsOf = async (api: StartedApi, p: Person): Promise<Array<EmotionState>> =>
  (await as(api, p.cookie).get("/v1/emotions")).body.data.items;

export const photosOf = async (api: StartedApi, p: Person): Promise<Array<PhotoState>> =>
  (await as(api, p.cookie).query("/v1/photos", {})).body.data.items;

export const mood = (api: StartedApi, p: Person, day: string, emotion: string, today = TODAY) =>
  as(api, p.cookie).write("POST", `/v1/days/${day}/mood`, { emotionId: emotion, today });

export const text = (
  api: StartedApi,
  p: Person,
  what: "line" | "diary" | "memo",
  day: string,
  value: string,
  today = TODAY,
) => as(api, p.cookie).write("POST", `/v1/days/${day}/${what}`, { text: value, today });

/** The journal's rows of the record, read back the way a rebuild reads them. */
const recordFacts = async (api: StartedApi, owner: string) =>
  (
    await api.db
      .prepare(
        "SELECT type, subject_kind AS subjectKind, subject_id AS subjectId, occurred_at AS occurredAt, cause, payload FROM journal WHERE owner = ? AND module = 'record' ORDER BY seq",
      )
      .bind(owner)
      .all<{
        type: string;
        subjectKind: string;
        subjectId: string;
        occurredAt: string | null;
        cause: string | null;
        payload: string;
      }>()
  ).results.map((row) => ({
    ...row,
    occurredAt: row.occurredAt ?? undefined,
    cause: row.cause ?? undefined,
  }));

/** Folding the person's journal from its first event gives the rows the projection holds (ADR 0004 decision 7). */
export const expectFoldIsProjection = async (api: StartedApi, p: Person) => {
  const world = replayRecord(await recordFacts(api, p.id));
  if (Result.isFailure(world)) throw new Error(world.failure);
  const byKey = <V>(list: Array<V>, key: (value: V) => string) =>
    list.toSorted((a, b) => (key(a) < key(b) ? -1 : 1));
  expect(byKey([...world.success.days.values()].map(summaryOfDay), (each) => each.day)).toEqual(
    byKey(await daysOf(api, p), (each) => each.day),
  );
  for (const day of world.success.days.values()) expect(await dayOf(api, p, day.day)).toEqual(day);
  expect(byKey([...world.success.emotions.values()], (each) => each.id)).toEqual(
    byKey(await emotionsOf(api, p), (each) => each.id),
  );
  expect(byKey([...world.success.photos.values()], (each) => each.id)).toEqual(
    byKey(await photosOf(api, p), (each) => each.id),
  );
};

const JFIF = [
  0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01,
  0x00, 0x00,
];
const SCAN = [0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, 0x12, 0x34, 0xff, 0xd9];

const segment = (marker: number, body: ReadonlyArray<number>): Array<number> => [
  0xff,
  marker,
  (body.length + 2) >> 8,
  (body.length + 2) & 0xff,
  ...body,
];

const ascii = (text: string): Array<number> =>
  Array.from({ length: text.length }, (_, at) => text.charCodeAt(at));

/** A JPEG as a canvas writes it: a JFIF header and a scan, no metadata. `pad` makes it as large as a test needs. */
export const cleanJpeg = (pad = 0): Uint8Array => {
  const body = [0xff, 0xd8, ...JFIF, ...SCAN];
  return Uint8Array.from([
    ...body.slice(0, -2),
    ...Array.from({ length: pad }, () => 0x00),
    0xff,
    0xd9,
  ]);
};

/** The same JPEG with a segment a camera adds: Exif (where the place is), XMP, or IPTC. */
export const jpegWith = (kind: "exif" | "xmp" | "iptc"): Uint8Array => {
  const extra =
    kind === "exif"
      ? segment(0xe1, [...ascii("Exif"), 0x00, 0x00, 0x49, 0x49, 0x2a, 0x00])
      : kind === "xmp"
        ? segment(0xe1, ascii("http://ns.adobe.com/xap/1.0/\0<x:xmpmeta/>"))
        : segment(0xed, ascii("Photoshop 3.0\0"));
  return Uint8Array.from([0xff, 0xd8, ...JFIF, ...extra, ...SCAN]);
};

export interface Sent {
  readonly status: number;
  readonly body: {
    readonly ok: boolean;
    readonly error: { readonly code: string; readonly field?: string };
  };
}

/** The upload a device makes: the two files and the id, as a form. */
export const upload = async (
  api: StartedApi,
  cookie: string | undefined,
  id: string,
  files: { readonly image: Uint8Array; readonly thumbnail?: Uint8Array },
  extra: Record<string, string> = {},
): Promise<Sent> => {
  const form = new FormData();
  form.set("id", id);
  form.set("image", new Blob([files.image], { type: "image/jpeg" }), "image.jpg");
  form.set(
    "thumbnail",
    new Blob([files.thumbnail ?? cleanJpeg()], { type: "image/jpeg" }),
    "thumbnail.jpg",
  );
  for (const [name, value] of Object.entries(extra)) form.set(name, value);
  const response = await fetch(`${api.url}/v1/photos`, {
    method: "POST",
    headers: cookie === undefined ? {} : { cookie },
    body: form,
  });
  return { status: response.status, body: await response.json() };
};

export interface Fetched {
  readonly status: number;
  readonly type: string | null;
  readonly cache: string | null;
  readonly bytes: Uint8Array;
}

/** A photo file asked for the way an `<img>` does: a cookie and nothing else. */
export const fetchPhoto = async (
  api: StartedApi,
  cookie: string | undefined,
  id: string,
  variant: "image" | "thumbnail" = "image",
): Promise<Fetched> => {
  const response = await fetch(`${api.url}/v1/photos/${id}/${variant}`, {
    headers: cookie === undefined ? {} : { cookie },
  });
  return {
    status: response.status,
    type: response.headers.get("content-type"),
    cache: response.headers.get("cache-control"),
    bytes: new Uint8Array(await response.arrayBuffer()),
  };
};
