/**
 * A record to judge the screens on: the default emotions and two of the person's own (one of them
 * hidden, and a past day keeps its face), days that hold a mood, a line, a diary, photos, or some of them. Relative to
 * `today`. A seeded photo has no bytes: the mock answers its file with a drawing (`files.ts`).
 */
import { DEFAULT_EMOTIONS, type DayState, type EmotionState, type PhotoState } from "@nabom/domain";
import { addDays } from "../../src/shared/lib/dates.ts";
import { seededUuid } from "../seeded-uuid.ts";
import type { RecordMock } from "./state.ts";

const SEEDED_AT = Date.UTC(2025, 0, 1);

const defaults = (): RecordMock => ({
  emotions: [...DEFAULT_EMOTIONS],
  days: [],
  photos: [],
  uploads: [],
});

export const emptyRecord = defaults;

const own = (n: number, name: string, emoji: string, hidden = false): EmotionState => ({
  id: `emo_${seededUuid(SEEDED_AT + n)}`,
  name,
  emoji,
  order: DEFAULT_EMOTIONS.length + n,
  hidden,
  face: "emoji",
});

const DIARY_QUIET = [
  "비가 와서 하루 종일 집에 있었다.",
  "",
  "창가에 앉아서 커피를 천천히 마셨다. 오랜만에 아무 계획도 없는 오후였고, 밀린 책을 조금 읽었다.",
  "저녁에는 엄마가 보내 준 반찬으로 밥을 먹었다.",
].join("\n");

const DIARY_TIRED = "일이 꼬여서 자꾸 같은 자리를 돌았다. 내일은 순서부터 다시 적어 보기로 했다.";

const DIARY_HOPE = "새 달력을 사 왔다. 스티커를 붙일 칸이 넓어서 마음에 든다.";

const builtinId = (at: number): string => {
  const emotion = DEFAULT_EMOTIONS[at];
  if (emotion === undefined) throw new Error(`there is no default emotion at ${at}`);
  return emotion.id;
};

export const seedRecord = (today: string): RecordMock => {
  const record = defaults();
  const proud = builtinId(0);
  const happy = builtinId(1);
  const calm = builtinId(2);
  const easy = builtinId(3);
  const passion = builtinId(4);
  const flutter = builtinId(5);
  const tired = builtinId(6);
  const upset = builtinId(7);
  const walk = own(1, "산책", "🚶");
  const stuck = own(2, "답답함", "😤", true);
  record.emotions.push(walk, stuck);

  const days: DayState[] = [];
  const photos: PhotoState[] = [];
  const day = (offset: number, rest: Omit<DayState, "day">, photoCount = 0): void => {
    const on = addDays(today, offset);
    if (Object.keys(rest).length > 0) days.push({ day: on, ...rest });
    for (let order = 1; order <= photoCount; order += 1)
      photos.push({
        id: `pho_${seededUuid(SEEDED_AT + 1000 * photos.length + 1)}`,
        day: on,
        order,
      });
  };

  day(0, { mood: easy });
  day(-1, { mood: calm, line: "비 오는 날 커피 한 잔", diary: DIARY_QUIET });
  day(-2, { mood: proud, line: "스트레칭을 오래 했다" }, 2);
  day(-3, { mood: tired });
  day(-4, { mood: happy, line: "엄마랑 긴 통화" }, 3);
  day(-5, { mood: walk.id, line: "한강 산책" });
  day(-6, { mood: stuck.id, line: "일이 꼬인 날", diary: DIARY_TIRED });
  day(-7, { line: "책 반납하고 서점 구경" });
  day(-8, { mood: flutter, diary: DIARY_HOPE });
  day(-9, { mood: passion }, 1);
  day(-10, { mood: upset, line: "버스가 막혀서 한 시간 걸었다" });
  day(-12, {}, 1);

  record.days = days;
  record.photos = photos;
  record.uploads = photos.map((photo) => photo.id);
  return record;
};
