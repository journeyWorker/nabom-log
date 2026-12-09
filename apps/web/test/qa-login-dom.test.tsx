// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vite-plus/test";
import { LoginPage } from "~/pages/login/index.ts";
import { m } from "~/shared/i18n/index.ts";

vi.hoisted(() => vi.stubEnv("VITE_QA_LOGIN", "1"));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, "", "/");
});

test("account.qa-run.03 — an opening address prefills the dev login without submitting", () => {
  window.history.replaceState(null, "", "/login?run=MiXeD-1");
  const fetch = vi.spyOn(globalThis, "fetch");
  render(<LoginPage reason="signed-out" />);
  expect(screen.getByRole("textbox", { name: "run id" })).toHaveProperty("value", "mixed-1");
  expect(screen.getByRole("button", { name: m.qa_ttottungi() })).toHaveProperty("disabled", false);
  expect(fetch).not.toHaveBeenCalled();
});

test.each([
  [404, "QA_PERSONA_NOT_FOUND", "시드한 계정이 없어요. run id를 확인해 주세요."],
  [409, "QA_PERSONA_NOT_READY", "시드가 끝나지 않았어요. 완료 후 다시 눌러 주세요."],
  [404, "QA_PERSONA_NOT_SELECTED", "고르지 않은 계정이에요. 다른 계정을 골라 주세요."],
  [409, "QA_PERSONA_FAILED", "시드를 마치지 못했어요. 새 run id로 시작해 주세요."],
] as const)(
  "account.qa-run.04 — %i %s shows its own guidance without clearing the field",
  async (status, code, message) => {
    const response = Promise.withResolvers<Response>();
    const fetch = vi.spyOn(globalThis, "fetch").mockReturnValue(response.promise);
    render(<LoginPage reason="signed-out" />);
    const input = screen.getByRole("textbox", { name: "run id" });
    const button = screen.getByRole("button", { name: m.qa_ttottungi() });
    expect(button).toHaveProperty("disabled", true);
    expect(screen.getByText(m.qa_run_required())).toBeTruthy();
    fireEvent.change(input, { target: { value: "not-ready" } });
    fireEvent.click(button);
    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        "/api/qa/login",
        expect.objectContaining({
          body: JSON.stringify({ runId: "not-ready", persona: "ttottungi" }),
        }),
      ),
    );
    expect(screen.getByRole("button", { name: m.qa_journey() })).toHaveProperty("disabled", true);
    response.resolve(Response.json({ error: code }, { status }));
    await screen.findByText(message);
    expect(button).toHaveProperty("disabled", false);
    expect(input).toHaveProperty("value", "not-ready");
  },
);
