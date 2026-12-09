// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vite-plus/test";
import { QaLogin } from "~/pages/login/ui/qa-login.tsx";
import { m } from "~/shared/i18n/index.ts";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, "", "/");
});

test("account.qa-run.03 — an opening address prefills the dev login without submitting", () => {
  window.history.replaceState(null, "", "/login?run=MiXeD-1");
  const fetch = vi.spyOn(globalThis, "fetch");
  render(<QaLogin redirect={undefined} />);
  expect(screen.getByRole("textbox", { name: "run id" })).toHaveProperty("value", "mixed-1");
  expect(screen.getByRole("button", { name: m.qa_ttottungi() })).toHaveProperty("disabled", false);
  expect(fetch).not.toHaveBeenCalled();
});

test("account.qa-run.04 — empty and pending buttons cannot submit and a rejected id stays in the field", async () => {
  const response = Promise.withResolvers<Response>();
  const fetch = vi.spyOn(globalThis, "fetch").mockReturnValue(response.promise);
  render(<QaLogin redirect={undefined} />);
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
  response.resolve(new Response(null, { status: 409 }));
  await screen.findByText(m.qa_not_ready());
  expect(button).toHaveProperty("disabled", false);
  expect(input).toHaveProperty("value", "not-ready");
});
