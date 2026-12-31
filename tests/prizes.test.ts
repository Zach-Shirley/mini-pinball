import { describe, it, expect } from 'vitest';
import { POST, PRIZES, Table, type PrizeId } from '../src/engine';

const DT = 1 / 120;
const give = (t: Table, ...ids: PrizeId[]) => { for (const id of ids) { t.picks++; t.offer = [id]; expect(t.take(id)).toBe(true); } };
const loseBall = (t: Table) => { t.inLane = false; t.saveLeft = 0; t.extras = []; t.ball = { x: 186, y: 760, vx: 0, vy: 0 }; t.step(DT); };

describe('Prize Night', () => {
  it('a classic game never offers a prize', () => {
    const t = new Table(); loseBall(t); for (let i = 0; i < 60; i++) t.step(DT);
    expect(t.picks).toBe(0); expect(t.choosing).toBe(false); expect(t.night).toBe(1);
  });
  it('losing a ball wins a prize: three different ones to pick from, once the ball is back on the plunger', () => {
    const t = new Table(true); expect(t.choosing).toBe(false);
    loseBall(t); expect(t.choosing).toBe(true); expect(new Set(t.offer).size).toBe(3);
    const other = PRIZES.find(p => !t.offer.includes(p.id))!; expect(t.take(other.id)).toBe(false);
    expect(t.take(t.offer[0])).toBe(true); expect(t.choosing).toBe(false);
  });
  it('a prize you have the most of is not offered again', () => {
    const t = new Table(true); give(t, 'twin', 'targets', 'flippers', 'flippers');
    for (let i = 0; i < 200; i++) { t.picks = 1; t.offer = []; expect(t.choosing).toBe(true); for (const id of ['twin', 'targets', 'flippers'] as const) expect(t.offer).not.toContain(id); }
  });
  it('once every prize is on the table, the game goes on without an empty booth', () => {
    const t = new Table(true); for (const p of PRIZES) for (let i = 0; i < p.max; i++) give(t, p.id);
    t.picks = 2; t.offer = []; expect(t.choosing).toBe(false); expect(t.picks).toBe(0);
  });
  it('the ball still fits through the gap with the longest flippers', () => {
    const t = new Table(true); give(t, 'flippers', 'flippers');
    const [l, r] = t.flippers, gap = (r.px + Math.cos(r.a) * r.len) - (l.px + Math.cos(l.a) * l.len) - 10;   // the tips are 5 wide each
    expect(gap).toBeGreaterThan(19);
  });
  it('the spring post bounces the ball back, and only as often as it says', () => {
    const t = new Table(true); give(t, 'post'); t.inLane = false;
    for (let i = 0; i < POST.uses; i++) { t.ball = { x: 186, y: POST.y - 20, vx: 0, vy: 300 }; for (let k = 0; k < 6; k++) t.step(DT); expect(t.ball.vy).toBeLessThan(0); expect(t.postLeft).toBe(POST.uses - 1 - i); }
    t.ball = { x: 186, y: POST.y - 20, vx: 0, vy: 300 }; for (let k = 0; k < 12; k++) t.step(DT); expect(t.ball.y).toBeGreaterThan(POST.y);
  });
  it('extra ball, star power and hot bumpers do what they say', () => {
    const t = new Table(true), balls = t.ballsLeft; give(t, 'ball', 'stars', 'bumpers', 'bumpers');
    expect(t.ballsLeft).toBe(balls + 1); expect(t.mult).toBe(2); expect(t.maxMult).toBe(6); expect(t.bumperPts(0)).toBe(300);
  });
  it('twin launch sends in a second ball', () => {
    const t = new Table(true); give(t, 'twin'); t.launch(1); for (let i = 0; i < 120 * 3; i++) t.step(DT);
    expect(t.ballsInPlay).toBe(2);
  });
});
