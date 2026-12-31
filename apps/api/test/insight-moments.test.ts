import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { signInAs, startApi, type StartedApi } from "../../../tools/test-support/api.ts";
import { insights, monthOf } from "./insight-support.ts";
import { cleanJpeg, mood, photoId, text } from "./record-support.ts";
import { upload } from "./record-support.ts";
import { as, person, TODAY } from "./support.ts";

let api: StartedApi;
let boss: string;

beforeAll(async () => {
  api = await startApi();
  boss = await signInAs(api.db, { id: "usr_boss", email: "boss@example.com" });
});
afterAll(async () => {
  await api.close();
});

type Who = Awaited<ReturnType<typeof person>>;

const photo = async (p: Who, on: string) => {
  const id = photoId();
  expect((await upload(api, p.cookie, id, { image: cleanJpeg() })).status).toBe(200);
  const put = await as(api, p.cookie).write("POST", `/v1/photos/${id}/attach`, {
    day: on,
    today: TODAY,
  });
  expect(put.status).toBe(200);
  return id;
};

const PROUD = "emo_00000000-0000-7000-8000-000000000001";

describe("moments", () => {
  test("insight.moments.01: days with photos or a diary are cards, the latest first, three photos and the rest as a count", async () => {
    const p = await person(api, boss, "im1");
    const a = [await photo(p, "2026-11-10"), await photo(p, "2026-11-10")];
    await text(api, p, "diary", "2026-11-10", "첫째 줄\n\n  둘째 줄  \n셋째 줄");
    await mood(api, p, "2026-11-10", PROUD);
    const b: Array<string> = [];
    for (let n = 0; n < 5; n += 1) b.push(await photo(p, "2026-11-12"));
    const got = await monthOf(api, p, "2026-11", ["moments"]);
    expect(got.moments).toEqual([
      { day: "2026-11-12", photos: b.slice(0, 3), photoOrders: [1, 2, 3], morePhotos: 2 },
      {
        day: "2026-11-10",
        mood: PROUD,
        diaryLines: ["첫째 줄", "둘째 줄"],
        photos: a,
        photoOrders: [1, 2],
        morePhotos: 0,
      },
    ]);
  });

  test("insight.moments.02: a day with only a mood or a line, or whose record was taken away, has no card; a photo with a line shows the line", async () => {
    const p = await person(api, boss, "im2");
    await mood(api, p, "2026-11-02", PROUD);
    await text(api, p, "line", "2026-11-03", "한 줄만");
    await text(api, p, "diary", "2026-11-04", "   ");
    const gone = await photo(p, "2026-11-05");
    await as(api, p.cookie).write("POST", `/v1/photos/${gone}/detach`, { today: TODAY });
    await text(api, p, "diary", "2026-11-07", "썼다가");
    await text(api, p, "diary", "2026-11-07", "");
    const kept = await photo(p, "2026-11-06");
    await text(api, p, "line", "2026-11-06", "사진과 한 줄");
    const got = await monthOf(api, p, "2026-11", ["moments"]);
    expect(got.moments).toEqual([
      { day: "2026-11-06", line: "사진과 한 줄", photos: [kept], photoOrders: [1], morePhotos: 0 },
    ]);
  });

  test("insight.moments.03: reading back a month at a time reaches the earlier months, and a person with no record has an empty list", async () => {
    const p = await person(api, boss, "im3");
    await text(api, p, "diary", "2026-09-05", "구월");
    await photo(p, "2026-10-12");
    await text(api, p, "diary", "2026-11-01", "십일월");
    await mood(api, p, "2026-08-01", PROUD);
    const seen: Array<string> = [];
    let cursor: string | undefined;
    for (let page = 0; page < 6; page += 1) {
      const got = await insights(
        api,
        p,
        { hasMoments: true, month: { $lte: "2026-11" } },
        {
          include: ["moments"],
          sort: [{ field: "month", dir: "desc" }],
          search: `?limit=1${cursor === undefined ? "" : `&cursor=${cursor}`}`,
        },
      );
      expect(got.status).toBe(200);
      for (const item of got.body.data.items) {
        seen.push(item.month);
        expect(item.moments?.length).toBe(1);
      }
      cursor = got.body.data.nextCursor;
      if (cursor === undefined) break;
    }
    expect(seen).toEqual(["2026-11", "2026-10", "2026-09"]);
    const nobody = await person(api, boss, "im3b");
    const none = await insights(api, nobody, { hasMoments: true }, { include: ["moments"] });
    expect(none.body.data).toEqual({ items: [] });
  });

  test("insight.moments.04: nobody signed in reads nothing, and each person reads only their own days", async () => {
    const p = await person(api, boss, "im4");
    const other = await person(api, boss, "im4b");
    await photo(p, "2026-11-08");
    const mine = await monthOf(api, p, "2026-11", ["moments", "photos"]);
    expect(mine.moments).toHaveLength(1);
    expect(mine.photos).toHaveLength(1);
    const theirs = await monthOf(api, other, "2026-11", ["moments", "photos"]);
    expect(theirs.moments).toEqual([]);
    expect(theirs.photos).toEqual([]);
    const anonymous = await as(api).query("/v1/insights", {
      where: { month: "2026-11", asOf: TODAY },
    });
    expect(anonymous.status).toBe(401);
  });
});
