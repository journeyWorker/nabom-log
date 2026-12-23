/** The list of the licences and the text of one, as functions of what the build wrote (`pages/settings/model/notices.ts`). */
import { describe, expect, test } from "vite-plus/test";
import type { Notice } from "~/shared/pwa/notices-file.ts";
import { groupNotices, paragraphsOf } from "~/pages/settings/model/notices.ts";

const notice = (name: string, own: Partial<Notice> = {}): Notice => ({
  name,
  version: "1.0.0",
  license: "MIT",
  source: `https://example.com/${name}`,
  text: "the licence",
  ...own,
});

/** The lines of the list: the name each stands under, and the names it holds. */
const linesOf = (notices: ReadonlyArray<Notice>) =>
  groupNotices(notices).map(({ name, others }) => [name, ...others.map((other) => other.name)]);

describe("app.licenses.03: packages of one source, licence and text are one line, by name", () => {
  const one = { source: "https://example.com/one" };
  test.each<[string, ReadonlyArray<Notice>, ReadonlyArray<ReadonlyArray<string>>]>([
    [
      "the same source, licence and text",
      [notice("react-dom", one), notice("scheduler", one), notice("react", one)],
      [["react", "react-dom", "scheduler"]],
    ],
    [
      "two versions of one package",
      [notice("fflate", { ...one, version: "0.10.0" }), notice("fflate", one)],
      [["fflate", "fflate"]],
    ],
    [
      "a name's @ and its capitals are not looked at",
      [notice("@date-fns/tz"), notice("Gaegu"), notice("fflate"), notice("date-fns")],
      [["date-fns"], ["@date-fns/tz"], ["fflate"], ["Gaegu"]],
    ],
  ])("app.licenses.03: %s", (_what, notices, lines) => {
    expect(linesOf(notices)).toEqual(lines);
  });
});

describe("app.licenses.06: packages that differ in one of the three are lines of their own", () => {
  const same = { source: "https://example.com/one", license: "MIT", text: "the licence" };
  test.each<[string, Partial<Notice>]>([
    ["the source", { source: "https://example.com/two" }],
    ["the licence", { license: "ISC" }],
    ["the text", { text: "the licence of another year" }],
  ])("app.licenses.06: %s", (_what, own) => {
    expect(linesOf([notice("a", same), notice("b", { ...same, ...own })])).toEqual([["a"], ["b"]]);
  });
});

/** A line as long as the files break theirs at. */
const LONG = "Permission is hereby granted, free of charge, to any person";

describe("app.licenses.04: a line the file broke at its width runs on", () => {
  test.each<[string, string, ReadonlyArray<string>]>([
    [
      "a long line takes the next",
      `${LONG}\nobtaining a copy\n\nThe end`,
      [`${LONG} obtaining a copy`, "The end"],
    ],
    ["an indented line, a file of Windows", `  ${LONG}\r\n  obtaining`, [`${LONG} obtaining`]],
    ["a short word and its stop are no list mark", `${LONG}\nit. (More)`, [`${LONG} it. (More)`]],
    [
      "a sentence whose line begins with the word copyright",
      "copyright on the Program, and are irrevocable provided the stated\nconditions are met.",
      ["copyright on the Program, and are irrevocable provided the stated conditions are met."],
    ],
  ])("app.licenses.04: %s", (_what, text, paragraphs) => {
    expect(paragraphsOf(text)).toEqual(paragraphs);
  });
});

describe("app.licenses.07: a line its writer broke stays broken", () => {
  test.each<[string, string]>([
    ["after a short line", "MIT License\nPermission is hereby granted"],
    ["after a rule", `${"-".repeat(59)}\nSIL OPEN FONT LICENSE`],
    [
      "after a copyright",
      "Copyright (c) 2014-2026 The Authors of the Library and Others\nAll rights reserved",
    ],
    ["before a rule", `${LONG}\n=====`],
    ["before a copyright", `${LONG}\nCopyright (C) <year>  <name of author>`],
    ["before (a)", `${LONG}\n(a) the source`],
    ["before 1.", `${LONG}\n1. the source`],
    ["before 1.2.", `${LONG}\n1.2. the source`],
    ["before iv)", `${LONG}\niv) the source`],
    ["before *", `${LONG}\n* the source`],
  ])("app.licenses.07: %s", (_what, text) => {
    expect(paragraphsOf(text)).toEqual([text]);
  });
});
