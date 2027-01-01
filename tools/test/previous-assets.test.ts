import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, expect, test } from "vite-plus/test";
import { carryAssets, liveAssetNames, type LiveSite } from "../lib/previous-assets.ts";

const base = mkdtempSync(join(process.env["TMPDIR"] ?? tmpdir(), "previous-assets-test-"));
afterAll(() => rmSync(base, { recursive: true, force: true }));

/** A web build with these files in its `assets`, each holding `new`. */
const build = (...names: ReadonlyArray<string>): string => {
  const web = mkdtempSync(join(base, "web-"));
  mkdirSync(join(web, "assets"));
  for (const name of names) writeFileSync(join(web, "assets", name), "new");
  return web;
};

interface Answer {
  readonly status?: number;
  readonly type?: string;
  readonly body?: string;
}

/** A live site that answers these paths and `404` to every other. */
const siteOf =
  (answers: Readonly<Record<string, Answer>>): LiveSite =>
  (path) => {
    const {
      status = 200,
      type = "text/javascript",
      body = "old",
    } = answers[path] ?? { status: 404 };
    return Promise.resolve(new Response(body, { status, headers: { "content-type": type } }));
  };

const page = (...names: ReadonlyArray<string>): Answer => ({
  type: "text/html",
  body: `<link rel="icon" href="/icons/icon-192.png">${names.map((name) => `<script src="/assets/${name}"></script>`).join("")}`,
});

/** The precache list as the web build writes it into `sw.js`. */
const worker = (...names: ReadonlyArray<string>): Answer => ({
  body: `importScripts("/push-sw.js");new S({precacheEntries:[{"revision":"1","url":"index.html"},${names.map((name) => `{"revision":null,"url":"assets/${name}"}`).join(",")}]})`,
});

test("the live build's files are those its page and its service worker name, each once", async () => {
  const site = siteOf({
    "/": page("index-a.js", "_app.day._date-b.js"),
    "/sw.js": worker("index-a.js", "lazy-c.js"),
  });

  expect((await liveAssetNames(site)).toSorted()).toEqual([
    "_app.day._date-b.js",
    "index-a.js",
    "lazy-c.js",
  ]);
});

test("a file of the build before is added, and one the new build has under the same name stays the new one", async () => {
  const web = build("same-a.js");
  const site = siteOf({
    "/": page("same-a.js"),
    "/sw.js": worker("same-a.js", "gone-b.js"),
    "/assets/same-a.js": {},
    "/assets/gone-b.js": {},
  });

  const carried = await carryAssets(site, web);

  expect(carried).toEqual({ added: ["gone-b.js"], bytes: 3, refused: [] });
  expect(readFileSync(join(web, "assets/same-a.js"), "utf8")).toBe("new");
  expect(readFileSync(join(web, "assets/gone-b.js"), "utf8")).toBe("old");
});

test("a page or an error in a file's place is not added under the file's name", async () => {
  const web = build();
  const site = siteOf({
    "/": page("index-a.js"),
    "/sw.js": worker("index-a.js", "page-b.js", "lost-c.js"),
    "/assets/index-a.js": {},
    "/assets/page-b.js": { type: "text/html; charset=utf-8", body: "<!doctype html>" },
  });

  const carried = await carryAssets(site, web);

  expect(readdirSync(join(web, "assets"))).toEqual(["index-a.js"]);
  expect(carried.refused).toEqual([
    expect.stringMatching(/^page-b\.js \(200 text\/html/),
    expect.stringMatching(/^lost-c\.js \(404/),
  ]);
});

test.each<[string, Readonly<Record<string, Answer>>]>([
  ["the service worker is not answered", { "/": page("a.js"), "/sw.js": { status: 503 } }],
  ["the service worker is gone", { "/": page("a.js") }],
  ["the page is not answered", { "/": { status: 500 }, "/sw.js": worker("a.js") }],
  ["the worker's list names no file", { "/": page("a.js"), "/sw.js": worker() }],
  ["a page stands in the worker's place", { "/": page("a.js"), "/sw.js": page("a.js") }],
])("a deploy stops, with nothing added, when %s", async (_, answers) => {
  const web = build();

  await expect(carryAssets(siteOf({ ...answers, "/assets/a.js": {} }), web)).rejects.toThrow(
    /were not read/,
  );

  expect(readdirSync(join(web, "assets"))).toEqual([]);
});

test("the first deploy of a place is not stopped: there is no page and no worker to read", async () => {
  await expect(carryAssets(siteOf({}), build("a.js"))).resolves.toEqual({
    added: [],
    bytes: 0,
    refused: [],
  });
});
