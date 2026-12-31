import { FIXED_NOW, setNow, startApi, type StartedApi } from "../../../tools/test-support/api.ts";
import { type FakeGithub, startFakeGithub } from "../../../tools/test-support/github.ts";
import { testNow } from "../../../tools/test-support/api.ts";
import type { AnswerOf } from "./answers.ts";
import { as, type Body, type Reply, uuid7 } from "./support.ts";

export const feedbackId = (): string => `fbk_${uuid7()}`;

/** What a device sends beside a report: all of it, as the sending screen shows it. */
export const context = (over: Record<string, unknown> = {}) => ({
  screen: "/day/$date",
  app: { build: "dev", contract: 1 },
  device: {
    os: "android",
    osVersion: "14",
    installed: true,
    persisted: true,
    screen: { width: 412, height: 915 },
    language: "ko-KR",
    timeZone: "Asia/Seoul",
  },
  unsent: 2,
  failures: [{ code: "PHOTO_INVALID", requestId: "req_0193a" }],
  ...over,
});

export interface Sent {
  readonly id: string;
  readonly reply: Reply<AnswerOf<"POST", "/v1/feedback-reports">>;
}

/** A report sent as the person whose cookie this is; the same `key` is a retry. */
export const send = async (
  api: StartedApi,
  cookie: string,
  over: Record<string, unknown> = {},
  key?: string,
): Promise<Sent> => {
  const id = typeof over["id"] === "string" ? over["id"] : feedbackId();
  const reply = await as(api, cookie).write(
    "POST",
    "/v1/feedback-reports",
    {
      id,
      kind: "idea",
      text: "달력에서 다음 달로 넘기는 버튼이 있으면 좋겠어요",
      context: context(),
      ...over,
    },
    key,
  );
  return { id, reply };
};

export const listOf = (api: StartedApi, cookie: string) =>
  as(api, cookie).get("/v1/feedback-reports");

export interface Started {
  readonly api: StartedApi;
  readonly github: FakeGithub;
}

/** The app in process with a GitHub that exists in memory. */
export const startWithGithub = async (): Promise<Started> => {
  const github = startFakeGithub(testNow);
  return { api: await startApi({ github }), github };
};

export const resetClock = (): void => setNow(FIXED_NOW);

export type { Body };
