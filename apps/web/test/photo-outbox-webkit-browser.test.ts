import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { successOf } from "@nabom/contract";
import { devices, webkit } from "playwright";
import { afterAll, beforeAll, expect, test } from "vite-plus/test";
import { serveBuild } from "./support/static-server.ts";
import type * as Probe from "./support/photo-outbox-probe.ts";

type ProbeWindow = { readonly photoOutboxProbe: typeof Probe };

const web = fileURLToPath(new URL("../", import.meta.url));
let dir = "";

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "nabom-webkit-photo-"));
  writeFileSync(
    join(dir, "index.html"),
    '<!doctype html><script type="module" src="/probe.js"></script>',
  );
  execFileSync(
    "bun",
    [
      "build",
      "test/support/photo-outbox-probe.ts",
      "--outfile",
      join(dir, "probe.js"),
      "--target=browser",
    ],
    { cwd: web, stdio: "pipe" },
  );
});

afterAll(() => {
  if (dir !== "") rmSync(dir, { recursive: true, force: true });
});

// WebKit's non-persistent store cannot prepare Blob files. The person can still pick a photo and send it after a reload.
// The persistent case starts with a photo already on the device in the format written by earlier builds.
test.each([
  { mode: "non-persistent", legacy: false },
  { mode: "persistent", legacy: true },
])("app.offline.39: WebKit sends a waiting photo ($mode)", async ({ legacy }) => {
  const uploaded: Array<{ id: FormDataEntryValue | null; image: number; thumbnail: number }> = [];
  const attached: Array<string> = [];
  const server = await serveBuild(dir, 0, (request, response) => {
    const pathname = request.url ?? "";
    if (request.method !== "POST" || !pathname.startsWith("/v1/photos")) return false;
    const answer = () => {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify(successOf(null, "req_test")));
    };
    if (pathname === "/v1/photos") {
      const chunks: Array<Buffer> = [];
      request.on("data", (chunk: Buffer) => chunks.push(chunk));
      request.on("end", async () => {
        const body = await new Response(Buffer.concat(chunks), {
          headers: { "Content-Type": request.headers["content-type"] ?? "" },
        }).formData();
        const size = (name: string) => {
          const file = body.get(name);
          return file instanceof File && file.type === "image/jpeg" ? file.size : 0;
        };
        uploaded.push({ id: body.get("id"), image: size("image"), thumbnail: size("thumbnail") });
        answer();
      });
    } else {
      attached.push(pathname);
      answer();
    }
    return true;
  });
  const browser = legacy ? undefined : await webkit.launch();
  const context =
    browser === undefined
      ? await webkit.launchPersistentContext(join(dir, "profile"), devices["iPhone 15"])
      : await browser.newContext(devices["iPhone 15"]);
  try {
    const page = await context.newPage();
    await page.goto(server.origin);
    const picked = await page.evaluate(
      (legacy) => (window as unknown as ProbeWindow).photoOutboxProbe.pick(legacy),
      legacy,
    );
    await page.reload();
    const stopped = await page.evaluate(() =>
      (window as unknown as ProbeWindow).photoOutboxProbe.sendWaiting(),
    );
    expect(stopped).toBe("idle");
    expect(uploaded).toEqual([picked]);
    expect(attached).toEqual([`/v1/photos/${picked.id}/attach`]);
  } finally {
    await context.close();
    await browser?.close();
    await server.stop();
  }
});
