import { DEFAULT_EMOTIONS } from "@nabom/domain";
import { setupServer } from "msw/node";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vite-plus/test";
import { handlers } from "../mocks/handlers.ts";
import { resetState } from "../mocks/store.ts";
import { addDays, todayOf } from "~/shared/lib/dates.ts";
import { newId, uuidv7 } from "~/shared/lib/ids.ts";

/** The mock server keeps the record as the server does: the rules are the domain's, and a photo's file is held to the server's own check. */
const server = setupServer(...handlers);
beforeAll(() => {
  server.listen();
});
afterAll(() => {
  server.close();
});
beforeEach(() => {
  resetState(todayOf(), true);
});

const today = todayOf();
const past = addDays(today, -2);
const ahead = addDays(today, 3);
const [PROUD, , , , , , TIRED] = DEFAULT_EMOTIONS.map((emotion) => emotion.id) as [
  string,
  string,
  string,
  string,
  string,
  string,
  string,
];
const base = "http://localhost";

interface Answer {
  readonly status: number;
  readonly body: {
    readonly ok: boolean;
    readonly data: Record<string, unknown> & {
      readonly items: ReadonlyArray<Record<string, unknown>>;
    };
    readonly error: { readonly code: string };
  };
}

const send = async (method: string, path: string, body?: object): Promise<Answer> => {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(method === "GET" || method === "QUERY" ? {} : { "Idempotency-Key": uuidv7() }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: response.status, body: await response.json() };
};

const mood = (day: string, emotionId: string) =>
  send("POST", `/v1/days/${day}/mood`, { emotionId, today });
const day = (on: string) => send("GET", `/v1/days/${on}`);

/** A JPEG as far as the server looks (`checkJpeg` stops at the scan): JFIF, then optionally an Exif segment. */
const jpeg = (options: { exif?: boolean; size?: number } = {}): Uint8Array => {
  const jfif = [0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0];
  const exif = options.exif === true ? [0xff, 0xe1, 0, 8, 0x45, 0x78, 0x69, 0x66, 0, 0] : [];
  const scan = [0xff, 0xda, 0, 8, 1, 1, 0, 0, 0x3f, 0, 0x12, 0x34, 0xff, 0xd9];
  const bytes = new Uint8Array(
    Math.max(options.size ?? 0, 2 + jfif.length + exif.length + scan.length),
  );
  bytes.set([0xff, 0xd8, ...jfif, ...exif, ...scan]);
  return bytes;
};

const upload = (id: string, image: Uint8Array, thumbnail: Uint8Array = jpeg()) => {
  const form = new FormData();
  form.set("id", id);
  form.set("image", new Blob([image as BufferSource], { type: "image/jpeg" }), "image.jpg");
  form.set("thumbnail", new Blob([thumbnail as BufferSource], { type: "image/jpeg" }), "t.jpg");
  return fetch(`${base}/v1/photos`, { method: "POST", body: form });
};

describe("the mood of a day", () => {
  test("a mood is the day's, another replaces it, taking it off leaves nothing that was recorded", async () => {
    expect((await mood(past, PROUD)).body.data).toEqual({ day: past, mood: PROUD });
    expect((await mood(past, TIRED)).body.data).toEqual({ day: past, mood: TIRED });
    expect((await send("POST", `/v1/days/${past}/clear-mood`, { today })).body.data).toEqual({
      day: past,
    });
    // taking off what is already off ends as it is
    expect((await send("POST", `/v1/days/${past}/clear-mood`, { today })).status).toBe(200);
    expect(
      (await send("QUERY", "/v1/days", { where: { day: { $eq: past } } })).body.data.items,
    ).toEqual([]);
  });

  test("a day that has not come takes no mood, no line and no diary", async () => {
    for (const [verb, extra] of [
      ["mood", { emotionId: PROUD }],
      ["line", { text: "a" }],
      ["diary", { text: "a" }],
    ] as const) {
      const answer = await send("POST", `/v1/days/${ahead}/${verb}`, { ...extra, today });
      expect(answer.status).toBe(400);
      expect(answer.body.error.code).toBe("INPUT_INVALID");
    }
  });

  test("an emotion hidden is not chosen again, and a day that has it keeps it and its face", async () => {
    await mood(past, TIRED);
    await send("POST", `/v1/emotions/${TIRED}/hide`, { today });
    const refused = await mood(addDays(today, -1), TIRED);
    expect([refused.status, refused.body.error.code]).toEqual([409, "EMOTION_CONFLICT"]);
    expect((await day(past)).body.data).toEqual({ day: past, mood: TIRED });
    const list = (await send("QUERY", "/v1/emotions", {})).body.data.items;
    expect(list.find((emotion) => emotion["id"] === TIRED)).toMatchObject({
      hidden: true,
      name: "피곤함",
    });
  });

  test("a name changed is the new name on the list, and an emotion that is not on it is not chosen", async () => {
    const changed = await send("PATCH", `/v1/emotions/${PROUD}`, { name: "해냈다", today });
    expect(changed.body.data).toMatchObject({ id: PROUD, name: "해냈다", face: "builtin" });
    const missing = await mood(past, newId("emo"));
    expect([missing.status, missing.body.error.code]).toEqual([404, "EMOTION_NOT_FOUND"]);
  });

  test("a line and a diary that are blank take the line and the diary away", async () => {
    await send("POST", `/v1/days/${past}/line`, { text: "한 줄", today });
    await send("POST", `/v1/days/${past}/diary`, { text: "일기", today });
    expect((await day(past)).body.data).toEqual({ day: past, line: "한 줄", diary: "일기" });
    const list = await send("QUERY", "/v1/days", {});
    expect(list.body.data.items).toEqual([{ day: past, line: "한 줄", diaryLength: 2 }]);
    await send("POST", `/v1/days/${past}/line`, { text: "", today });
    await send("POST", `/v1/days/${past}/diary`, { text: "  \n", today });
    expect((await day(past)).body.data).toEqual({ day: past });
  });

  test("a line over a hundred characters or with a break is refused", async () => {
    expect(
      (await send("POST", `/v1/days/${past}/line`, { text: "가".repeat(101), today })).status,
    ).toBe(400);
    expect((await send("POST", `/v1/days/${past}/line`, { text: "a\nb", today })).status).toBe(400);
  });
});

describe("the photos of a day", () => {
  test("a photo is uploaded, put on a day, read back by its owner, and taken off", async () => {
    const id = newId("pho");
    expect((await upload(id, jpeg())).status).toBe(200);
    // an upload that is sent again is the same upload
    expect((await upload(id, jpeg())).status).toBe(200);
    expect((await send("POST", `/v1/photos/${id}/attach`, { day: past, today })).body.data).toEqual(
      {
        id,
        day: past,
        order: 1,
      },
    );
    const file = await fetch(`${base}/v1/photos/${id}/thumbnail`);
    expect([file.status, file.headers.get("content-type")]).toEqual([200, "image/jpeg"]);
    expect((await file.arrayBuffer()).byteLength).toBe(jpeg().length);
    expect(
      (await send("QUERY", "/v1/photos", { where: { day: { $eq: past } } })).body.data.items,
    ).toHaveLength(1);
    expect((await send("POST", `/v1/photos/${id}/detach`, { today })).body.data).toEqual({ id });
    // taking off what is off ends as it is
    expect((await send("POST", `/v1/photos/${id}/detach`, { today })).status).toBe(200);
    expect((await send("QUERY", "/v1/photos", {})).body.data.items).toEqual([]);
  });

  test("a file that carries Exif, is over 3 MB, or is not a JPEG is refused and kept nowhere", async () => {
    const exif = newId("pho");
    const refused = await upload(exif, jpeg({ exif: true }));
    expect(refused.status).toBe(422);
    expect(((await refused.json()) as Answer["body"]).error.code).toBe("PHOTO_INVALID");
    const large = await upload(newId("pho"), jpeg({ size: 3 * 1024 * 1024 + 1 }));
    expect(large.status).toBe(413);
    expect(((await large.json()) as Answer["body"]).error.code).toBe("PHOTO_TOO_LARGE");
    expect((await upload(newId("pho"), new Uint8Array([1, 2, 3, 4, 5, 6]))).status).toBe(422);
    const attached = await send("POST", `/v1/photos/${exif}/attach`, { day: past, today });
    expect([attached.status, attached.body.error.code]).toEqual([404, "PHOTO_NOT_FOUND"]);
  });

  test("a photo is on one day only, and not on a day that has not come", async () => {
    const id = newId("pho");
    await upload(id, jpeg());
    await send("POST", `/v1/photos/${id}/attach`, { day: past, today });
    const elsewhere = await send("POST", `/v1/photos/${id}/attach`, {
      day: addDays(today, -1),
      today,
    });
    expect([elsewhere.status, elsewhere.body.error.code]).toEqual([409, "PHOTO_CONFLICT"]);
    const later = newId("pho");
    await upload(later, jpeg());
    expect((await send("POST", `/v1/photos/${later}/attach`, { day: ahead, today })).status).toBe(
      400,
    );
  });

  test("a file opens for a signed-in person only, as an envelope when it does not", async () => {
    const id = newId("pho");
    await upload(id, jpeg());
    const unknown = await fetch(`${base}/v1/photos/${newId("pho")}/image`);
    expect(unknown.status).toBe(404);
    await fetch(`${base}/api/auth/sign-out`, { method: "POST" });
    const signedOut = await fetch(`${base}/v1/photos/${id}/image`);
    expect(signedOut.status).toBe(401);
    expect(signedOut.headers.get("content-type")).toContain("application/json");
    expect(((await signedOut.json()) as Answer["body"]).error.code).toBe("AUTH_REQUIRED");
    expect((await upload(newId("pho"), jpeg())).status).toBe(401);
  });
});
