/**
 * The method `name` as `owner` has it now, for a test that puts its own in that place and still needs the first one: to
 * call it with the object it was asked of (`apply`, `call`), or to put it back.
 */
export const methodOf = <Owner extends object, Name extends keyof Owner>(
  owner: Owner,
  name: Name,
): Owner[Name] => owner[name];
