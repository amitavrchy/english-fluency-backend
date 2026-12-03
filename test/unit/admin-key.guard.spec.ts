import { ServiceUnavailableException, UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import type { AppConfig } from '../../src/config/index.js';
import { AdminKeyGuard } from '../../src/modules/admin/admin-key.guard.js';

const KEY = 'k'.repeat(40);
const context = (key?: string) =>
  ({
    switchToHttp: () => ({ getRequest: () => ({ headers: key ? { 'x-admin-key': key } : {} }) }),
  }) as unknown as ExecutionContext;
const guard = (adminApiKey?: string) => new AdminKeyGuard({ adminApiKey } as AppConfig);

describe('AdminKeyGuard', () => {
  it('allows the right key', () => {
    expect(guard(KEY).canActivate(context(KEY))).toBe(true);
  });

  it('rejects a wrong or missing key', () => {
    expect(() => guard(KEY).canActivate(context('wrong'))).toThrow(UnauthorizedException);
    expect(() => guard(KEY).canActivate(context())).toThrow(UnauthorizedException);
  });

  it('is disabled when no key is configured', () => {
    expect(() => guard(undefined).canActivate(context(KEY))).toThrow(ServiceUnavailableException);
  });
});
