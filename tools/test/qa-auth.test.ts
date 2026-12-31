import { makeQa } from "@nabom/adapters/qa";
import { expect, test, vi } from "vite-plus/test";
import { startD1 } from "../test-support/d1.ts";

test("account.qa-run.06 — reports the upstream authentication rejection without returning its details", async () => {
  const fixture = await startD1("qa-auth-report", { qa: true });
  try {
    const reportFailure = vi.fn();
    const qa = makeQa(
      {
        db: fixture.db,
        baseURL: "http://localhost:5173",
        secret: "qa-auth-test-secret-0123456789012",
        google: { clientId: "test", clientSecret: "test" },
        trustedOrigins: [],
        mayJoin: () => Promise.resolve(false),
      },
      reportFailure,
      () => Date.UTC(2026, 10, 25, 2, 10),
    );
    const run = "report-auth";
    const headers = new Headers();
    expect(await qa.reserve(run, ["empty"])).toBe(true);
    const joined = await qa.join(run, "empty", headers);
    expect(joined.status).toBe(201);
    expect(
      await fixture.db
        .prepare("SELECT created_at FROM invites WHERE email = ?")
        .bind("qa-empty+report-auth@qa.nabom.test")
        .first(),
    ).toEqual({ created_at: Date.UTC(2026, 10, 25, 2, 10) });
    const cookie = joined.headers
      .getSetCookie()
      .map((line) => line.split(";")[0])
      .join("; ");
    expect((await qa.finish(run, "empty", true, new Headers({ cookie }))).status).toBe(204);
    await fixture.db
      .prepare(
        "UPDATE auth_account SET password = ? WHERE user_id = (SELECT id FROM auth_user WHERE email = ?)",
      )
      .bind("invalid-test-digest", "qa-empty+report-auth@qa.nabom.test")
      .run();
    const result = await qa.login(run, "empty", headers);
    expect(result.status).toBe(502);
    expect(await result.json()).toEqual({ error: "QA_SIGN_IN_FAILED" });
    expect(reportFailure).toHaveBeenCalledExactlyOnceWith({
      operation: "sign-in",
      error: "QA_SIGN_IN_FAILED",
      reason: "auth-response",
      upstreamStatus: 401,
      upstreamCode: "INVALID_EMAIL_OR_PASSWORD",
    });
  } finally {
    await fixture.dispose();
  }
});
