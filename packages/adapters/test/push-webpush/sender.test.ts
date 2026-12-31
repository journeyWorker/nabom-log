import { PushSender } from "@nabom/application";
import type { PushMessage } from "@nabom/application";
import { Effect, ManagedRuntime, Result } from "effect";
import { describe, expect, test } from "vite-plus/test";
import { PushSenderUnset, PushSenderWebPush } from "../../src/push-webpush/index.ts";
import { decryptPush, makeDevice, makeVapidKeys } from "./support.ts";

const SECRET_PATH = "/wpush/v2/gAAAAABsecret-subscription-token";
const ENDPOINT = `https://fcm.googleapis.com${SECRET_PATH}`;

interface Sent {
  readonly url: string;
  readonly init: RequestInit;
}

const setup = async (answer: () => Promise<Response>) => {
  const device = await makeDevice();
  const sent: Array<Sent> = [];
  const layer = PushSenderWebPush({
    ...(await makeVapidKeys()),
    subject: "mailto:push@example.com",
    fetch: (url, init) => {
      sent.push({ url, init });
      return answer();
    },
  });
  const send = (message: PushMessage, endpoint = ENDPOINT) => {
    const runtime = ManagedRuntime.make(layer);
    return runtime
      .runPromise(
        PushSender.use((sender) =>
          sender.send({ endpoint, p256dh: device.publicKey, auth: device.auth }, message),
        ).pipe(Effect.result),
      )
      .finally(() => runtime.dispose());
  };
  return { device, sent, send };
};

const reply = (status: number) => () => Promise.resolve(new Response(null, { status }));

const failure = (done: Result.Result<unknown, { readonly message: string }>): string =>
  Result.isFailure(done) ? done.failure.message : "";

describe("a notification is sent to a device's push service", () => {
  test("push.webpush.06: a 201 is sent, with the VAPID header and an encrypted body only the device opens", async () => {
    const { device, sent, send } = await setup(reply(201));
    const done = await send({ title: "내일 비 와요", body: "우산 챙겨요", url: "/today" });
    expect(Result.isSuccess(done) && done.success).toBe("sent");
    expect(sent).toHaveLength(1);
    const { url, init } = sent[0] as Sent;
    expect(url).toBe(ENDPOINT);
    expect(init.method).toBe("POST");
    const headers = init.headers as Record<string, string>;
    expect(headers["Authorization"]).toMatch(/^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=[\w-]{87}$/);
    expect(headers["Content-Encoding"]).toBe("aes128gcm");
    expect(headers["Content-Type"]).toBe("application/octet-stream");
    expect(headers["TTL"]).toBe("86400");
    expect(headers["Urgency"]).toBe("normal");
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.parse(await decryptPush(init.body as Uint8Array<ArrayBuffer>, device))).toEqual({
      title: "내일 비 와요",
      body: "우산 챙겨요",
      url: "/today",
    });
  });

  test("push.webpush.07: a message without a body carries no body field", async () => {
    const { device, sent, send } = await setup(reply(200));
    await send({ title: "내일 비 와요", url: "/today" });
    const text = await decryptPush((sent[0] as Sent).init.body as Uint8Array<ArrayBuffer>, device);
    expect(text).toBe('{"title":"내일 비 와요","url":"/today"}');
  });

  test("push.webpush.08: a 404 or 410 says the subscription is gone", async () => {
    for (const status of [404, 410]) {
      const { send } = await setup(reply(status));
      const done = await send({ title: "비", url: "/today" });
      expect(Result.isSuccess(done) && done.success).toBe("gone");
    }
  });

  test("push.webpush.09: a 429, a 5xx and any other 4xx fail with the status, and never show the endpoint's secret path", async () => {
    for (const status of [429, 500, 503, 400, 401, 403]) {
      const { send } = await setup(reply(status));
      const message = failure(await send({ title: "비", url: "/today" }));
      expect(message).toBe(`fcm.googleapis.com answered ${status}`);
      expect(message).not.toContain(SECRET_PATH);
    }
  });

  test("push.webpush.10: a network error fails without the endpoint's secret path, even when the error names the url", async () => {
    const { send } = await setup(() => Promise.reject(new TypeError(`fetch failed: ${ENDPOINT}`)));
    const message = failure(await send({ title: "비", url: "/today" }));
    expect(message).toBe("the push to fcm.googleapis.com could not be made (TypeError)");
    expect(message).not.toContain(SECRET_PATH);
  });

  test("push.webpush.11: a notification that cannot fit in 4096 bytes fails before anything is sent", async () => {
    const { sent, send } = await setup(reply(201));
    const message = failure(await send({ title: "비", body: "가".repeat(1400), url: "/today" }));
    expect(message).toContain("a push takes");
    expect(sent).toHaveLength(0);
  });

  test("push.webpush.12: an endpoint that is not a URL fails, and without a VAPID key nothing is sent", async () => {
    const { sent, send } = await setup(reply(201));
    expect(failure(await send({ title: "비", url: "/today" }, "not a url"))).toBe(
      "the subscription's endpoint is not a URL",
    );
    expect(sent).toHaveLength(0);

    const unset = await Effect.runPromise(
      PushSender.use((sender) =>
        Effect.map(
          sender.send({ endpoint: ENDPOINT, p256dh: "", auth: "" }, { title: "비", url: "/today" }),
          () => sender.configured,
        ).pipe(Effect.result),
      ).pipe(Effect.provide(PushSenderUnset)),
    );
    expect(failure(unset)).toBe("no VAPID key");
    const configured = await Effect.runPromise(
      PushSender.use((sender) => Effect.succeed(sender.configured)).pipe(
        Effect.provide(PushSenderUnset),
      ),
    );
    expect(configured).toBe(false);
  });
});
