import { describe, expect, it } from 'vitest';
import { HeldKeys, LEFT, RIGHT } from '../src/keys';

const slash = { key: '/', code: 'Slash' }, question = { key: '?', code: 'Slash' }, shift = { key: 'Shift', code: 'ShiftLeft' };

describe('held keys', () => {
  it('drops the right flipper when / is let go while Shift is held', () => {
    const k = new HeldKeys();
    k.down(slash); k.down(shift); k.up(question);
    expect(k.any(RIGHT)).toBe(false);
    expect(k.any(LEFT)).toBe(true);
  });
  it('lifts the right flipper when / is pressed while Shift is held, and drops it after Shift', () => {
    const k = new HeldKeys();
    k.down(shift); k.down(question);
    expect(k.any(RIGHT)).toBe(true);
    k.up(shift); k.up(slash);
    expect(k.any(LEFT) || k.any(RIGHT)).toBe(false);
  });
  it('treats both Shift keys as one', () => {
    const k = new HeldKeys();
    k.down(shift); k.down({ key: 'Shift', code: 'ShiftRight' }); k.up({ key: 'Shift', code: 'ShiftRight' });
    expect(k.any(LEFT)).toBe(false);
  });
});
