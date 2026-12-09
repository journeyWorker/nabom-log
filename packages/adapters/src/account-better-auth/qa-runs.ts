type State = "selected" | "joining" | "joined" | "ready" | "failed";

/** All writes stay in the dev D1. Reservations survive even when no account could be made. */
export const qaRuns = (db: D1Database) => {
  // One lookup: no run is undefined; an existing run that did not select the persona has a null state.
  const stateOf = async (runId: string, persona: string): Promise<State | null | undefined> =>
    (
      await db
        .prepare(
          "SELECT p.state FROM qa_runs AS r LEFT JOIN qa_run_personas AS p ON p.run_id = r.id AND p.persona = ? WHERE r.id = ?",
        )
        .bind(persona, runId)
        .first<{ state: State | null }>()
    )?.state;

  return {
    stateOf,
    reserve: async (runId: string, personas: ReadonlyArray<string>): Promise<boolean> => {
      // The second statement selects only if the first inserted this run. D1 runs the batch as one transaction.
      const [reserved] = await db.batch([
        db.prepare("INSERT INTO qa_runs (id) VALUES (?) ON CONFLICT (id) DO NOTHING").bind(runId),
        db
          .prepare(
            "INSERT INTO qa_run_personas (run_id, persona) SELECT ?, value FROM json_each(?) WHERE changes() = 1",
          )
          .bind(runId, JSON.stringify(personas)),
      ]);
      return reserved?.meta.changes === 1;
    },
    claim: async (runId: string, persona: string): Promise<boolean> => {
      const result = await db
        .prepare(
          "UPDATE qa_run_personas SET state = 'joining' WHERE run_id = ? AND persona = ? AND state = 'selected'",
        )
        .bind(runId, persona)
        .run();
      return result.meta.changes === 1;
    },
    joined: async (
      runId: string,
      persona: string,
      userId: string,
      sessionId: string,
    ): Promise<void> => {
      await db
        .prepare(
          "UPDATE qa_run_personas SET state = 'joined', user_id = ?, seed_session_id = ? WHERE run_id = ? AND persona = ?",
        )
        .bind(userId, sessionId, runId, persona)
        .run();
    },
    joinFailed: async (runId: string, persona: string): Promise<void> => {
      await db
        .prepare(
          "UPDATE qa_run_personas SET state = 'failed' WHERE run_id = ? AND persona = ? AND state = 'joining'",
        )
        .bind(runId, persona)
        .run();
    },
    finish: async (runId: string, persona: string, sessionId: string, ready: boolean) => {
      const result = await db
        .prepare(
          "UPDATE qa_run_personas SET state = ?, seed_session_id = NULL WHERE run_id = ? AND persona = ? AND state = 'joined' AND seed_session_id = ?",
        )
        .bind(ready ? "ready" : "failed", runId, persona, sessionId)
        .run();
      return result.meta.changes === 1;
    },
    hasOperator: async (email: string): Promise<boolean> =>
      (await db
        .prepare(
          "SELECT 1 FROM qa_run_personas AS p JOIN auth_user AS u ON u.id = p.user_id WHERE p.persona = 'journey' AND u.email = ?",
        )
        .bind(email)
        .first()) !== null,
  };
};
