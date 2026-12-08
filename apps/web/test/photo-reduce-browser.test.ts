/**
 * A photo is made small in a real browser (Chrome, which is the browser of the phone this is for): a photo of a hundred
 * million pixels is decoded straight to the size it is sent at and not held whole, a photo turned by its Exif rotation is
 * upright, a file the browser cannot open is told as such, and none of it takes longer than a person waits. The page runs
 * the app's own `reducePhoto`, built for the browser; the pictures are made in the page (a canvas written as a JPEG,
 * with an Exif rotation put in by hand).
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { launchBrowser, type Tab } from "./support/browser.ts";
import { serveBuild } from "./support/static-server.ts";

let dist = "";

beforeAll(async () => {
  dist = mkdtempSync(join(tmpdir(), "nabom-photo-"));
  // Build the actual Vite worker and its decoder assets without compiling unrelated app screens or a service worker.
  await build({
    configFile: false,
    resolve: { alias: { "~": fileURLToPath(new URL("../src", import.meta.url)) } },
    worker: { format: "es" },
    build: {
      outDir: dist,
      rolldownOptions: {
        input: fileURLToPath(new URL("./support/photo-probe.ts", import.meta.url)),
        output: { entryFileNames: "probe.js" },
      },
    },
  });
}, 120_000);
afterAll(() => {
  if (dist !== "") rmSync(dist, { recursive: true, force: true });
});

interface Made {
  readonly ok: boolean;
  readonly ms: number;
  readonly width?: number;
  readonly height?: number;
  readonly thumbnail?: string;
  readonly bytes?: number;
  readonly why?: string;
}

const withPage = async (
  run: (tab: Tab, restoreDecoder: () => void) => Promise<void>,
  blockedAsset?: RegExp,
): Promise<void> => {
  let unavailable = blockedAsset;
  const server = await serveBuild(dist, 0, (request, response) => {
    const path = (request.url ?? "/").split("?")[0];
    if (path !== undefined && unavailable?.test(path) === true) {
      response.writeHead(503, { "Cache-Control": "no-store" });
      response.end();
      return true;
    }
    if (path === "/v1/photos" && request.method === "POST") {
      // the server takes the body and answers as the server does
      request.on("data", () => undefined);
      request.on("end", () => {
        response.writeHead(200, { "Content-Type": "application/json" });
        response.end(
          JSON.stringify({ ok: true, data: { id: "pho_test" }, meta: { requestId: "r" } }),
        );
      });
      return true;
    }
    if (path === "/") {
      response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      response.end(
        '<!doctype html><meta charset="utf-8"><script type="module" src="/probe.js"></script>',
      );
      return true;
    }
    return false;
  });
  const browser = await launchBrowser();
  try {
    const tab = await browser.newTab();
    await tab.goto(`${server.origin}/`);
    // a real browser's clock, on purpose: the page's script is loaded in the browser's own time
    for (let tries = 0; tries < 200; tries += 1) {
      if (await tab.evaluate<boolean>("typeof probe === 'object'").catch(() => false)) break;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    await run(tab, () => {
      unavailable = undefined;
    });
  } finally {
    await browser.quit();
    await server.stop();
  }
};

describe("app.photo.01: a photo is made small on a phone's browser, whatever its size", () => {
  test("app.photo.01: 12, 50 and 108 million pixels come out at 2048 on the long side, quickly, as a JPEG the server takes", async () => {
    await withPage(async (tab) => {
      for (const [width, height] of [
        [4000, 3000],
        [8160, 6120],
        [12000, 9000],
      ] as const) {
        const made = await tab.evaluate<Made>(`probe.reduceMade(${width}, ${height}, 1)`);
        expect(made.ok, JSON.stringify(made)).toBe(true);
        expect([made.width, made.height]).toEqual([2048, 1536]);
        expect(made.thumbnail).toBe("512x384");
        // the phone's person waits: a few seconds at the most, in a browser on a laptop's memory
        // (the time is the app's `reducePhoto` alone: the picture is made before it is asked)
        console.log(`reducePhoto ${width}x${height}: ${made.ms} ms, ${made.bytes} bytes`);
        expect(made.ms).toBeLessThan(15_000);
      }
    });
  }, 180_000);

  test("app.photo.01: a photo turned by its Exif rotation comes out upright, portrait when it is held so", async () => {
    await withPage(async (tab) => {
      const made = await tab.evaluate<Made & { inputBytes: number; topRight: number[] }>(
        "probe.reduceMade(4000, 3000, 6, true)",
      );
      expect(made.inputBytes).toBeGreaterThan(4 * 1024 * 1024);
      expect(made.inputBytes).toBeLessThan(12 * 1024 * 1024);
      expect(made.ok, JSON.stringify(made)).toBe(true);
      expect([made.width, made.height]).toEqual([1536, 2048]);
      expect(made.thumbnail).toBe("384x512");
      expect(made.bytes).toBeLessThan(3 * 1024 * 1024);
      const [red = 0, green = 255, blue = 255] = made.topRight;
      expect(red - Math.max(green, blue)).toBeGreaterThan(100);
      // a small one is not made larger
      const small = await tab.evaluate<Made>("probe.reduceMade(800, 600, 1)");
      expect([small.width, small.height]).toEqual([800, 600]);
    });
  }, 120_000);

  test("app.photo.01: a real camera HEIC comes out as two JPEGs even without its MIME type", async () => {
    await withPage(async (tab) => {
      for (const type of ["image/heic", "application/octet-stream", ""]) {
        expect(await tab.evaluate(`probe.reduceHeic(${JSON.stringify(type)})`)).toEqual({
          ok: true,
          image: "64x48",
          thumbnail: "64x48",
        });
      }
    });
  }, 60_000);

  test("app.photo.01: the worker uses libheif for HEIF brands but not AVIF", async () => {
    await withPage(async (tab) => {
      for (const [major, compatible, usesHeif] of [
        ["heic", [], true],
        ["heix", [], true],
        ["mif1", ["heic"], true],
        ["msf1", [], true],
        ["isom", ["heic"], true],
        ["avif", ["heic"], false],
        ["mif1", ["avif"], false],
        ["mif1", ["avis"], false],
      ] as const) {
        const read = await tab.evaluate(
          `probe.reduceBrand(${JSON.stringify(major)}, ${JSON.stringify(compatible)})`,
        );
        expect(read, `${major} / ${compatible.join(", ")}`).toMatchObject(
          usesHeif
            ? { ok: false, stage: "codec_module" }
            : { ok: false, stage: "decode", why: "format" },
        );
      }
    }, /^\/assets\/libheif[^/]*\.js$/);
  }, 60_000);

  test.each([
    { asset: /^\/assets\/libheif[^/]*\.js$/, stage: "codec_module" },
    { asset: /^\/assets\/libheif[^/]*\.wasm$/, stage: "codec_wasm" },
  ])(
    "app.photo.03: a missing decoder asset ($stage) can be retried",
    async ({ asset, stage }) => {
      await withPage(async (tab, restoreDecoder) => {
        const pick = 'probe.reduceHeic("image/heic")';
        expect(await tab.evaluate(pick)).toMatchObject({
          ok: false,
          why: "other",
          failure: { stage },
        });
        expect((await tab.evaluate<Made>("probe.reduceMade(800, 600, 1)")).ok).toBe(true);
        restoreDecoder();
        expect(await tab.evaluate(pick)).toEqual({ ok: true, image: "64x48", thumbnail: "64x48" });
      }, asset);
    },
    60_000,
  );

  test("app.photo.02: a file the browser cannot open is a photo that could not be made small, with its reason, at once", async () => {
    await withPage(async (tab) => {
      const made = await tab.evaluate<Made>("probe.reduceGarbage()");
      expect(made.ok).toBe(false);
      expect(made.why).toBe("format");
      expect(made.ms).toBeLessThan(5_000);
    });
  }, 60_000);
});

describe("app.photo.04: how much of a photo has gone up", () => {
  test("app.photo.04: the browser reports the body as it goes, from the start to the whole, and the server's answer ends the upload", async () => {
    await withPage(async (tab) => {
      const sent = await tab.evaluate<{ seen: ReadonlyArray<number>; answered: boolean }>(
        "probe.send(8)",
      );
      expect(sent.answered).toBe(true);
      expect(sent.seen.length).toBeGreaterThanOrEqual(1);
      expect(sent.seen.every((fraction) => fraction >= 0 && fraction <= 1)).toBe(true);
      // it only goes forward, and ends at the whole of it
      expect(sent.seen).toEqual(sent.seen.toSorted((a, b) => a - b));
      expect(sent.seen.at(-1)).toBe(1);
    });
  }, 60_000);
});
