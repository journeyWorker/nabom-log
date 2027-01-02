/**
 * Three tokens for the screens: one in use, one in its last seven days, one past its day. Three logins: this browser, an
 * Android phone, and a Mac signed in more than a year ago. Relative to `today`.
 */
import { addDays, type LocalDate } from "../../src/shared/lib/dates.ts";
import { seededUuid } from "../seeded-uuid.ts";
import { CURRENT_LOGIN, type AccountMock, type LoginMockRow, type TokenMockRow } from "./state.ts";

const SEEDED_AT = Date.UTC(2025, 0, 1);
const NOON_UTC = "T12:00:00Z";
const ANDROID_PHONE =
  "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36";
const MAC =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";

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
      id: `tok_${seededUuid(SEEDED_AT + 1000 + order)}`,
      createdAt: Date.parse(`${created}${NOON_UTC}`),
      expiresAt: Date.parse(`${expires}${NOON_UTC}`),
      ...row,
    };
  };
  const noon = (offset: number): number => Date.parse(`${d(offset)}${NOON_UTC}`);
  const login = (
    id: string,
    userAgent: string,
    created: number,
    lastUsed: number,
  ): LoginMockRow => ({
    id,
    userAgent,
    createdAt: noon(created),
    lastUsedAt: noon(lastUsed),
  });
  return {
    logins: [
      login(CURRENT_LOGIN, navigator.userAgent, -3, 0),
      login("mockLoginOfAPhone", ANDROID_PHONE, -34, -12),
      login("mockLoginOfAMac", MAC, -400, -20),
    ],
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
