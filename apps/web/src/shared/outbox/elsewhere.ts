/**
 * What one window of the app tells the others of the same device. Only one window sends a person's writes (`flush`),
 * so the others never hear the server's answer to them: a window that draws a write as waiting would draw it as gone
 * the moment the sender lets go of the row, and show the old reads until its own reads are made again. The sender says
 * which rows the server applied, before it lets go of them, and the others draw them as the sender's own screen does
 * (`settling.ts`) and read again.
 */
import type { AppliedWrite } from "./settling.ts";

const CHANNEL = "nabom-applied";

let channel: BroadcastChannel | undefined;

/** The channel of this window, made when it is first asked: none in a browser that has no `BroadcastChannel`, where windows hear nothing of each other. */
const own = (): BroadcastChannel | undefined => {
  if (typeof BroadcastChannel === "undefined") return undefined;
  channel ??= new BroadcastChannel(CHANNEL);
  return channel;
};

const isApplied = (value: unknown): value is AppliedWrite =>
  typeof value === "object" &&
  value !== null &&
  "key" in value &&
  typeof value.key === "string" &&
  "owner" in value &&
  typeof value.owner === "string" &&
  "operation" in value &&
  typeof value.operation === "string" &&
  "head" in value &&
  typeof value.head === "number";

/** The server applied `row`: the other windows of the device are told (never this one), with how far the journal reached. */
export const tellApplied = (row: AppliedWrite): void => own()?.postMessage(row);

/** `listener` hears each row another window of the device sent and the server applied; returns the way to stop. */
export const onAppliedElsewhere = (listener: (row: AppliedWrite) => void): (() => void) => {
  const heard = own();
  if (heard === undefined) return () => undefined;
  const receive = (event: MessageEvent<unknown>): void => {
    if (isApplied(event.data)) listener(event.data);
  };
  heard.addEventListener("message", receive);
  return () => heard.removeEventListener("message", receive);
};
