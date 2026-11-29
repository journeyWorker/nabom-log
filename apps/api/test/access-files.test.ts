import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { signInAs, startApi, type StartedApi } from "../../../tools/test-support/api.ts";
import { cleanJpeg, photoId } from "./record-support.ts";
import { as, person, uuid7 } from "./support.ts";

let api: StartedApi;
let boss: string;

beforeAll(async () => {
  api = await startApi();
  boss = await signInAs(api.db, { id: "usr_boss", email: "boss@example.com" });
});
afterAll(async () => {
  await api.close();
});

const tokenOf = async (cookie: string, mode: "read" | "write"): Promise<string> => {
  const made = await as(api, cookie).write("POST", "/v1/tokens", {
    id: `tok_${uuid7()}`,
    name: `토큰 ${mode}`,
    mode,
  });
  return made.body.data.secret;
};

const photoBy = async (secret: string, id: string) => {
  const form = new FormData();
  form.set("id", id);
  form.set("image", new Blob([cleanJpeg(500)], { type: "image/jpeg" }), "image.jpg");
  form.set("thumbnail", new Blob([cleanJpeg(10)], { type: "image/jpeg" }), "thumbnail.jpg");
  const response = await fetch(`${api.url}/v1/photos`, {
    method: "POST",
    headers: { authorization: `Bearer ${secret}` },
    body: form,
  });
  return { status: response.status, body: await response.json<{ error?: { code: string } }>() };
};

const bundleBy = async (secret: string, id: string) => {
  const response = await fetch(`${api.url}/v1/imports?id=${id}`, {
    method: "POST",
    headers: { authorization: `Bearer ${secret}`, "content-type": "application/json" },
    body: "{}",
  });
  return { status: response.status, body: await response.json<{ error?: { code: string } }>() };
};

const count = async (table: string, owner: string): Promise<number> =>
  (
    await api.db
      .prepare(`SELECT count(*) AS n FROM ${table} WHERE owner = ?`)
      .bind(owner)
      .first<{ n: number }>()
  )?.n ?? 0;

describe("a token that only reads", () => {
  test("account.token.files: it can neither put a photo on the server nor start an import, and nothing is kept; a token that writes can", async () => {
    const p = await person(api, boss, "tokf");
    const read = await tokenOf(p.cookie, "read");
    const write = await tokenOf(p.cookie, "write");

    const photo = await photoBy(read, photoId());
    expect(photo.status).toBe(403);
    expect(photo.body.error?.code).toBe("ACCESS_DENIED");
    expect(await count("uploads", p.id)).toBe(0);
    expect((await api.media.list({ prefix: `u/${p.id}/` })).objects).toEqual([]);

    const bundle = await bundleBy(read, `imp_${uuid7()}`);
    expect(bundle.status).toBe(403);
    expect(bundle.body.error?.code).toBe("ACCESS_DENIED");
    expect(await count("jobs", p.id)).toBe(0);

    // the token that writes is taken (the photo is the person's own)
    expect((await photoBy(write, photoId())).status).toBe(200);
    expect(await count("uploads", p.id)).toBe(1);
    // and a read token still reads the file back
    const id = photoId();
    expect((await photoBy(write, id)).status).toBe(200);
    const seen = await fetch(`${api.url}/v1/photos/${id}/thumbnail`, {
      headers: { authorization: `Bearer ${read}` },
    });
    expect(seen.status).toBe(200);
  });
});
