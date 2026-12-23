import { DEFAULT_EMOTIONS, monthlyRrule } from "@nabom/domain";
/**
 * 사용자 A: three weeks of a person who writes their days down: routines of reading, walking and tidying; a check that comes
 * every month; money days; a task that is put off; moods and some days written about.
 */
import { Life } from "./script.ts";

const FIRST = -20;

interface Routine {
  readonly name: string;
  readonly color: "green" | "coral" | "yellow" | "blue" | "purple";
  readonly days: ReadonlyArray<number>;
  /** How often it is kept, from 0 to 1. */
  readonly keeps: number;
  /** When in the day the sticker goes on. */
  readonly when: string;
}

const ROUTINES: ReadonlyArray<Routine> = [
  { name: "책 읽기", color: "blue", days: [0, 1, 2, 3, 4, 5, 6], keeps: 0.9, when: "22:10" },
  /* no weekday (D68): done whenever there is time, so every day is one it could be on */
  { name: "산책", color: "purple", days: [], keeps: 0.4, when: "21:30" },
  { name: "아침 스트레칭", color: "coral", days: [2, 4, 6], keeps: 0.6, when: "07:40" },
  { name: "물 마시기", color: "green", days: [1, 2, 3, 4, 5], keeps: 0.55, when: "18:00" },
  { name: "방 청소 십 분", color: "yellow", days: [0, 6], keeps: 0.6, when: "23:00" },
];

const MOODS: Readonly<Record<number, number>> = {
  [-20]: 3,
  [-19]: 6,
  [-18]: 2,
  [-16]: 10,
  [-15]: 1,
  [-14]: 7,
  [-13]: 13,
  [-12]: 8,
  [-11]: 11,
  [-9]: 12,
  [-8]: 5,
  [-7]: 9,
  [-6]: 1,
  [-5]: 6,
  [-4]: 4,
  [-3]: 7,
  [-2]: 14,
  [-1]: 2,
  [0]: 3,
};

const LINES: Readonly<Record<number, string>> = {
  [-19]: "서랍 맨 아래 칸에서 오래된 사진을 찾았다.",
  [-15]: "달력 첫 장에 쓴 글씨가 마음에 들었다.",
  [-12]: "사진 정리가 마음에 안 들어서 미뤘다.",
  [-6]: "사진을 올리자마자 답이 세 개 달렸다.",
  [-3]: "가족 목소리가 평소보다 밝았다.",
  [-1]: "비가 와서 저녁 메뉴 생각이 길어졌다.",
};

const DIARIES: Readonly<Record<number, string>> = {
  [-19]:
    "오랜만에 앨범을 꺼냈다. 한 장을 천천히 보는데 마지막 쪽에서 오래 멈췄다.\n그때는 사진마다 날짜를 적었는데, 지금은 그냥 넘겨 가며 보는 게 더 좋다.\n올해는 산책을 매일 조금씩 해 보려고 한다. 멀리 못 가도 좋으니 끊기지만 않게.",
  [-12]:
    "서랍을 열었다가 닫았다. 첫째 칸에 자꾸 물건이 쌓인다. 이렇게 두면 안 되겠는데.\n그래서 정리 날을 미루기로 했다. 미루는 건 포기가 아니라 시간을 더 쓰겠다는 뜻이라고 적어 둔다.",
  [-8]: "장 볼 목록을 적다가 글씨가 너무 삐뚤어서 세 번 고쳐 썼다. 다시 봐도 잘 읽혔으면 해서 마지막 줄에 채소 이름 말고 간식 이름을 넣었다.\n청소는 적어도 한 달에 한 번은 하자는 게 내가 나한테 한 약속이다.",
  [-5]: "산책하다가 같은 길을 두 번 돌아서 걸었다. 두 번째는 바람이 더 셌다.\n친구가 저녁에 같이 걷자고 했다. 걸으면서 밀린 정리 이야기를 했더니 마음이 가벼워졌다.",
  [-2]: "서랍을 칸마다 나누다 보니 겨울 양말 칸이 제일 두툼하다. 안 신는 것도 많은데 뭘 버릴지 모르겠다. 새 것도 몇 개 있고.\n작은 상자 여러 개가 나을지, 큰 상자 하나가 나을지 이번 주 안에 정해 보자.",
  [0]: "아침에 스트레칭을 하고 물을 마셨다. 오늘은 서류를 삼십 분만 보기로 했다.\n짧게 하기로 정하니 오히려 시작이 쉽다.",
};

const SOMEDAY = [
  "사진 모아 앨범 만들기",
  "주말마다 옷장 정리 계획",
  "동네 근처 새 식당 알아보기",
  "자전거 배우기",
  "내 옷 열 벌 골라 보기",
];

export const userA = (life: Life): void => {
  // routines: made on the first day, each at its own minute
  const made = ROUTINES.map((routine, index) => {
    const at = life.at(FIRST, "09:00") + index * 60_000;
    const id = life.id("rtn", at);
    life.do(at, "POST", "/v1/routines", `routine ${routine.name}`, {
      id,
      name: routine.name,
      color: routine.color,
      days: routine.days,
      today: life.d(at),
    });
    return { ...routine, id };
  });

  // a rest of the stretching, from the 6th day back to the 4th
  const rest = life.at(-6, "08:00");
  const stretching = made.find((routine) => routine.name === "아침 스트레칭");
  if (stretching !== undefined)
    life.do(rest, "POST", "/v1/rest-periods", "rest of the stretching", {
      id: life.id("rst", rest),
      routines: [stretching.id],
      from: life.day(-6),
      to: life.day(-4),
      today: life.d(rest),
    });

  // stickers: what was kept, on the day or the morning after
  for (let offset = FIRST; offset <= 0; offset += 1) {
    const weekday = life.weekday(offset);
    made.forEach((routine, index) => {
      const planned = routine.days.length === 0 || routine.days.includes(weekday);
      const resting = routine.name === "아침 스트레칭" && offset >= -6 && offset <= -4;
      if (resting || offset === FIRST) return;
      const kept = life.roll(offset + 100, index) < routine.keeps;
      if (planned && kept) {
        const at = life.at(offset, routine.when);
        life.do(at, "POST", "/v1/stickers", `sticker ${routine.name} ${life.day(offset)}`, {
          id: life.id("stk", at),
          routineId: routine.id,
          on: life.day(offset),
          today: life.d(at),
        });
      } else if (planned && offset < 0 && life.roll(offset + 300, index) < 0.2) {
        // forgot the night before, stuck it the next morning
        const at = life.at(offset + 1, "08:05");
        life.do(at, "POST", "/v1/stickers", `late sticker ${routine.name} ${life.day(offset)}`, {
          id: life.id("stk", at),
          routineId: routine.id,
          on: life.day(offset),
          today: life.d(at),
        });
      }
    });
  }

  // plans: a title, a kind, the day, when it was written, when (if) it was done
  const plan = (
    title: string,
    category: "todo" | "appointment" | "anniversary" | "important" | "fixed",
    on: number,
    wrote: { offset: number; hhmm: string },
    done?: { offset: number; hhmm: string },
  ): string => {
    const wroteAt = life.at(wrote.offset, wrote.hhmm);
    const id = life.id("itm", wroteAt);
    life.do(wroteAt, "POST", "/v1/plan-items", `plan ${title}`, {
      id,
      title,
      category,
      placement: { kind: "date", on: life.day(on) },
    });
    if (done !== undefined) {
      const doneAt = life.at(done.offset, done.hhmm);
      life.do(doneAt, "POST", `/v1/plan-items/${id}/complete`, `done ${title}`, {
        today: life.d(doneAt),
      });
    }
    return id;
  };

  plan(
    "공과금 이체",
    "important",
    -15,
    { offset: -16, hhmm: "21:00" },
    { offset: -15, hhmm: "12:20" },
  );
  plan(
    "도서관 책 반납",
    "todo",
    -13,
    { offset: -14, hhmm: "22:00" },
    { offset: -13, hhmm: "18:40" },
  );
  plan(
    "치과 예약",
    "appointment",
    -7,
    { offset: -18, hhmm: "10:00" },
    { offset: -7, hhmm: "15:30" },
  );
  plan("새 수건 고르기", "todo", -4, { offset: -9, hhmm: "21:00" }, { offset: -4, hhmm: "23:10" });
  plan(
    "주말 장보기 목록 적기",
    "todo",
    -6,
    { offset: -7, hhmm: "22:00" },
    { offset: -6, hhmm: "21:00" },
  );
  plan("가족 안부 전화", "todo", -3, { offset: -4, hhmm: "21:00" }, { offset: -3, hhmm: "19:20" });
  plan("소포 부치기", "todo", -2, { offset: -3, hhmm: "21:30" });
  plan("서류 정리 30분", "todo", 0, { offset: -1, hhmm: "22:30" }, { offset: 0, hhmm: "11:00" });
  plan("책 반납 연장", "todo", 0, { offset: -1, hhmm: "22:31" });
  plan("집 정기 점검 준비", "appointment", 0, { offset: -2, hhmm: "20:00" });
  plan("비상 통장 점검", "important", 2, { offset: -1, hhmm: "22:40" });
  plan("세탁소 맡긴 옷 찾기", "appointment", 3, { offset: -5, hhmm: "09:30" });
  plan("에어컨 필터 청소하기", "todo", 3, { offset: -2, hhmm: "20:10" });
  plan("적금 만기 확인", "important", 5, { offset: -3, hhmm: "21:50" });
  plan("친구 선물 미리 알아보기", "anniversary", 9, { offset: -3, hhmm: "22:20" });

  // a task put off three times: it is the same plan, moved on each time it was not the day
  const first = life.at(-12, "09:00");
  let current = life.id("itm", first);
  life.do(first, "POST", "/v1/plan-items", "plan 집 사진 정리 마무리", {
    id: current,
    title: "집 사진 정리 마무리",
    category: "todo",
    placement: { kind: "date", on: life.day(-12) },
  });
  const hops: ReadonlyArray<{ at: number; to: number }> = [
    { at: life.at(-12, "21:00"), to: -9 },
    { at: life.at(-9, "21:30"), to: -5 },
    { at: life.at(-5, "22:15"), to: 1 },
  ];
  for (const hop of hops) {
    const next = life.id("itm", hop.at);
    life.do(hop.at, "POST", `/v1/plan-items/${current}/move`, `postpone to ${life.day(hop.to)}`, {
      newId: next,
      to: { kind: "date", on: life.day(hop.to) },
      today: life.d(hop.at),
    });
    current = next;
  }

  // a check that comes every month, and the day the fees are paid
  const check = life.at(-20, "09:30");
  const checkDay = Number(life.day(6).slice(8));
  life.do(check, "POST", "/v1/plan-series", "series 정기 점검", {
    id: life.id("ser", check),
    title: "정기 점검",
    category: "appointment",
    rrule: monthlyRrule(checkDay),
    start: life.day(-40),
  });
  const fee = life.at(-20, "09:31");
  life.do(fee, "POST", "/v1/plan-series", "series 관리비 이체 하기", {
    id: life.id("ser", fee),
    title: "관리비 이체 하기",
    category: "fixed",
    rrule: monthlyRrule(25),
    start: life.day(-60),
  });

  // someday: written down, one of them put on a day
  const somedayIds = SOMEDAY.map((title, index) => {
    const at = life.at(-17 + index * 2, "23:20");
    const id = life.id("itm", at);
    life.do(at, "POST", "/v1/plan-items", `someday ${title}`, {
      id,
      title,
      category: "todo",
      placement: { kind: "someday" },
    });
    return id;
  });
  const promote = life.at(-1, "22:50");
  const place = somedayIds[2];
  if (place !== undefined)
    life.do(promote, "POST", `/v1/plan-items/${place}/move`, "promote a someday to a day", {
      newId: life.id("itm", promote),
      to: { kind: "date", on: life.day(4) },
      today: life.d(promote),
    });

  // a feeling of the person's own, then the moods of the days, a line here and there, and the days written about
  const custom = life.at(-19, "08:00");
  const emotion = life.id("emo", custom);
  life.do(custom, "POST", "/v1/emotions", "emotion 보송보송", {
    id: emotion,
    name: "보송보송",
    emoji: "🫧",
    today: life.d(custom),
  });
  const builtin = (n: number): string => DEFAULT_EMOTIONS[n - 1]?.id ?? "";
  for (const [offsetText, n] of Object.entries(MOODS)) {
    const offset = Number(offsetText);
    const at = life.at(offset, "22:40");
    life.do(at, "POST", `/v1/days/${life.day(offset)}/mood`, `mood ${life.day(offset)}`, {
      emotionId: offset === -19 ? emotion : builtin(n),
      today: life.d(at),
    });
  }
  for (const [offsetText, text] of Object.entries(LINES)) {
    const offset = Number(offsetText);
    const at = life.at(offset, "22:45");
    life.do(at, "POST", `/v1/days/${life.day(offset)}/line`, `line ${life.day(offset)}`, {
      text,
      today: life.d(at),
    });
  }
  for (const [offsetText, text] of Object.entries(DIARIES)) {
    const offset = Number(offsetText);
    const at = life.at(offset, "23:30");
    life.do(at, "POST", `/v1/days/${life.day(offset)}/diary`, `diary ${life.day(offset)}`, {
      text,
      today: life.d(at),
    });
  }
};
