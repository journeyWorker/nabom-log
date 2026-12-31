// @vitest-environment jsdom
/**
 * The shared parts that avara-redesign stage 1 put on Radix and Avara items (F2, F3, F4), asked of what a person sees
 * and does: the soft keyboard under a sheet, the toasts, the time picker by the keyboard and a wait on a button. The
 * finger, the focus held in a layer and reduced motion are asked of a real browser (`overlays-browser.test.ts`).
 */
import "./support/dom-env.ts";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import {
  BottomSheet,
  Button,
  DrawerTitle,
  showToast,
  TextField,
  TimePicker,
  TimePickerSheet,
  Toasts,
} from "~/shared/ui/index.ts";

/** The window's own `visualViewport`, put back after each test: `keyboardOf` stands another in its place. */
const OWN_VIEWPORT = Object.getOwnPropertyDescriptor(window, "visualViewport");

afterEach(() => {
  cleanup();
  if (OWN_VIEWPORT === undefined) Reflect.deleteProperty(window, "visualViewport");
  else Object.defineProperty(window, "visualViewport", OWN_VIEWPORT);
});

/** The VisualViewport of a phone whose soft keyboard covers `keyboard` px of the window's foot. */
const keyboardOf = (keyboard: number) => {
  const viewport = Object.assign(new EventTarget(), {
    height: window.innerHeight - keyboard,
    offsetTop: 0,
  });
  Object.defineProperty(window, "visualViewport", { configurable: true, value: viewport });
  return {
    to: (next: number): void => {
      viewport.height = window.innerHeight - next;
      viewport.dispatchEvent(new Event("resize"));
    },
  };
};

describe("app.design.64: a sheet stands on the soft keyboard", () => {
  test("app.design.64: with the keyboard up over 300px the sheet is lifted by 300px and is at most 90% of what is left; down again, it is on the foot", () => {
    const keyboard = keyboardOf(0);
    render(
      <BottomSheet open onOpenChange={() => undefined}>
        <DrawerTitle>메모</DrawerTitle>
        <TextField label="메모" value="" onValueChange={() => undefined} />
      </BottomSheet>,
    );
    const sheet = screen.getByRole("dialog", { name: "메모" });
    const frame = sheet.parentElement as HTMLElement;
    expect(frame.style.getPropertyValue("--sheet-keyboard-inset")).toBe("0px");
    act(() => keyboard.to(300));
    expect(frame.style.getPropertyValue("--sheet-keyboard-inset")).toBe("300px");
    // the lift is the `translate` property, by the inset; the height is what is left above the keyboard
    expect(sheet.className).toContain("translate-y-[calc(var(--sheet-keyboard-inset)*-1)]");
    expect(sheet.style.maxHeight).toBe("calc((100% - var(--sheet-keyboard-inset)) * 0.9)");
    act(() => keyboard.to(0));
    expect(frame.style.getPropertyValue("--sheet-keyboard-inset")).toBe("0px");
  });
});

describe("app.design.66: toasts do not pile up", () => {
  test("app.design.66: three toasts in a row show two, one above the other, each read as a status", () => {
    render(<Toasts />);
    act(() => {
      showToast({ message: "하나" });
      showToast({ message: "둘" });
      showToast({ message: "셋" });
    });
    const shown = screen.getAllByRole("status");
    expect(shown.map((toast) => toast.textContent)).toEqual(["셋", "둘"]);
    // the region is a live region, which a modal layer leaves to the reader
    expect(shown[0]?.closest("[aria-live=polite]")).not.toBeNull();
  });

  test("app.design.66: after the undo of a toast is pressed, the toast after it leaves by itself, and one that stood beside it too", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    try {
      render(<Toasts />);
      const undone = vi.fn();
      act(() => {
        showToast({ message: "곁에 있던 것" });
        showToast({ message: "해냈어요", action: { label: "되돌리기", onClick: undone } });
      });
      // a press gives the button the focus, as a finger does
      const undo = screen.getByRole("button", { name: "되돌리기" });
      act(() => undo.focus());
      fireEvent.click(undo);
      expect(undone).toHaveBeenCalledOnce();

      act(() => showToast({ message: "다시 해냈어요" }));
      expect(screen.getByText("다시 해냈어요")).toBeTruthy();
      act(() => void vi.advanceTimersByTime(6000));
    } finally {
      vi.useRealTimers();
    }
    await waitFor(() => expect(screen.queryAllByRole("status")).toEqual([]));
  });
});

function Clock() {
  const [time, setTime] = useState("09:00");
  return (
    <>
      <TimePicker value={time} onChange={setTime} />
      <p data-testid="time">{time}</p>
    </>
  );
}

describe("app.design.67: the time picker is chosen with the keyboard alone and read by a reader", () => {
  test("app.design.67: Tab reaches 오전·오후, 시 and 분; ArrowDown on 시 makes 9:00 10:00, and each column reads its chosen line", async () => {
    const user = userEvent.setup();
    render(<Clock />);
    const hours = screen.getByRole("listbox", { name: m.time_hour() });
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("listbox", { name: m.time_meridiem() }));
    await user.tab();
    expect(document.activeElement).toBe(hours);
    await user.keyboard("{ArrowDown}");
    expect(screen.getByTestId("time").textContent).toBe("10:00");
    const chosen = within(hours).getByRole("option", { selected: true });
    expect(chosen.textContent).toBe("10");
    expect(hours.getAttribute("aria-activedescendant")).toBe(chosen.id);
    await user.keyboard("{End}");
    expect(screen.getByTestId("time").textContent).toBe("00:00");
    await user.tab();
    await user.keyboard("{ArrowDown}");
    expect(screen.getByTestId("time").textContent).toBe("00:05");
  });

  test("app.design.67: a press on a line chooses it, as the finger does", () => {
    render(<Clock />);
    const half = screen.getByRole("listbox", { name: m.time_meridiem() });
    fireEvent.click(within(half).getByRole("option", { name: m.time_pm() }));
    expect(screen.getByTestId("time").textContent).toBe("21:00");
  });

  test("app.design.67: the time sheet opens on 시 and is read as its title and the time it holds (시작, 오전 10시), and the lines are read only inside their columns", async () => {
    const user = userEvent.setup();
    render(
      <TimePickerSheet
        open
        onOpenChange={() => undefined}
        title="시작"
        value="10:00"
        onDone={() => undefined}
      />,
    );
    const said = (hour: number, minute: number): string =>
      minute === 0
        ? m.time_spoken_hour({ meridiem: m.time_am(), hour })
        : m.time_spoken({ meridiem: m.time_am(), hour, minute });
    // the sheet's name is its title alone, and what it says after it is the time, not the numbers of the columns
    const sheet = screen.getByRole("dialog", { name: "시작", description: said(10, 0) });
    const hours = within(sheet).getByRole("listbox", { name: m.time_hour() });
    await waitFor(() => expect(document.activeElement).toBe(hours));
    const chosen = within(hours).getByRole("option", { selected: true });
    expect(chosen.textContent).toBe("10");
    expect(hours.getAttribute("aria-activedescendant")).toBe(chosen.id);
    for (const option of within(sheet).getAllByRole("option"))
      expect(option.parentElement?.getAttribute("role")).toBe("listbox");
    // the time it says is the time being chosen
    await user.keyboard("{ArrowDown}{Tab}{ArrowDown}");
    expect(screen.getByRole("dialog", { name: "시작", description: said(11, 5) })).toBe(sheet);
  });
});

test("app.day.38: while 시 is rolled the line passing the middle is bold at the next frame, before the roll stops; the time is taken when it stops", () => {
  vi.useFakeTimers();
  try {
    render(<Clock />);
    const hours = screen.getByRole("listbox", { name: m.time_hour() });
    const line = (label: string): HTMLElement => within(hours).getByRole("option", { name: label });
    // the line of 11 is in the middle, two lines under 9 (a line is 44px)
    hours.scrollTop = 10 * 44;
    fireEvent.scroll(hours);
    act(() => {
      vi.advanceTimersByTime(16);
    });
    expect(line("11").className).toContain("font-bold");
    expect(line("9").className).not.toContain("font-bold");
    expect(screen.getByTestId("time").textContent).toBe("09:00");
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(screen.getByTestId("time").textContent).toBe("11:00");
    expect(line("11").getAttribute("aria-selected")).toBe("true");
  } finally {
    vi.useRealTimers();
  }
});

function Waiting({ onSend }: { readonly onSend: () => void }) {
  const [pending, setPending] = useState(false);
  return (
    <Button
      size="primary"
      pending={pending}
      onClick={() => {
        setPending(true);
        onSend();
      }}
    >
      {m.common_save()}
    </Button>
  );
}

describe("app.design.68: a button that waits keeps its focus and takes no second press", () => {
  test("app.design.68: 저장 pressed from the keyboard goes faint and busy, keeps the focus, and Enter again sends nothing more", async () => {
    const user = userEvent.setup();
    let sent = 0;
    render(<Waiting onSend={() => (sent += 1)} />);
    const save = screen.getByRole("button", { name: m.common_save() });
    save.focus();
    await user.keyboard("{Enter}");
    expect(sent).toBe(1);
    expect(save.getAttribute("aria-disabled")).toBe("true");
    expect(save.getAttribute("aria-busy")).toBe("true");
    expect(save.hasAttribute("disabled")).toBe(false);
    expect(document.activeElement).toBe(save);
    await user.keyboard("{Enter}");
    fireEvent.click(save);
    expect(sent).toBe(1);
    expect(document.activeElement).toBe(save);
  });
});
