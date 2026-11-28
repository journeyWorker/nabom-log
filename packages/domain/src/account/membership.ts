/** The emails an operator list names, lower-cased: `OPERATOR_EMAILS` is a comma list. */
export const operatorEmailsOf = (list: string): ReadonlyArray<string> =>
  list
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter((email) => email !== "");

export const normalizeEmail = (email: string): string => email.trim().toLowerCase();

/** An operator is a verified email on the operator list. An unverified one is a person like any other. */
export const isOperator = (
  email: string,
  verified: boolean,
  operators: ReadonlyArray<string>,
): boolean => verified && operators.includes(normalizeEmail(email));

/**
 * Who may be a person of the app. At sign-up: a verified email that is invited or an operator's. On every request: an
 * invite (or an operator email) that is still there. A cancelled invite is the end of it on the next request.
 */
export const mayJoin = (input: {
  readonly verified: boolean;
  readonly invited: boolean;
  readonly operator: boolean;
}): boolean => input.verified && (input.invited || input.operator);

export const mayStay = (input: {
  readonly invited: boolean;
  readonly operator: boolean;
}): boolean => input.invited || input.operator;
