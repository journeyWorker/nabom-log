/**
 * What the design scenarios (`app.design.*`) read of the app's screens: the list of screens a person can be on, how each
 * is opened (`openApp` at its address), and the questions asked of what is on the screen then: whether its head is a
 * fixed, square, flat bar, and which buttons it fills with the brand's green. A question is a function of an element, so
 * a test can ask it of markup it made wrong on purpose and see that it is caught.
 */
import { expect } from "vite-plus/test";
import { mockState, openApp, serverIs, waitFor } from "./dom.tsx";
import { todayOf } from "~/shared/lib/dates.ts";

export interface DesignScreen {
  /** What a reader of the scenario calls it. */
  readonly name: string;
  /** The address, with the plan the screen needs taken from the seed. */
  readonly path: () => string;
  /** The first screen of a tab has the large title at the left; an entered one has the way back and the name. */
  readonly head: "tab" | "entered";
}

const planTitled = (title: string) => {
  const found = mockState().items.find((item) => item.title === title);
  if (found === undefined) throw new Error(`the seed has no plan ${title}`);
  return found;
};

const firstOf = <Row,>(rows: ReadonlyArray<Row>, what: string): Row => {
  const [first] = rows;
  if (first === undefined) throw new Error(`the seed has no ${what}`);
  return first;
};
/** Every screen a person can be on with the seeded account, in the order the brief names them. */
export const SCREENS: ReadonlyArray<DesignScreen> = [
  { name: "month", path: () => "/calendar", head: "tab" },
  { name: "day", path: () => `/day/${todayOf()}`, head: "tab" },
  { name: "add a plan", path: () => `/day/${todayOf()}/new`, head: "entered" },
  {
    name: "a plan's detail",
    path: () => `/day/${todayOf()}/items/${planTitled("방 정리").id}`,
    head: "entered",
  },
  { name: "someday", path: () => "/someday", head: "tab" },
  {
    name: "a someday plan",
    path: () =>
      `/someday/${
        firstOf(
          mockState().items.filter((item) => item.placement.kind === "someday"),
          "plan on the someday list",
        ).id
      }`,
    head: "entered",
  },
  { name: "growth", path: () => "/growth", head: "tab" },
  { name: "album", path: () => "/album", head: "tab" },
  { name: "routines", path: () => "/routines", head: "entered" },
  { name: "a new routine", path: () => "/routines/new", head: "entered" },
  {
    name: "a routine",
    path: () => `/routines/${firstOf(mockState().routine.routines, "routine").id}`,
    head: "entered",
  },
  { name: "rests", path: () => "/routines/rest", head: "entered" },
  { name: "moods", path: () => "/moods", head: "entered" },
  { name: "settings", path: () => "/settings", head: "entered" },
  { name: "access keys", path: () => "/settings/tokens", head: "entered" },
  { name: "a new access key", path: () => "/settings/tokens/new", head: "entered" },
  { name: "export", path: () => "/settings/export", head: "entered" },
  { name: "import", path: () => "/settings/import", head: "entered" },
  { name: "invites", path: () => "/invites", head: "entered" },
  { name: "rejected", path: () => "/rejected", head: "entered" },
  { name: "feedback", path: () => "/feedback", head: "entered" },
  { name: "feedback sent", path: () => "/feedback-sent", head: "entered" },
];

/** Opens a screen as a launch of the app and waits until its head is drawn. */
export const openScreen = async (path: string): Promise<void> => {
  await openApp(path);
  await waitFor(() => expect(document.querySelector("[data-slot=app-bar]")).not.toBeNull());
};

/** Opens the login screen of a signed-out device (the one screen with no head of the app: it is the door). */
export const openSignedOut = async (): Promise<void> => {
  serverIs({ scenario: "signed-out" });
  await openApp("/login");
};

const classesOf = (element: Element): ReadonlyArray<string> =>
  (element.getAttribute("class") ?? "").split(/\s+/).filter((name) => name !== "");

/** What is wrong with the heads under `root` (an empty list: every head is a fixed, square, flat bar with a title in the device's face). */
export const headProblems = (root: ParentNode): ReadonlyArray<string> => {
  const heads = [...root.querySelectorAll("[data-slot=app-bar]")];
  if (heads.length === 0) return ["there is no head"];
  return heads.flatMap((head) => {
    const own = classesOf(head);
    const everything = [head, ...head.querySelectorAll("*")].flatMap(classesOf);
    const problems: Array<string> = [];
    // the classes are written together, not merged: a later `relative` or `rounded-lg` beside `sticky` and `rounded-none` is a head that is not
    const placed = own.some((name) => /^(relative|absolute|static)$/.test(name));
    if (!(own.includes("sticky") || own.includes("fixed")) || placed)
      problems.push("the head is not fixed");
    if (!own.includes("top-0")) problems.push("the head is not at top-0");
    if (
      !own.includes("rounded-none") ||
      own.some((name) => /^(?:[\w-]+:)*rounded(?!-none)/.test(name))
    )
      problems.push("the head's corners are not square");
    const tilt = everything.find((name) => /(^|:)-?(rotate|skew)-/.test(name));
    if (tilt !== undefined) problems.push(`the head is tilted (${tilt})`);
    const tape = everything.find((name) =>
      /tape|paper-grain|grain|highlight|decoration|underline/.test(name),
    );
    if (tape !== undefined) problems.push(`the head has a tape, a grain or an underline (${tape})`);
    const title = head.querySelector("h1");
    if (title === null) problems.push("the head has no title of level one");
    else if (classesOf(title).includes("font-hand")) problems.push("the title is in the hand font");
    return problems;
  });
};

/** A button, a link or a `role=button` that nobody has hidden: what a person can press now. */
const pressed = (root: ParentNode): ReadonlyArray<Element> =>
  [...root.querySelectorAll("button, a, [role=button]")].filter(
    (element) => element.closest("[aria-hidden=true], [inert]") === null,
  );

/** The buttons a person can press that are filled with the brand's green (`bg-primary` itself, not a state of it or a share of it). */
export const filledGreen = (root: ParentNode): ReadonlyArray<string> =>
  pressed(root)
    .filter((element) => classesOf(element).includes("bg-primary"))
    .map(
      (element) => element.textContent?.trim() || element.getAttribute("aria-label") || "(unnamed)",
    );
