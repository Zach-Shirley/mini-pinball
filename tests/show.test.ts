import { describe, expect, it } from 'vitest';
import { ACT_BONUS, ACTS, BALL_R, FINALE_TIME, H, Table, W } from '../src/engine';

const run = (t: Table, secs: number, each?: () => void) => { for (let i = 0; i < secs * 60 && !t.over; i++) { each?.(); t.step(1 / 60); } };
const playing = () => { const t = new Table(); t.inLane = false; t.ball = { x: 186, y: 200, vx: 0, vy: 0 }; return t; };
/** Hit a bumper n times without the ball going anywhere. */
const bump = (t: Table, n: number) => { const b = t.bumpers[0]; for (let i = 0; i < n; i++) { b.flash = 0; t.ball = { x: b.x, y: b.y - b.r - BALL_R + 1, vx: 0, vy: 10 }; t.step(1 / 240); } };
const targets = (t: Table) => { for (const s of t.targets) { t.ball = { x: 40, y: (s.a.y + s.b.y) / 2, vx: -500, vy: 0 }; run(t, 0.1); } };
const drain = (t: Table) => { t.ball = { x: 186, y: H + 20, vx: 0, vy: 300 }; run(t, 0.1); };

describe('the show', () => {
  it('act 1 is won by bumper hits, pays its bonus and turns the ball saver on', () => {
    const t = playing(); bump(t, ACTS[0].need - 1);
    expect(t.show.n).toBe(0); const before = t.score; bump(t, 1);
    expect(t.show.n).toBe(1); expect(t.score - before).toBe(ACT_BONUS + 100); expect(t.saveLeft).toBeGreaterThan(10);
  });
  it('act 2 is won by the targets and brings a second ball', () => {
    const t = playing(); t.act = 1; targets(t); run(t, 1, () => { t.ball = { x: 186, y: 150, vx: 0, vy: 0 }; });
    expect(t.show.n).toBe(2); expect(t.extras.length).toBe(1);
  });
  it('losing one of two balls costs nothing; losing the last one does', () => {
    const t = playing(); t.extras = [{ x: 186, y: 150, vx: 0, vy: 0 }];
    drain(t); expect(t.ballsLeft).toBe(3); expect(t.inLane).toBe(false); expect(t.extras.length).toBe(0);
    drain(t); expect(t.ballsLeft).toBe(2); expect(t.inLane).toBe(true);
  });
  it('a multiball lost in the first seconds drops back in', () => {
    const t = playing(); t.graceLeft = 5; t.extras = [{ x: 186, y: H + 40, vx: 0, vy: 0 }];
    run(t, 0.9, () => { t.ball = { x: 186, y: 150, vx: 0, vy: 0 }; }); expect(t.extras.length).toBe(1); expect(t.extras[0].y).toBeLessThan(400);
  });
  it('the finale brings three balls and double points for a while, then the show starts again, longer', () => {
    const t = playing(); t.act = 3; t.bumps = 100; bump(t, 1);
    expect(t.finaleLeft).toBeGreaterThan(FINALE_TIME - 1); expect(t.ballsInPlay).toBe(3);
    const before = t.score; bump(t, 1); expect(t.score - before).toBe(200);
    t.finaleLeft = 0.01; t.step(1 / 60); expect(t.finaleLeft).toBe(0);
    expect(t.show.n).toBe(0); expect(t.show.need).toBeGreaterThan(ACTS[0].need);
  });
  it('three fast balls bounce off each other and never leave the table', () => {
    for (let k = 0; k < 20; k++) {
      const t = playing(), b = () => ({ x: 80 + Math.random() * 220, y: 150 + Math.random() * 250, vx: (Math.random() - 0.5) * 2500, vy: (Math.random() - 0.5) * 2500 });
      t.ball = b(); t.extras = [b(), b()];
      run(t, 4, () => { for (const q of [t.ball, ...t.extras]) { expect(q.x).toBeGreaterThan(0); expect(q.x).toBeLessThan(W); expect(q.y).toBeGreaterThan(0); } });
    }
  }, 60000);
});
