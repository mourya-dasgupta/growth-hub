import { describe, expect, it } from 'vitest';
import { classify, describe as describeError, toAppError } from './errors';

describe('error handling', () => {
  it('classifies by SQLSTATE and status', () => {
    expect(classify({ code: '22023', message: '' })).toBe('drop');
    expect(classify({ code: '23514', message: '' })).toBe('drop');
    expect(classify({ code: '28000', message: '' })).toBe('auth');
    expect(classify({ code: 'PGRST303', message: 'JWT expired', status: 401 })).toBe('auth');
    expect(classify({ code: '42501', message: 'permission denied' })).toBe('block');
    expect(classify({ code: '', message: 'TypeError: Failed to fetch', status: 0 })).toBe('retry');
    expect(classify({ code: '', message: 'TypeError: Load failed' })).toBe('retry');
    expect(classify({ code: '', message: 'Service unavailable', status: 503 })).toBe('retry');
    expect(classify({ code: 'PGRST202', message: 'Could not find the function', status: 404 })).toBe('block');
  });

  it('keeps the whole message, never truncated', () => {
    const long = `Unknown habit "${'x'.repeat(300)}".`;
    const e = toAppError({ code: '22023', message: long, details: null, hint: 'Check the key' }, 400);
    const text = describeError(e);
    expect(text).toContain(long);
    expect(text).toContain('code 22023');
    expect(text).toContain('HTTP 400');
    expect(text).toContain('hint: Check the key');
  });

  it('wraps thrown non-objects', () => {
    expect(toAppError('boom', 0)).toEqual({ code: '', message: 'boom', status: 0 });
  });
});
