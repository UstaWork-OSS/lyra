import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { trustedProxyHops } from '@/lib/env';
import { appKey, assertAppSecret, MIN_APP_SECRET_LENGTH } from '@/lib/secret';

/** A secret of this many characters, new each time. */
const secretOf = (length: number): string => randomBytes(length).toString('hex').slice(0, length);
const newEnv = () => ({ APP_SECRET: secretOf(48) });

function messageOf(work: () => unknown): string {
  try {
    work();
  } catch (error) {
    return (error as Error).message;
  }
  throw new Error('expected a refusal');
}

describe('the application secret', () => {
  it('is refused when it is missing or blank', () => {
    for (const env of [{}, { APP_SECRET: '' }, { APP_SECRET: ' '.repeat(MIN_APP_SECRET_LENGTH) }]) {
      expect(() => assertAppSecret(env)).toThrow('Missing required environment value: APP_SECRET');
      expect(() => appKey('vault', 32, env)).toThrow('Missing required environment value: APP_SECRET');
    }
  });

  it('is refused when it is short, without being echoed', () => {
    const short = secretOf(MIN_APP_SECRET_LENGTH - 1);
    const env = { APP_SECRET: short };
    for (const work of [() => assertAppSecret(env), () => appKey('vault', 32, env)]) {
      const message = messageOf(work);
      expect(message).toContain(`at least ${MIN_APP_SECRET_LENGTH} characters`);
      expect(message).not.toContain(short);
    }
  });

  it('is accepted from the shortest allowed length', () => {
    const secret = secretOf(MIN_APP_SECRET_LENGTH);
    expect(assertAppSecret({ APP_SECRET: secret })).toBe(secret);
  });
});

describe('a key for one purpose', () => {
  it('stays the same for the same purpose and secret', () => {
    const env = newEnv();
    expect(appKey('vault', 32, env).equals(appKey('vault', 32, { ...env }))).toBe(true);
  });

  it('differs between purposes and between secrets, and is not the secret', () => {
    const env = newEnv();
    const key = appKey('vault', 32, env);
    expect(key.equals(appKey('invite-link', 32, env))).toBe(false);
    expect(key.equals(appKey('vault', 32, newEnv()))).toBe(false);
    expect(key.equals(Buffer.from(env.APP_SECRET).subarray(0, 32))).toBe(false);
  });

  it('needs a well-formed purpose', () => {
    const env = newEnv();
    for (const purpose of ['', 'Vault', '-vault', 'two words', 'vault/1', 'a'.repeat(65)]) {
      expect(() => appKey(purpose, 32, env), purpose).toThrow('A key needs a purpose');
    }
    expect(appKey('a'.repeat(64), 32, env)).toHaveLength(32);
  });

  it('is 16 to 64 whole bytes long', () => {
    const env = newEnv();
    for (const bytes of [0, -32, 15, 65, 32.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => appKey('vault', bytes, env), String(bytes)).toThrow('A key is 16 to 64 bytes long');
    }
    expect(appKey('vault', 16, env)).toHaveLength(16);
    expect(appKey('vault', 64, env)).toHaveLength(64);
    expect(appKey('vault', undefined, env)).toHaveLength(32);
  });
});

describe('trusted proxies', () => {
  it('are none unless a single digit says so', () => {
    expect(trustedProxyHops({})).toBe(0);
    for (const value of ['', '  ', '0', '-1', '10', '1.5', '+1', 'one']) {
      expect(trustedProxyHops({ TRUSTED_PROXY_HOPS: value }), value).toBe(0);
    }
  });

  it('are counted when set', () => {
    expect(trustedProxyHops({ TRUSTED_PROXY_HOPS: '1' })).toBe(1);
    expect(trustedProxyHops({ TRUSTED_PROXY_HOPS: ' 2 ' })).toBe(2);
  });
});
