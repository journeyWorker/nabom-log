import { useState } from "react";
import { m } from "../i18n/index.ts";
import { readsByItself } from "../lib/window/index.ts";
import { ErrorState, type Way } from "./alert.tsx";

/**
 * What stands where a read has nothing to show, now or from before: that it was not read, and the way to read it again.
 * With no connection it says one thing more: it comes here by itself when the connection is back (`rereadFailed` in
 * `shared/sync` reads again, then, the reads a screen has open that failed for want of one, and goes on while they still
 * fail: the line stands through that too). A read that failed with a connection (the server answered with a failure)
 * waits for the press, so nothing is promised of it.
 */
export function ReadError({
  title = m.errors_load_title(),
  ...way
}: {
  /** What was not read, where the screen has a name for it. */
  readonly title?: string;
} & Way) {
  /* as it failed: when the connection is back this is on its way out, and a line gone from it would move what is there */
  const [comes] = useState(readsByItself);
  return (
    /* the line round the card is drawn 1px outside it: a slot that is as tall as what it holds (`Fade`'s `fit`) cuts what is outside */
    <div className="py-px">
      <ErrorState {...way} title={title} {...(comes ? { detail: m.errors_load_detail() } : {})} />
    </div>
  );
}
