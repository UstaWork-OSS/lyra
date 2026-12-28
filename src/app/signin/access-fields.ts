export type Problem = 'required' | 'invalid' | 'too_short';
export type AccessValues = { name: string; email: string; password: string };

export const MIN_PASSWORD = 10;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** What the form holds. A password is kept exactly as it was typed. */
export function readAccessForm(data: FormData): AccessValues {
  const text = (name: string) => {
    const value = data.get(name);
    return typeof value === 'string' ? value : '';
  };
  return { name: text('name').trim(), email: text('email').trim(), password: text('password') };
}

/** The problems of the asked fields, in their order. The server checks again. */
export function accessProblems(
  values: AccessValues,
  asked: readonly (keyof AccessValues)[],
  newPassword: boolean,
): Partial<Record<keyof AccessValues, Problem>> {
  const problems: Partial<Record<keyof AccessValues, Problem>> = {};
  for (const name of asked) {
    const value = values[name];
    if (value === '') problems[name] = 'required';
    else if (name === 'email' && !EMAIL.test(value)) problems[name] = 'invalid';
    else if (name === 'password' && newPassword && [...value].length < MIN_PASSWORD) problems[name] = 'too_short';
  }
  return problems;
}
