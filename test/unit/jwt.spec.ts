import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { parseDurationSeconds } from '../../src/common/utils/duration.js';
import { bearerToken, signAccessToken, verifyAccessToken } from '../../src/modules/auth/jwt.js';

const SECRET = 's'.repeat(40);
const b64 = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');

describe('HS256 access tokens', () => {
  it('signs and verifies a token with sub, role, iat and exp', () => {
    const now = Date.UTC(2026, 11, 21);
    const token = signAccessToken({ sub: 'user-1', role: 'LEARNER' }, SECRET, 3600, now);
    expect(token.split('.')).toHaveLength(3);
    const payload = verifyAccessToken(token, SECRET, now + 1000);
    expect(payload).toEqual({ sub: 'user-1', role: 'LEARNER', iat: now / 1000, exp: now / 1000 + 3600 });
  });

  it('rejects an expired token', () => {
    const now = Date.now();
    const token = signAccessToken({ sub: 'user-1' }, SECRET, 60, now);
    expect(verifyAccessToken(token, SECRET, now + 59_000)).not.toBeNull();
    expect(verifyAccessToken(token, SECRET, now + 60_000)).toBeNull();
  });

  it('rejects a token signed with another secret', () => {
    const token = signAccessToken({ sub: 'user-1' }, 'x'.repeat(40), 60);
    expect(verifyAccessToken(token, SECRET)).toBeNull();
  });

  it('rejects a tampered payload (e.g. role escalation)', () => {
    const [header, , signature] = signAccessToken({ sub: 'user-1', role: 'LEARNER' }, SECRET, 60).split('.');
    const forged = b64({ sub: 'user-1', role: 'ADMIN', iat: 0, exp: 9_999_999_999 });
    expect(verifyAccessToken(`${header}.${forged}.${signature}`, SECRET)).toBeNull();
  });

  it('rejects alg "none" and other algorithms even with a valid-looking signature', () => {
    const body = b64({ sub: 'user-1', iat: 0, exp: 9_999_999_999 });
    const none = b64({ alg: 'none', typ: 'JWT' });
    expect(verifyAccessToken(`${none}.${body}.`, SECRET)).toBeNull();
    const hs512 = b64({ alg: 'HS512', typ: 'JWT' });
    const sig = createHmac('sha256', SECRET).update(`${hs512}.${body}`).digest('base64url');
    expect(verifyAccessToken(`${hs512}.${body}.${sig}`, SECRET)).toBeNull();
  });

  it('rejects garbage and tokens without sub or exp', () => {
    expect(verifyAccessToken('', SECRET)).toBeNull();
    expect(verifyAccessToken('a.b', SECRET)).toBeNull();
    expect(verifyAccessToken('not.a.jwt', SECRET)).toBeNull();
    const header = b64({ alg: 'HS256', typ: 'JWT' });
    for (const claims of [{ exp: 9_999_999_999 }, { sub: 'u' }, { sub: '', exp: 9_999_999_999 }]) {
      const body = b64(claims);
      const sig = createHmac('sha256', SECRET).update(`${header}.${body}`).digest('base64url');
      expect(verifyAccessToken(`${header}.${body}.${sig}`, SECRET)).toBeNull();
    }
  });

  it('reads Bearer tokens from the Authorization header', () => {
    expect(bearerToken('Bearer abc.def.ghi')).toBe('abc.def.ghi');
    expect(bearerToken('bearer abc')).toBe('abc');
    expect(bearerToken(['Bearer one', 'Bearer two'])).toBe('one');
    expect(bearerToken('Basic abc')).toBeUndefined();
    expect(bearerToken('Bearer')).toBeUndefined();
    expect(bearerToken(undefined)).toBeUndefined();
  });
});

describe('parseDurationSeconds', () => {
  it.each([
    ['7d', 604_800],
    ['15m', 900],
    ['12h', 43_200],
    ['30s', 30],
    ['2w', 1_209_600],
    ['3600', 3600],
  ])('%s → %i seconds', (input, seconds) => {
    expect(parseDurationSeconds(input)).toBe(seconds);
  });

  it.each(['', '0', '7x', '-1d', '1.5h', 'forever'])('rejects %j', (input) => {
    expect(parseDurationSeconds(input)).toBeNull();
  });
});
