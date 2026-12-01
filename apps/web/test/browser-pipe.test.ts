/**
 * The DevTools pipe of the test's browser (`support/browser.ts`): a browser that ends, or never answers, while it is
 * asked over the pipe (the extension of the back button is loaded there) fails the test at once and says why, instead
 * of leaving it to wait for the whole run's time limit.
 */
import { spawn } from "node:child_process";
import { once } from "node:events";
import { describe, expect, test } from "vite-plus/test";
import { askPipe } from "./support/browser.ts";

/** A process with the two pipes a Chrome started with `--remote-debugging-pipe` has (fd 3 in, fd 4 out), running `script`. */
const withPipe = (script: string) =>
  spawn(process.execPath, ["-e", script], { stdio: ["ignore", "ignore", "pipe", "pipe", "pipe"] });

describe("app.back.30: 파이프에 답하지 않는 시험 브라우저는 시험을 그 까닭으로 곧바로 실패시킨다", () => {
  test("app.back.30: 파이프로 묻는 동안 시험 브라우저가 끝나거나 답이 없으면 시험은 기다리지 않고 그 까닭을 대며 실패한다", async () => {
    const ended = withPipe("process.exit(3)");
    await expect(askPipe(ended, "Extensions.loadUnpacked", {})).rejects.toThrow(
      /Extensions\.loadUnpacked: the browser exited \(3\)/,
    );
    // a real process that keeps its pipes open and never writes: the wait is the helper's own clock, asked to be short
    const silent = withPipe("setTimeout(() => undefined, 60_000)");
    try {
      await expect(askPipe(silent, "Extensions.loadUnpacked", {}, 300)).rejects.toThrow(
        /Extensions\.loadUnpacked: no answer in 300 ms/,
      );
    } finally {
      // killed with what it was sent still unread: its pipe breaks as it ends (on Linux), which is its end, not a failure
      silent.kill();
      await once(silent, "exit");
    }
  }, 10_000);
});
