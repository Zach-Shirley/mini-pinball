import { describe, it, expect } from 'vitest';
import { Table, W, H, LANE_X, BALL_R } from '../src/engine';

const DT = 1 / 60;
function run(t: Table, secs: number, each?: (t: Table) => void) { for (let i = 0; i < secs * 60 && !t.over; i++) { each?.(t); t.step(DT); } }
function inBounds(t: Table) { const b = t.ball; return b.x > 0 && b.x < W && b.y > 0; }
/** Flip whichever flipper the ball is falling toward; let go of a cradled ball so it rolls to the tip. */
let hold = 0;
function bot(t: Table) {
  const b = t.ball;
  if (t.inLane) { if (!t.charging) t.plunge(true); else if (t.charge > 0.7) t.plunge(false); return; }
  const sp = Math.hypot(b.vx, b.vy);
  hold = sp < 40 && b.y > 540 ? hold + 1 : 0;
  const near = b.y > 545 && b.y < 620 && b.vy > -50 && hold < 20;
  t.flip(-1, near && b.x < 190);
  t.flip(1, near && b.x >= 182);
}

describe('Mini Pinball', () => {
  it('launches the ball out of the lane onto the table', () => {
    const t = new Table();
    t.plunge(true); run(t, 0.8); t.plunge(false);
    let left = false;
    run(t, 2, () => { if (!t.inLane) left = true; });
    expect(left).toBe(true);
  });
  it('never lets a fast ball tunnel out of the cabinet', () => {
    for (let k = 0; k < 40; k++) {
      const t = new Table();
      t.inLane = false; t.saveLeft = 0;
      t.ball = { x: 60 + Math.random() * 260, y: 150 + Math.random() * 300, vx: (Math.random() - 0.5) * 3000, vy: (Math.random() - 0.5) * 3000 };
      for (let i = 0; i < 240 && t.ball.y < H; i++) { t.step(DT); expect(inBounds(t)).toBe(true); }
    }
  });
  it('a raised flipper sends a resting ball up the table', () => {
    const t = new Table();
    t.inLane = false;
    t.ball = { x: 150, y: 590, vx: 0, vy: 0 };
    run(t, 0.25);                     // ball rolls down onto the left flipper
    t.flip(-1, true);
    let minY = 999;
    run(t, 0.6, () => { minY = Math.min(minY, t.ball.y); });
    expect(minY).toBeLessThan(400);
  });
  it('bumpers kick and score', () => {
    const t = new Table();
    t.inLane = false;
    const bp = t.bumpers[0];
    t.ball = { x: bp.x, y: bp.y - bp.r - BALL_R - 20, vx: 0, vy: 200 };
    run(t, 0.2);
    expect(t.score).toBeGreaterThanOrEqual(100);
    expect(t.drainEvents().some(e => e.type === 'bumper')).toBe(true);
  });
  it('a drained ball costs a ball, unless the ball saver is on', () => {
    const t = new Table();
    t.inLane = false; t.saveLeft = 5;
    t.ball = { x: 186, y: 690, vx: 0, vy: 300 };
    run(t, 0.3);
    expect(t.ballsLeft).toBe(3);
    expect(t.inLane).toBe(true);
    t.inLane = false; t.saveLeft = 0;
    t.ball = { x: 186, y: 690, vx: 0, vy: 300 };
    run(t, 0.3);
    expect(t.ballsLeft).toBe(2);
    t.inLane = false; t.ball = { x: 186, y: 690, vx: 0, vy: 300 }; run(t, 0.3);
    t.inLane = false; t.ball = { x: 186, y: 690, vx: 0, vy: 300 }; run(t, 0.3);
    expect(t.over).toBe(true);
  });
  it('lighting all three top lanes raises the multiplier', () => {
    const t = new Table();
    t.inLane = false;
    for (const r of t.rollovers) { t.ball = { x: r.x, y: r.y, vx: 0, vy: 0 }; t.step(DT); }
    expect(t.mult).toBe(2);
    expect(t.rollovers.every(r => !r.lit)).toBe(true);
  });
  it('hitting all three targets pays the bonus', () => {
    const t = new Table();
    t.inLane = false;
    for (const s of t.targets) {
      const y = (s.a.y + s.b.y) / 2;
      t.ball = { x: 40, y, vx: -500, vy: 0 };
      run(t, 0.1);
    }
    expect(t.drainEvents().some(e => e.type === 'targets')).toBe(true);
    expect(t.score).toBeGreaterThanOrEqual(5000);
  });
  it('the lane gate keeps a ball in play out of the plunger lane', () => {
    const t = new Table();
    t.inLane = false;
    t.ball = { x: 300, y: 150, vx: 900, vy: 300 };
    run(t, 1);
    expect(t.ball.x < LANE_X || t.ballsLeft < 3).toBe(true);
  });
  it('a simple flipper bot keeps balls alive and scores', () => {
    let total = 0, time = 0;
    for (let g = 0; g < 4; g++) {
      const t = new Table();
      run(t, 240, bot);
      total += t.score; time += t.time;
    }
    console.log('bot avg score', total / 4, 'avg secs', time / 4);
    expect(time / 4).toBeGreaterThan(40);
    expect(total / 4).toBeGreaterThan(3000);
  }, 120000);
  it('a quick tap on the plunger does not launch; a weak pull may fall back but never gets stuck', () => {
    const t = new Table();
    t.plunge(true); t.step(DT); t.plunge(false);
    run(t, 1);
    expect(t.inLane).toBe(true);
    expect(t.ball.y).toBe(640);
    expect(t.drainEvents().some(e => e.type === 'launch')).toBe(false);
    t.plunge(true); run(t, 0.15); t.plunge(false); run(t, 3);
    expect(t.inLane ? t.ball.y === 640 : true).toBe(true);
  });
  it('flipper presses shift the lit stars, and lit stars and the multiplier carry to the next ball', () => {
    const t = new Table();
    t.inLane = false; t.saveLeft = 0;
    t.rollovers[0].lit = true;
    t.flip(1, true); t.flip(1, false);
    expect(t.rollovers.map(r => r.lit)).toEqual([false, true, false]);
    t.flip(-1, true); t.flip(-1, false);
    expect(t.rollovers.map(r => r.lit)).toEqual([true, false, false]);
    t.mult = 3;
    t.ball = { x: 186, y: 690, vx: 0, vy: 300 }; run(t, 0.3);
    expect(t.ballsLeft).toBe(2);
    expect(t.mult).toBe(3);
    expect(t.rollovers[0].lit).toBe(true);
  });
});
