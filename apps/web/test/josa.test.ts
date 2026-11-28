import { describe, expect, test } from "vite-plus/test";
import { eul, euro } from "~/shared/lib/josa.ts";

describe("particles follow the sound", () => {
  test("a date is read as a Korean number: 11/26 takes 으로, 11/25 takes 로", () => {
    expect(euro("11/26")).toBe("으로");
    expect(euro("11/30")).toBe("으로");
    expect(euro("11/25")).toBe("로");
    expect(euro("11/27")).toBe("로");
    expect(euro("11/28")).toBe("로");
  });

  test("a word ending in ㄹ takes 로, another final consonant takes 으로", () => {
    expect(euro("서울")).toBe("로");
    expect(euro("집")).toBe("으로");
    expect(euro("언젠가")).toBe("로");
  });

  test("을/를 by the final consonant", () => {
    expect(eul("방 정리")).toBe("를");
    expect(eul("책 읽기")).toBe("를");
    expect(eul("은행 다녀오기")).toBe("를");
    expect(eul("필라테스")).toBe("를");
    expect(eul("월세 이체")).toBe("를");
    expect(eul("약속")).toBe("을");
  });
});
