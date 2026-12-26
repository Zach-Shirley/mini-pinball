import { afterEach, describe, expect, it, vi } from 'vitest';
import { saved } from '../src/storage';

afterEach(() => vi.unstubAllGlobals());

describe('saved data', () => {
  it('still works for the visit when the browser blocks storage', () => {
    const blocked = () => { throw new Error('blocked'); };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked });
    expect(saved.getItem('a')).toBeNull();
    saved.setItem('a', '5');
    expect(saved.getItem('a')).toBe('5');
  });
  it('reads and writes the browser storage when it is allowed', () => {
    const data = new Map([['old', '7']]);
    vi.stubGlobal('localStorage', { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => data.set(k, v) });
    expect(saved.getItem('old')).toBe('7');
    saved.setItem('new', '8');
    expect(data.get('new')).toBe('8');
  });
});
