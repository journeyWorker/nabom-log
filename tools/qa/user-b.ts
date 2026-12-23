/** 사용자 B: the operator, ten days of a person who writes fewer days down than 사용자 A does. */
import { DEFAULT_EMOTIONS } from "@nabom/domain";
import { Life } from "./script.ts";

export const userB = (life: Life): void => {
  const FIRST = -10;
  const routines = [
    { name: "운동", color: "green", days: [1, 3, 5], keeps: 0.8, when: "19:30" },
    { name: "영어 공부", color: "blue", days: [1, 2, 3, 4, 5], keeps: 0.85, when: "17:50" },
  ] as const;
  const made = routines.map((routine, index) => {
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
  for (let offset = FIRST + 1; offset <= 0; offset += 1) {
    const weekday = life.weekday(offset);
    made.forEach((routine, index) => {
      if (
        !routine.days.some((day) => day === weekday) ||
        life.roll(offset + 700, index) >= routine.keeps
      )
        return;
      const at = life.at(offset, routine.when);
      life.do(at, "POST", "/v1/stickers", `sticker ${routine.name} ${life.day(offset)}`, {
        id: life.id("stk", at),
        routineId: routine.id,
        on: life.day(offset),
        today: life.d(at),
      });
    });
  }

  const plan = (
    title: string,
    category: "todo" | "appointment" | "anniversary" | "important" | "fixed",
    on: number,
    wrote: number,
    done?: number,
  ): void => {
    const wroteAt = life.at(wrote, "20:00");
    const id = life.id("itm", wroteAt);
    life.do(wroteAt, "POST", "/v1/plan-items", `plan ${title}`, {
      id,
      title,
      category,
      placement: { kind: "date", on: life.day(on) },
    });
    if (done !== undefined) {
      const doneAt = life.at(done, "18:10");
      life.do(doneAt, "POST", `/v1/plan-items/${id}/complete`, `done ${title}`, {
        today: life.d(doneAt),
      });
    }
  };
  plan("분리 수거", "appointment", -7, -9, -7);
  plan("우편 확인", "important", -4, -6, -4);
  plan("책상 서랍장 정리", "todo", -2, -3, -2);
  plan("가족 기념일 꽃 주문하기", "anniversary", 10, -2);
  plan("분리 수거", "appointment", 0, -7, 0);
  plan("장 보기", "todo", 1, -1);
  plan("치과 정기 검진", "appointment", 6, -4);

  const someday = life.at(-5, "23:00");
  life.do(someday, "POST", "/v1/plan-items", "someday 새 노트북 알아보기", {
    id: life.id("itm", someday),
    title: "새 노트북 알아보기",
    category: "todo",
    placement: { kind: "someday" },
  });

  const builtin = (n: number): string => DEFAULT_EMOTIONS[n - 1]?.id ?? "";
  [
    [-8, 1],
    [-6, 3],
    [-4, 5],
    [-3, 7],
    [-1, 2],
  ].forEach(([offset = 0, n = 1]) => {
    const at = life.at(offset, "23:00");
    life.do(at, "POST", `/v1/days/${life.day(offset)}/mood`, `mood ${life.day(offset)}`, {
      emotionId: builtin(n),
      today: life.d(at),
    });
  });
  const diary = life.at(-4, "23:20");
  life.do(diary, "POST", `/v1/days/${life.day(-4)}/diary`, "diary", {
    text: "빨래가 한 번에 말랐다. 이런 날일수록 창문을 한 번 더 연다.\n저녁을 먹고 동네를 천천히 걸으니 하루 동안 뭉친 어깨가 좀 풀린다. 좋다.",
    today: life.d(diary),
  });
};
