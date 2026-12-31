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

export const FINALE_TIME = 20; // seconds of double points in the grand finale

/** The show: four acts, one after another. Each pays a bonus and a reward; the last one is the grand finale. */
export interface Act { name: string; need: number; goal: 'bumpers' | 'targets' | 'stars'; reward: 'save' | 'two' | 'finale' }
export const ACTS: Act[] = [
  { name: 'Pop the bumpers', need: 8, goal: 'bumpers', reward: 'save' },
  { name: 'Hit the targets', need: 3, goal: 'targets', reward: 'two' },
  { name: 'Light the stars', need: 3, goal: 'stars', reward: 'save' },
  { name: 'Bumper finish', need: 15, goal: 'bumpers', reward: 'finale' },
];
export const ACT_BONUS = 1000;

/** Prize Night: every act you finish and every ball you lose wins a prize, picked from three while the ball waits on the plunger. */
export type PrizeId = 'flippers' | 'post' | 'bumpers' | 'saver' | 'twin' | 'stars' | 'ball' | 'targets';
export interface Prize { id: PrizeId; icon: string; name: string; text: string; max: number }
export const PRIZES: Prize[] = [
  { id: 'flippers', icon: '<svg viewBox="0 0 40 40"><path d="M5 14 18 26M35 14 22 26" stroke="#ffcc3a" stroke-width="7" stroke-linecap="round"/><circle cx="5" cy="14" r="2.5" fill="#ff4f8a"/><circle cx="35" cy="14" r="2.5" fill="#ff4f8a"/></svg>', name: 'Longer flippers', text: 'A smaller gap to fall through', max: 2 },
  { id: 'post', icon: '🌀', name: 'Spring post', text: 'Bounces 3 balls back from the gap', max: 9 },
  { id: 'bumpers', icon: '💥', name: 'Hot bumpers', text: 'Bumpers are worth +100 more', max: 4 },
  { id: 'saver', icon: '🛟', name: 'Long saver', text: 'The ball saver lasts 10 seconds more', max: 2 },
  { id: 'twin', icon: '<svg viewBox="0 0 40 40"><circle cx="13" cy="24" r="10" fill="#cfcfe0"/><circle cx="27" cy="15" r="10" fill="#fff"/></svg>', name: 'Twin launch', text: 'Every launch sends in a second ball', max: 1 },
  { id: 'stars', icon: '⭐', name: 'Star power', text: 'Multiplier up by 1 now, and it can go higher', max: 5 },
  { id: 'ball', icon: '⚪', name: 'Extra ball', text: 'One more ball to play', max: 2 },
  { id: 'targets', icon: '🎯', name: 'Big targets', text: 'Wall targets are bigger and pay double', max: 1 },
];
export const POST = { x: 186, y: 640, r: 8, uses: 3 };

export interface Ball { x: number; y: number; vx: number; vy: number; stuck?: number }
export interface Vec { x: number; y: number }
export interface Seg { a: Vec; b: Vec; kick?: number; kind?: 'wall' | 'sling' | 'target' | 'gate'; id?: number }
export interface Bumper { x: number; y: number; r: number; flash: number; pts: number }
export interface Flipper { px: number; py: number; len: number; rest: number; up: number; a: number; w: number; side: -1 | 1; pressed: boolean }
export interface Rollover { x: number; y: number; lit: boolean; flash: number }
export type Event =
  | { type: 'bumper'; i: number } | { type: 'sling'; side: number } | { type: 'flip'; side: number } | { type: 'wall'; speed: number }
  | { type: 'rollover'; i: number } | { type: 'lanes'; mult: number } | { type: 'target'; i: number } | { type: 'targets' }
  | { type: 'launch'; power: number } | { type: 'save' } | { type: 'drain'; left: number } | { type: 'over' }
  | { type: 'act'; i: number; reward: Act['reward'] } | { type: 'ballIn' } | { type: 'ballOut' } | { type: 'finaleEnd' } | { type: 'post'; left: number };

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
  ball: Ball = { x: 367, y: 640, vx: 0, vy: 0 };
  extras: Ball[] = [];  // the other balls during multiball; losing one of several costs nothing
  private queue: number[] = [];   // seconds until each waiting ball drops in
  graceLeft = 0;        // multiball: balls lost this early drop straight back in
  act = 0;              // which act is on; past 3 the show runs again, a bit longer
  bumps = 0;            // bumper hits in this act
  finaleLeft = 0;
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
  events: Event[] = [];
  picks = 0;            // prizes won and not picked yet
  prizes: Partial<Record<PrizeId, number>> = {};
  offer: PrizeId[] = [];
  postLeft = 0;         // bounces left in the spring post
  constructor(public prizeNight = false) {
    const t = buildTable();
    this.walls = t.walls; this.slings = t.slings; this.targets = t.targets; this.bumpers = t.bumpers; this.rollovers = t.rollovers; this.flippers = t.flippers;
    this.resetBall();
  }
  resetBall() { this.ball = { x: 367, y: 640, vx: 0, vy: 0 }; this.inLane = true; this.charge = 0; this.charging = false; }
  /** The act on now, with how far along it is. */
  get show() {
    const a = ACTS[this.act % ACTS.length], need = a.goal === 'bumpers' ? a.need + 6 * Math.floor(this.act / ACTS.length) : a.need;
    const done = a.goal === 'bumpers' ? this.bumps : a.goal === 'targets' ? this.targetHit.filter(Boolean).length : this.rollovers.filter(r => r.lit).length;
    return { ...a, n: this.act % ACTS.length, need, done: Math.min(done, need) };
  }
  private has(id: PrizeId) { return this.prizes[id] ?? 0; }
  /** Prize Night: each full show moves on to the next night, and the table gets steeper. */
  get night() { return 1 + Math.floor(this.act / ACTS.length); }
  private get pull() { return G * (this.prizeNight && !this.inLane ? 1 + 0.16 * Math.min(6, this.night - 1) : 1); }
  get maxMult() { return 5 + this.has('stars'); }
  /** Time to pick: a prize is waiting and so is the ball. */
  get choosing() {
    if (!this.picks || !this.inLane || this.over || this.charging || this.ball.y < 630) return false;
    if (!this.offer.length) {
      const pool = PRIZES.filter(p => this.has(p.id) < p.max);
      while (this.offer.length < 3 && pool.length) this.offer.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0].id);
      if (!this.offer.length) { this.picks = 0; return false; }   // every prize is already on the table
    }
    return true;
  }
  take(id: PrizeId) {
    if (!this.picks || !this.offer.includes(id)) return false;
    this.picks--; this.offer = []; this.prizes[id] = this.has(id) + 1;
    if (id === 'flippers') for (const f of this.flippers) f.len += 3;
    if (id === 'post') this.postLeft += POST.uses;
    if (id === 'stars') this.mult++;
    if (id === 'ball') this.ballsLeft++;
    if (id === 'targets') for (const t of this.targets) { t.a.y -= 5; t.b.y += 5; }
    return true;
  }
  get ballsInPlay() { return 1 + this.extras.length + this.queue.length; }
  private progress(goal: Act['goal'], finished: boolean) {
    const a = this.show;
    if (a.goal !== goal || !finished) return;
    this.add(ACT_BONUS); this.events.push({ type: 'act', i: a.n, reward: a.reward });
    this.act++; this.bumps = 0; if (this.prizeNight) this.picks++;
    if (a.reward === 'save') { this.saveLeft = Math.max(this.saveLeft, 12); return; }
    const want = a.reward === 'finale' ? 3 : 2;
    for (let i = 0, n = want - this.ballsInPlay; i < n; i++) this.queue.push(0.6 + i * 0.9);
    this.graceLeft = 10;
    if (a.reward === 'finale') this.finaleLeft = FINALE_TIME;
  }
  private dropIn(): Ball { this.events.push({ type: 'ballIn' }); return { x: 90 + Math.random() * 30, y: 130, vx: 60 + Math.random() * 60, vy: 0 }; }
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
    if (!this.saveUsed) this.saveLeft = SAVE_TIME + 10 * this.has('saver');
    if (this.has('twin')) { this.queue.push(2.5); this.graceLeft = Math.max(this.graceLeft, 6); }
    this.events.push({ type: 'launch', power });
  }

  step(dt: number) {
    if (this.over) return;
    this.time += dt;
    if (this.charging) this.charge = Math.min(1, this.charge + dt * 1.1);
    this.saveLeft = Math.max(0, this.saveLeft - dt);
    for (const b of this.bumpers) b.flash = Math.max(0, b.flash - dt);
    for (const r of this.rollovers) r.flash = Math.max(0, r.flash - dt);
    this.graceLeft = Math.max(0, this.graceLeft - dt);
    if (this.finaleLeft > 0) { this.finaleLeft = Math.max(0, this.finaleLeft - dt); if (!this.finaleLeft) this.events.push({ type: 'finaleEnd' }); }
    if (this.queue.length) { this.queue = this.queue.map(t => t - dt); if (this.queue[0] <= 0) { this.queue.shift(); this.extras.push(this.dropIn()); } }
    const h = dt / SUB;
    for (let i = 0; i < SUB; i++) this.sub(h);
    // a ball resting on the plunger sits still
    if (this.inLane && this.ball.y > 640) { this.ball.y = 640; this.ball.vy = Math.min(0, this.ball.vy); this.ball.vx = 0; this.ball.x = 367; }
    // stuck somewhere? give it a gentle nudge
    for (const b of this.inLane ? this.extras : [this.ball, ...this.extras]) {
      const held = this.flippers.some(f => f.pressed && Math.hypot(b.x - f.px, b.y - f.py) < f.len + 20);
      b.stuck = Math.hypot(b.vx, b.vy) < 15 && !held ? (b.stuck ?? 0) + dt : 0;
      if (b.stuck > 2.5) { b.vy -= 300; b.vx += (Math.random() - 0.5) * 200; b.stuck = 0; }
    }
    // drain
    this.extras = this.extras.filter(b => b.y <= H + 30 || this.lost());
    if (this.ball.y > H + 30) {
      if (!this.extras.length && !this.queue.length) this.drain();
      else {
        // others are still in play: one of them carries on as the main ball
        this.lost(); this.ball = this.extras.shift() ?? (this.queue.shift(), this.dropIn());
      }
    }
  }

  /** A multiball ball went down the drain: early on it comes back, later it's just gone. */
  private lost() { if (this.graceLeft > 0) this.queue.push(0.7); else this.events.push({ type: 'ballOut' }); return false; }

  private sub(h: number) {
    for (const f of this.flippers) {
      const target = f.pressed ? f.up : f.rest, speed = 26;
      const d = target - f.a, prev = f.a;
      const stepA = Math.sign(d) * Math.min(Math.abs(d), speed * h);
      f.a += stepA; f.w = (f.a - prev) / h;
    }
    this.move(h);
    if (!this.extras.length) return;
    const main = this.ball, lane = this.inLane; this.inLane = false;
    for (const e of this.extras) { this.ball = e; this.move(h); }
    this.ball = main; this.inLane = lane;
    // balls knock each other
    const all = [main, ...this.extras];
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const p = all[i], q = all[j], dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy);
      if (d >= BALL_R * 2 || d === 0) continue;
      const nx = dx / d, ny = dy / d, push = BALL_R - d / 2, k = (p.vx - q.vx) * nx + (p.vy - q.vy) * ny;
      p.x -= nx * push; p.y -= ny * push; q.x += nx * push; q.y += ny * push;
      if (k > 0) { p.vx -= k * nx; p.vy -= k * ny; q.vx += k * nx; q.vy += k * ny; }
    }
  }
  private move(h: number) {
    const b = this.ball;
    b.vy += this.pull * h;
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
        if (bp.flash < 0.05) { bp.flash = 0.18; this.add(this.bumperPts(i)); this.events.push({ type: 'bumper', i }); this.bumps++; this.progress('bumpers', this.bumps >= this.show.need); }
      }
    }
    for (const f of this.flippers) this.hitFlipper(f);
    if (this.postLeft > 0 && Math.hypot(b.x - POST.x, b.y - POST.y) < POST.r + BALL_R && b.vy > 0) {
      this.postLeft--; b.y = POST.y - POST.r - BALL_R; b.vy = -760; b.vx = (Math.random() < 0.5 ? -1 : 1) * (60 + Math.random() * 90);
      this.events.push({ type: 'post', left: this.postLeft });
    }
    for (let i = 0; i < this.rollovers.length; i++) {
      const r = this.rollovers[i];
      if (Math.hypot(b.x - r.x, b.y - r.y) < 18 && r.flash === 0) {
        r.flash = 0.5;
        if (!r.lit) { r.lit = true; this.add(500); this.events.push({ type: 'rollover', i }); }
        else this.add(50);
        if (this.rollovers.every(q => q.lit)) {
          this.mult = Math.min(this.maxMult, this.mult + 1);
          for (const q of this.rollovers) q.lit = false;
          this.add(2000);
          this.events.push({ type: 'lanes', mult: this.mult });
          this.progress('stars', true);
        }
      }
    }
  }
  bumperPts(i: number) { return this.bumpers[i].pts + 100 * this.has('bumpers'); }
  get targetPts() { return 750 * (1 + this.has('targets')); }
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
      if (!this.targetHit[i]) { this.targetHit[i] = true; this.add(this.targetPts); this.events.push({ type: 'target', i }); }
      if (this.targetHit.every(Boolean)) {
        this.targetHit = [false, false, false]; this.add(5000 * (1 + this.has('targets'))); this.saveLeft = Math.max(this.saveLeft, 6);
        this.events.push({ type: 'targets' });
        this.progress('targets', true);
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
  private add(p: number) { this.score += p * this.mult * (this.finaleLeft > 0 ? 2 : 1); }
  private drain() {
    if (this.saveLeft > 0) { this.saveLeft = 0; this.saveUsed = true; this.resetBall(); this.events.push({ type: 'save' }); return; }
    this.ballsLeft--;
    this.events.push({ type: 'drain', left: this.ballsLeft });
    if (this.ballsLeft <= 0) { this.over = true; this.events.push({ type: 'over' }); return; }
    if (this.prizeNight) this.picks++;
    this.ballNo++; this.saveUsed = false;   // lit stars and the multiplier carry over to the next ball
    this.resetBall();
  }
  drainEvents() { const e = this.events; this.events = []; return e; }
}
