// Mini Pinball rules and physics: a small carnival table with two flippers, three bumpers, two pop posts,
// two slingshots, three rollover lanes and three standup targets. Three balls per game.

export const W = 400, H = 700;
export const BALL_R = 9;
export const BALLS = 3;
const G = 820;                 // gravity down the tilted table
const MAX_V = 1500;
const SUB = 8;                 // physics substeps per step
export const LANE_X = 352;     // the plunger lane is to the right of this wall
export const SAVE_TIME = 8;    // seconds of ball saver after each launch

export interface Vec { x: number; y: number }
export interface Seg { a: Vec; b: Vec; kick?: number; kind?: 'wall' | 'sling' | 'target' | 'gate'; id?: number }
export interface Bumper { x: number; y: number; r: number; flash: number; pts: number }
export interface Flipper { px: number; py: number; len: number; rest: number; up: number; a: number; w: number; side: -1 | 1; pressed: boolean }
export interface Rollover { x: number; y: number; lit: boolean; flash: number }
export type Event =
  | { type: 'bumper'; i: number } | { type: 'sling'; side: number } | { type: 'flip'; side: number } | { type: 'wall'; speed: number }
  | { type: 'rollover'; i: number } | { type: 'lanes'; mult: number } | { type: 'target'; i: number } | { type: 'targets' }
  | { type: 'launch'; power: number } | { type: 'save' } | { type: 'drain'; left: number } | { type: 'over' };

const v = (x: number, y: number): Vec => ({ x, y });
function arc(cx: number, cy: number, r: number, a0: number, a1: number, n: number): Seg[] {
  const out: Seg[] = [];
  for (let i = 0; i < n; i++) {
    const t0 = a0 + (a1 - a0) * i / n, t1 = a0 + (a1 - a0) * (i + 1) / n;
    out.push({ a: v(cx + Math.cos(t0) * r, cy + Math.sin(t0) * r), b: v(cx + Math.cos(t1) * r, cy + Math.sin(t1) * r) });
  }
  return out;
}

export function buildTable() {
  const walls: Seg[] = [
    { a: v(20, 205), b: v(20, 500) },                      // left wall
    { a: v(20, 500), b: v(108, 583) },                     // left guide, ending on top of the flipper's pivot so nothing can wedge there
    { a: v(LANE_X, 500), b: v(264, 583) },                 // right guide, likewise
    { a: v(LANE_X, 205), b: v(LANE_X, H + 40) },           // inner wall of the plunger lane
    { a: v(382, 200), b: v(382, H + 40) },                 // outer right wall
    ...arc(201, 205, 181, Math.PI, Math.PI * 2, 22),       // the top arch
    // posts between the top lanes
    { a: v(160, 70), b: v(160, 108) }, { a: v(210, 66), b: v(210, 104) },
  ];
  const slings: Seg[] = [
    { a: v(58, 450), b: v(92, 540), kick: 430, kind: 'sling', id: 0 },
    { a: v(LANE_X - 38, 450), b: v(LANE_X - 72, 540), kick: 430, kind: 'sling', id: 1 },
  ];
  const targets: Seg[] = [
    { a: v(21, 285), b: v(21, 313), kind: 'target', id: 0 },
    { a: v(21, 325), b: v(21, 353), kind: 'target', id: 1 },
    { a: v(21, 365), b: v(21, 393), kind: 'target', id: 2 },
  ];
  const bumpers: Bumper[] = [
    { x: 132, y: 235, r: 23, flash: 0, pts: 100 }, { x: 238, y: 235, r: 23, flash: 0, pts: 100 }, { x: 185, y: 315, r: 23, flash: 0, pts: 100 },
    // two little pop posts liven up the middle of the table
    { x: 98, y: 392, r: 13, flash: 0, pts: 50 }, { x: 274, y: 392, r: 13, flash: 0, pts: 50 },
  ];
  const rollovers: Rollover[] = [{ x: 135, y: 88, lit: false, flash: 0 }, { x: 185, y: 86, lit: false, flash: 0 }, { x: 235, y: 88, lit: false, flash: 0 }];
  const flippers: Flipper[] = [
    { px: 108, py: 592, len: 66, rest: 0.52, up: -0.48, a: 0.52, w: 0, side: -1, pressed: false },
    { px: 264, py: 592, len: 66, rest: Math.PI - 0.52, up: Math.PI + 0.48, a: Math.PI - 0.52, w: 0, side: 1, pressed: false },
  ];
  return { walls, slings, targets, bumpers, rollovers, flippers };
}

export class Table {
  walls: Seg[]; slings: Seg[]; targets: Seg[]; bumpers: Bumper[]; rollovers: Rollover[]; flippers: Flipper[];
  targetHit = [false, false, false];
  gate: Seg = { a: v(LANE_X, 205), b: v(382, 175), kind: 'gate' };   // closes the lane once the ball is out
  ball = { x: 367, y: 640, vx: 0, vy: 0 };
  inLane = true;
  charge = 0;           // plunger pull, 0..1
  charging = false;
  score = 0;
  mult = 1;
  ballNo = 1;
  ballsLeft = BALLS;
  saveLeft = 0;
  saveUsed = false;     // the ball saver gives each ball one free relaunch
  over = false;
  time = 0;
  stuckFor = 0;
  events: Event[] = [];
  constructor() {
    const t = buildTable();
    this.walls = t.walls; this.slings = t.slings; this.targets = t.targets; this.bumpers = t.bumpers; this.rollovers = t.rollovers; this.flippers = t.flippers;
    this.resetBall();
  }
  resetBall() { this.ball = { x: 367, y: 640, vx: 0, vy: 0 }; this.inLane = true; this.charge = 0; this.charging = false; }
  flip(side: -1 | 1, on: boolean) {
    const f = this.flippers[side < 0 ? 0 : 1];
    if (on && !f.pressed && !this.over) {
      this.events.push({ type: 'flip', side });
      // lane change: a flipper press shifts the lit stars left or right, to line up the gap with the ball
      if (!this.inLane) {
        const lit = this.rollovers.map(r => r.lit), n = lit.length;
        this.rollovers.forEach((r, i) => { r.lit = lit[(i - side + n) % n]; });
      }
    }
    f.pressed = on;
  }
  /** Hold to pull the plunger back, release to launch. */
  plunge(on: boolean) {
    if (!this.inLane || this.over) { this.charging = false; return; }
    if (on) { if (this.ball.y >= 630) this.charging = true; return; }   // only once the ball rests on the plunger
    // a quick tap doesn't launch: the plunger has to be pulled back a little
    if (this.charging) { const c = this.charge; this.charging = false; if (c >= 0.12) this.launch(c); else this.charge = 0; }
  }
  launch(power: number) {
    if (!this.inLane || this.ball.y < 600) return;
    this.ball.vy = -(760 + 820 * Math.min(1, power)); this.ball.vx = 0;
    this.charging = false; this.charge = 0;
    if (!this.saveUsed) this.saveLeft = SAVE_TIME;
    this.events.push({ type: 'launch', power });
  }

  step(dt: number) {
    if (this.over) return;
    this.time += dt;
    if (this.charging) this.charge = Math.min(1, this.charge + dt * 1.1);
    this.saveLeft = Math.max(0, this.saveLeft - dt);
    for (const b of this.bumpers) b.flash = Math.max(0, b.flash - dt);
    for (const r of this.rollovers) r.flash = Math.max(0, r.flash - dt);
    const h = dt / SUB;
    for (let i = 0; i < SUB; i++) this.sub(h);
    // a ball resting on the plunger sits still
    if (this.inLane && this.ball.y > 640) { this.ball.y = 640; this.ball.vy = Math.min(0, this.ball.vy); this.ball.vx = 0; this.ball.x = 367; }
    // stuck somewhere? give it a gentle nudge
    const sp = Math.hypot(this.ball.vx, this.ball.vy);
    const onFlipper = this.flippers.some(f => f.pressed && Math.hypot(this.ball.x - f.px, this.ball.y - f.py) < f.len + 20);
    if (!this.inLane && sp < 15 && !onFlipper) { this.stuckFor += dt; if (this.stuckFor > 2.5) { this.ball.vy -= 300; this.ball.vx += (Math.random() - 0.5) * 200; this.stuckFor = 0; } }
    else this.stuckFor = 0;
    // drain
    if (this.ball.y > H + 30) this.drain();
  }

  private sub(h: number) {
    for (const f of this.flippers) {
      const target = f.pressed ? f.up : f.rest, speed = 26;
      const d = target - f.a, prev = f.a;
      const stepA = Math.sign(d) * Math.min(Math.abs(d), speed * h);
      f.a += stepA; f.w = (f.a - prev) / h;
    }
    const b = this.ball;
    b.vy += G * h;
    const sp = Math.hypot(b.vx, b.vy);
    if (sp > MAX_V) { b.vx *= MAX_V / sp; b.vy *= MAX_V / sp; }
    b.x += b.vx * h; b.y += b.vy * h;
    if (this.inLane && b.x < LANE_X - BALL_R) this.inLane = false;
    // the lane is open while the ball is in it, closed after
    // targets and slings first, so their hit isn't swallowed by the wall behind them
    const segs = this.inLane ? [...this.targets, ...this.slings, ...this.walls] : [...this.targets, ...this.slings, ...this.walls, this.gate];
    for (const s of segs) this.hitSeg(s);
    for (let i = 0; i < this.bumpers.length; i++) {
      const bp = this.bumpers[i], dx = b.x - bp.x, dy = b.y - bp.y, d = Math.hypot(dx, dy);
      if (d < bp.r + BALL_R && d > 0) {
        const nx = dx / d, ny = dy / d;
        b.x = bp.x + nx * (bp.r + BALL_R); b.y = bp.y + ny * (bp.r + BALL_R);
        const vn = b.vx * nx + b.vy * ny;
        const out = Math.max(bp.r > 20 ? 520 : 380, -vn * 0.9);
        b.vx += (out - vn) * nx; b.vy += (out - vn) * ny;
        if (bp.flash < 0.05) { bp.flash = 0.18; this.add(bp.pts); this.events.push({ type: 'bumper', i }); }
      }
    }
    for (const f of this.flippers) this.hitFlipper(f);
    for (let i = 0; i < this.rollovers.length; i++) {
      const r = this.rollovers[i];
      if (Math.hypot(b.x - r.x, b.y - r.y) < 18 && r.flash === 0) {
        r.flash = 0.5;
        if (!r.lit) { r.lit = true; this.add(500); this.events.push({ type: 'rollover', i }); }
        else this.add(50);
        if (this.rollovers.every(q => q.lit)) {
          this.mult = Math.min(5, this.mult + 1);
          for (const q of this.rollovers) q.lit = false;
          this.add(2000);
          this.events.push({ type: 'lanes', mult: this.mult });
        }
      }
    }
  }
  private hitSeg(s: Seg) {
    const b = this.ball;
    const ax = s.a.x, ay = s.a.y, ex = s.b.x - ax, ey = s.b.y - ay, len2 = ex * ex + ey * ey;
    const t = Math.max(0, Math.min(1, ((b.x - ax) * ex + (b.y - ay) * ey) / len2));
    const cx = ax + ex * t, cy = ay + ey * t, dx = b.x - cx, dy = b.y - cy, d = Math.hypot(dx, dy);
    if (d >= BALL_R || d === 0) return;
    const nx = dx / d, ny = dy / d;
    b.x = cx + nx * BALL_R; b.y = cy + ny * BALL_R;
    const vn = b.vx * nx + b.vy * ny;
    if (vn >= 0) return;
    const e = s.kind === 'sling' ? 0.6 : 0.45;
    b.vx -= (1 + e) * vn * nx; b.vy -= (1 + e) * vn * ny;
    // a little friction along walls
    const tx = -ny, ty = nx, vt = b.vx * tx + b.vy * ty;
    b.vx -= vt * 0.02 * tx; b.vy -= vt * 0.02 * ty;
    if (s.kind === 'sling' && -vn > 60) {
      b.vx += nx * s.kick!; b.vy += ny * s.kick!;
      this.add(30); this.events.push({ type: 'sling', side: s.id! });
    } else if (s.kind === 'target' && -vn > 40) {
      const i = s.id!;
      if (!this.targetHit[i]) { this.targetHit[i] = true; this.add(750); this.events.push({ type: 'target', i }); }
      if (this.targetHit.every(Boolean)) {
        this.targetHit = [false, false, false]; this.add(5000); this.saveLeft = Math.max(this.saveLeft, 6);
        this.events.push({ type: 'targets' });
      }
    } else if (-vn > 250) this.events.push({ type: 'wall', speed: -vn });
  }
  private hitFlipper(f: Flipper) {
    const b = this.ball;
    const ex = Math.cos(f.a) * f.len, ey = Math.sin(f.a) * f.len;
    const len2 = ex * ex + ey * ey;
    const t = Math.max(0, Math.min(1, ((b.x - f.px) * ex + (b.y - f.py) * ey) / len2));
    const rad = 9 - 4 * t;                      // flippers taper toward the tip
    const cx = f.px + ex * t, cy = f.py + ey * t, dx = b.x - cx, dy = b.y - cy, d = Math.hypot(dx, dy);
    if (d >= BALL_R + rad || d === 0) return;
    const nx = dx / d, ny = dy / d;
    b.x = cx + nx * (BALL_R + rad); b.y = cy + ny * (BALL_R + rad);
    // velocity of the flipper's surface at the contact point
    const rx = cx - f.px, ry = cy - f.py;
    const svx = -f.w * ry, svy = f.w * rx;
    const rvx = b.vx - svx, rvy = b.vy - svy, vn = rvx * nx + rvy * ny;
    if (vn >= 0) return;
    const e = 0.35;
    b.vx -= (1 + e) * vn * nx; b.vy -= (1 + e) * vn * ny;
  }
  private add(p: number) { this.score += p * this.mult; }
  private drain() {
    if (this.saveLeft > 0) { this.saveLeft = 0; this.saveUsed = true; this.resetBall(); this.events.push({ type: 'save' }); return; }
    this.ballsLeft--;
    this.events.push({ type: 'drain', left: this.ballsLeft });
    if (this.ballsLeft <= 0) { this.over = true; this.events.push({ type: 'over' }); return; }
    this.ballNo++; this.saveUsed = false;   // lit stars and the multiplier carry over to the next ball
    this.resetBall();
  }
  drainEvents() { const e = this.events; this.events = []; return e; }
}
