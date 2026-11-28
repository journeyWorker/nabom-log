import { describe, expect, test } from "vite-plus/test";
import { encryptPush, MAX_PLAINTEXT_BYTES } from "../../src/push-webpush/encrypt.ts";
import { fromBase64Url, toBase64Url } from "../../src/push-webpush/keys.ts";
import { decryptPush, makeDevice } from "./support.ts";

// RFC 8291 Appendix A: the example's inputs; the body is the one printed in its section 5
// (86 bytes of header, then the ciphertext, as one base64url string)
const RFC = {
  plaintext: "When I grow up, I want to be a watermelon",
  auth: "BTBZMqHH6r4Tts7J_aSIgg",
  receiver: {
    privateKey: "q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94",
    publicKey:
      "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcx" +
      "aOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
  },
  sender: {
    privateKey: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw",
    publicKey:
      "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIg" +
      "Dll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8",
  },
  salt: "DGv6ra1nlYgDCS1FRnbzlw",
  body:
    "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27ml" +
    "mlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPT" +
    "pK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN",
};

describe("a push message is encrypted for the device (RFC 8291, aes128gcm)", () => {
  test("push.webpush.01: the RFC 8291 example comes out byte for byte", async () => {
    const body = await encryptPush(
      new TextEncoder().encode(RFC.plaintext),
      { p256dh: RFC.receiver.publicKey, auth: RFC.auth },
      { ...RFC.sender, salt: fromBase64Url(RFC.salt) },
    );
    expect(toBase64Url(body)).toBe(RFC.body);
  });

  test("push.webpush.02: the device opens what was made with fresh keys, and each message has its own key and salt", async () => {
    const device = await makeDevice();
    const target = { p256dh: device.publicKey, auth: device.auth };
    const text = JSON.stringify({ title: "내일 비 와요", url: "/today" });
    const first = await encryptPush(new TextEncoder().encode(text), target);
    const second = await encryptPush(new TextEncoder().encode(text), target);
    expect(await decryptPush(first, device)).toBe(text);
    expect(await decryptPush(second, device)).toBe(text);
    // the header: 16 of salt, the record size 4096, a 65-byte key id
    expect(first.slice(16, 21)).toEqual(new Uint8Array([0, 0, 16, 0, 65]));
    expect(first.slice(0, 16)).not.toEqual(second.slice(0, 16));
    expect(first.slice(21, 86)).not.toEqual(second.slice(21, 86));
  });

  test("push.webpush.03: the longest message fills the 4096-byte body exactly, and a longer one is refused", async () => {
    const device = await makeDevice();
    const target = { p256dh: device.publicKey, auth: device.auth };
    const longest = await encryptPush(new Uint8Array(MAX_PLAINTEXT_BYTES).fill(97), target);
    expect(longest.byteLength).toBe(4096);
    await expect(encryptPush(new Uint8Array(MAX_PLAINTEXT_BYTES + 1), target)).rejects.toThrow(
      RangeError,
    );
  });
});
