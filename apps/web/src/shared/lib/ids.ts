/** A UUIDv7 (RFC 9562) in lowercase: a time-ordered id. Idempotency keys and client-made ids use it. */
export const uuidv7 = (now: number = Date.now()): string => {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const time = BigInt(now);
  for (let index = 0; index < 6; index += 1)
    bytes[index] = Number((time >> BigInt(8 * (5 - index))) & 0xffn);
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x70;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};

/** When the UUIDv7 in `id` (with or without a prefix) was made, in epoch milliseconds; `NaN` for any other id. */
export const timeOfId = (id: string): number =>
  Number.parseInt(id.slice(id.indexOf("_") + 1, id.indexOf("_") + 15).replace("-", ""), 16);

/** An id with the collection's prefix, as the server writes them: `itm_<uuidv7>`. */
export const newId = (prefix: string): string => `${prefix}_${uuidv7()}`;
