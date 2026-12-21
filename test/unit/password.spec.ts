import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from '../../src/modules/auth/password.js';

describe('password hashing (scrypt)', () => {
  it('verifies the right password and rejects a wrong one', () => {
    const hash = hashPassword('correct horse');
    expect(verifyPassword('correct horse', hash)).toBe(true);
    expect(verifyPassword('correct hors', hash)).toBe(false);
    expect(verifyPassword('', hash)).toBe(false);
  });

  it('uses a random 16-byte salt, so equal passwords hash differently', () => {
    const a = hashPassword('same-password');
    const b = hashPassword('same-password');
    expect(a).not.toBe(b);
    const [prefix, salt, key] = a.split('$');
    expect(prefix).toBe('scrypt');
    expect(Buffer.from(salt, 'hex')).toHaveLength(16);
    expect(Buffer.from(key, 'hex')).toHaveLength(64);
  });

  it('rejects missing or malformed stored hashes without throwing', () => {
    expect(verifyPassword('x', null)).toBe(false);
    expect(verifyPassword('x', undefined)).toBe(false);
    expect(verifyPassword('x', 'plaintext')).toBe(false);
    expect(verifyPassword('x', 'bcrypt$aa$bb')).toBe(false);
    expect(verifyPassword('x', 'scrypt$00ff$abcd')).toBe(false);
  });
});
