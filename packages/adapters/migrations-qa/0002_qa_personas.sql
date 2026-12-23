-- Dev only. The persona keys changed, so a row of an old key can no longer be signed in to; its run id stays taken.
CREATE TABLE qa_run_personas_next (
    run_id TEXT NOT NULL REFERENCES qa_runs (id),
    persona TEXT NOT NULL CHECK (persona IN ('user-a', 'user-b', 'empty')),
    state TEXT NOT NULL DEFAULT 'selected' CHECK (state IN ('selected', 'joining', 'joined', 'ready', 'failed')),
    user_id TEXT REFERENCES auth_user (id),
    seed_session_id TEXT,
    PRIMARY KEY (run_id, persona)
);
--> statement-breakpoint
INSERT INTO qa_run_personas_next SELECT * FROM qa_run_personas WHERE persona IN ('user-a', 'user-b', 'empty');
--> statement-breakpoint
DROP TABLE qa_run_personas;
--> statement-breakpoint
ALTER TABLE qa_run_personas_next RENAME TO qa_run_personas;
