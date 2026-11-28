import { createServer } from "node:http";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { startApi, type StartedApi } from "../../../tools/test-support/api.ts";
import { dataOf, envelopeOf, nabom } from "./run.ts";

let api: StartedApi;

beforeAll(async () => {
  api = await startApi();
});

afterAll(async () => {
  await api.close();
});

describe("nabom status", () => {
  test("app.cli.01: nabom status --json answers the data of GET /v1/status in an atip envelope, exit 0", async () => {
    const ran = await nabom(["status", "--json"], { NABOM_URL: api.url });
    expect(ran.code).toBe(0);
    expect(ran.stderr).toBe("");
    const http = dataOf(await (await fetch(`${api.url}/v1/status`)).text());
    expect(envelopeOf(ran)).toMatchObject({
      ok: true,
      data: http,
      meta: { tool: "nabom", command: "status", contract: "atip/1", contractVersion: "1.6" },
    });
  });

  test("app.cli.02: an option that does not exist is a USAGE error, exit 2, and nothing goes to the server", async () => {
    let requests = 0;
    const server = createServer((_request, response) => {
      requests += 1;
      response.end();
    });
    const listening = Promise.withResolvers<void>();
    server.listen(0, "127.0.0.1", () => listening.resolve());
    await listening.promise;
    const address = server.address();
    if (address === null || typeof address === "string") throw new Error("no port");
    const ran = await nabom(["status", "--nope", "--json"], {
      NABOM_URL: `http://127.0.0.1:${address.port}`,
    });
    const closed = Promise.withResolvers<void>();
    server.close(() => closed.resolve());
    await closed.promise;
    expect(ran.code).toBe(2);
    expect(envelopeOf(ran)).toMatchObject({ ok: false, error: { code: "USAGE", field: "--nope" } });
    expect(requests).toBe(0);
  });
});
