CREATE TABLE qa_runs (
    id TEXT PRIMARY KEY NOT NULL
);
--> statement-breakpoint
CREATE TABLE qa_run_personas (
    run_id TEXT NOT NULL REFERENCES qa_runs (id),
    persona TEXT NOT NULL CHECK (persona IN ('ttottungi', 'journey', 'empty')),
    state TEXT NOT NULL DEFAULT 'selected' CHECK (state IN ('selected', 'joining', 'joined', 'ready', 'failed')),
    user_id TEXT REFERENCES auth_user (id),
    seed_session_id TEXT,
    PRIMARY KEY (run_id, persona)
);
