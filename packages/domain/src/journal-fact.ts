/** A journal row of any module as the store has it: what is needed to read the event back. */
export interface JournalFact {
  readonly type: string;
  readonly subjectKind: string;
  readonly subjectId: string;
  readonly occurredAt: string | undefined;
  readonly cause: string | undefined;
  readonly payload: string;
}
