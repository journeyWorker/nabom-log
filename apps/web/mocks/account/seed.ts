/** Three tokens for the screens: one in use, one in its last seven days, one past its day. Relative to `today`. */
import { addDays, type LocalDate } from "../../src/shared/lib/dates.ts";
import { uuidv7 } from "../../src/shared/lib/ids.ts";
import type { AccountMock, TokenMockRow } from "./state.ts";

const SEEDED_AT = Date.UTC(2025, 0, 1);
const NOON_UTC = "T12:00:00Z";

export const seedAccount = (today: LocalDate): AccountMock => {
  const d = (offset: number): LocalDate => addDays(today, offset);
  const token = (
    order: number,
    rest: Omit<TokenMockRow, "id" | "createdAt" | "expiresAt"> & {
      readonly created: LocalDate;
      readonly expires: LocalDate;
    },
  ): TokenMockRow => {
    const { created, expires, ...row } = rest;
    return {
      id: `tok_${uuidv7(SEEDED_AT + 1000 + order)}`,
      createdAt: Date.parse(`${created}${NOON_UTC}`),
      expiresAt: Date.parse(`${expires}${NOON_UTC}`),
      ...row,
    };
  };
  return {
    tokens: [
      token(0, {
        name: "노트북",
        mode: "write",
        prefix: "nbm_Qk3vT9aX",
        created: d(-30),
        expires: d(60),
        lastUsedOn: d(-1),
      }),
      token(1, {
        name: "MCP 읽기",
        mode: "read",
        prefix: "nbm_h7LpR2wD",
        created: d(-83),
        expires: d(5),
        lastUsedOn: d(-12),
      }),
      token(2, {
        name: "예전 스크립트",
        mode: "read",
        prefix: "nbm_Zc8mN4sE",
        created: d(-95),
        expires: d(-5),
      }),
    ],
  };
};
