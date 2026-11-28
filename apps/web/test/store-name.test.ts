import { describe, expect, test } from "vite-plus/test";
import { storeNameOf } from "~/shared/outbox/db.ts";

describe("app.logout.07: the name of a person's store", () => {
  test("app.logout.07: an id of letters and digits, or of the mock's kind, is in the name as it is", () => {
    // better-auth makes the ids of the server: 32 letters and digits, not `usr_…`
    expect(storeNameOf("k3Jd9sLq0Zx2VbN7mQw4RtYu1PaHfGeC")).toBe(
      "nabom:k3Jd9sLq0Zx2VbN7mQw4RtYu1PaHfGeC",
    );
    expect(storeNameOf("usr_seed001")).toBe("nabom:usr_seed001");
  });

  test("app.logout.07: no two ids make one name, whatever characters they hold", () => {
    const ids = [
      "usr_a",
      "usr_a:b",
      "usr_a%3Ab",
      "usr_a/b",
      "usr_a b",
      "../nabom",
      "nabom",
      "또뚱이",
      "A",
      "a",
    ];
    const names = ids.map(storeNameOf);
    expect(new Set(names).size).toBe(ids.length);
    // and none of them is the old single database's name, which is cleared out on its own
    expect(names).not.toContain("nabom");
  });

  test("app.logout.07: an id with nothing in it gets no name, so no store is ever made for nobody", () => {
    expect(() => storeNameOf("")).toThrow();
  });
});
