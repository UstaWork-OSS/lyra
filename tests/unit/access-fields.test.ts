import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { accessProblems, MIN_PASSWORD, readAccessForm, type AccessValues } from '@/app/signin/access-fields';

function person(password: string, name = 'Deniz', email = 'deniz@studio.example'): AccessValues {
  return { name, email, password };
}

describe('readAccessForm', () => {
  it('trims the name and email but never the password', () => {
    const typed = ` ${randomUUID()} `;
    const data = new FormData();
    for (const [field, value] of Object.entries(person(typed, ' Deniz ', ' deniz@studio.example '))) data.set(field, value);
    expect(readAccessForm(data)).toEqual(person(typed));
  });
});

describe('accessProblems', () => {
  it('finds nothing wrong with a complete form', () => {
    expect(accessProblems(person(randomUUID()), ['name', 'email', 'password'], true)).toEqual({});
  });

  it('names empty and malformed fields, only among those asked', () => {
    const found = accessProblems(person('', '', 'deniz'), ['email', 'password'], false);
    expect(Object.keys(found)).toEqual(['email', 'password']);
    expect(Object.values(found)).toEqual(['invalid', 'required']);
  });

  it('asks a new password for ten characters, counted as people see them', () => {
    const short = person('😀'.repeat(MIN_PASSWORD - 1));
    expect(Object.values(accessProblems(short, ['password'], true))).toEqual(['too_short']);
    expect(accessProblems(short, ['password'], false)).toEqual({});
  });
});
