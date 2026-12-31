import './style.css';
import { ACTS, FINALE_TIME, POST, PRIZES, Table, W as TW, H as TH, BALL_R, LANE_X, type Event } from './engine';
import { getPrefs, setMusic, setPlaying, setSfx, sfx, unlock } from './audio';
import { HeldKeys, LEFT, PLUNGE, RIGHT } from './keys';
import { saved } from './storage';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const cv = $<HTMLCanvasElement>('scene');
const g = cv.getContext('2d')!;
const best = {
  get score() { return Number(saved.getItem('mini-pinball.best') || 0); },
  set score(v: number) { saved.setItem('mini-pinball.best', String(v)); },
  get prize() { return Number(saved.getItem('mini-pinball.prizeBest') || 0); },
  set prize(v: number) { saved.setItem('mini-pinball.prizeBest', String(v)); },
  get night() { return Number(saved.getItem('mini-pinball.bestNight') || 0); },
  set night(v: number) { saved.setItem('mini-pinball.bestNight', String(v)); },
  get games() { return Number(saved.getItem('mini-pinball.games') || 0); },
  set games(v: number) { saved.setItem('mini-pinball.games', String(v)); },
};

let table = new Table();
let demo = true;               // the menu plays itself behind the panel
let state: 'menu' | 'play' | 'pick' | 'paused' | 'over' = 'menu';
let last = performance.now(), acc = 0, clock = 0;
let shake = 0;
const pops: { x: number; y: number; text: string; t: number; color: string }[] = [];
let W = 0, H = 0, S = 1, ox = 0, oy = 0, dpr = 1;

function resize() {
  dpr = Math.min(2, devicePixelRatio || 1);
  W = innerWidth; H = innerHeight;
  cv.width = W * dpr; cv.height = H * dpr;
  cv.style.width = `${W}px`; cv.style.height = `${H}px`;
  const top = 54;   // room for the HUD
  S = Math.min((W - 16) / (TW + 20), (H - top - 10) / (TH + 10));
  ox = (W - TW * S) / 2;
  oy = top + (H - top - 10 - TH * S) / 2;
}
addEventListener('resize', resize); resize();
const X = (x: number) => ox + x * S;
const Y = (y: number) => oy + y * S;

// ---------- drawing ----------
const BUMPER_COLORS = ['#ff4f8a', '#3fc6ff', '#ffcc3a', '#8dff9a', '#8dff9a'];
function drawBackground() {
  const bg = g.createRadialGradient(W / 2, H * 0.3, 10, W / 2, H * 0.3, Math.max(W, H));
  bg.addColorStop(0, '#3a1a5a'); bg.addColorStop(1, '#0d0618');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  // stars
  for (let i = 0; i < 70; i++) {
    const sx = ((i * 7919) % 1000) / 1000 * W, sy = ((i * 104729) % 1000) / 1000 * H;
    const tw = 0.4 + 0.6 * Math.abs(Math.sin(clock * 1.3 + i));
    g.fillStyle = `rgba(255,240,220,${0.25 * tw})`; g.fillRect(sx, sy, 2, 2);
  }
}
function tablePath() {
  g.beginPath();
  g.moveTo(X(20), Y(TH + 10)); g.lineTo(X(20), Y(205));
  g.arc(X(201), Y(205), 181 * S, Math.PI, Math.PI * 2);
  g.lineTo(X(382), Y(TH + 10)); g.closePath();
}
function drawTable() {
  // playfield: a circus tent of rays from the top
  g.save(); tablePath(); g.clip();
  const f = g.createLinearGradient(0, Y(0), 0, Y(TH));
  f.addColorStop(0, '#2b1650'); f.addColorStop(1, '#170a2c');
  g.fillStyle = f; g.fillRect(X(0), Y(0), TW * S, TH * S + 20);
  for (let i = 0; i < 18; i++) {
    if (i % 2) continue;
    const a0 = Math.PI * (0.05 + i / 18 * 0.9), a1 = Math.PI * (0.05 + (i + 1) / 18 * 0.9);
    g.fillStyle = 'rgba(255,79,138,0.06)';
    g.beginPath(); g.moveTo(X(186), Y(40));
    g.lineTo(X(186) + Math.cos(a0) * 900 * S, Y(40) + Math.sin(a0) * 900 * S);
    g.lineTo(X(186) + Math.cos(a1) * 900 * S, Y(40) + Math.sin(a1) * 900 * S); g.fill();
  }
  // plunger lane floor
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(X(LANE_X), Y(150), (382 - LANE_X) * S, TH * S);
  // multiplier lights
  const over = Math.max(0, table.mult - 5), labels = [2, 3, 4, 5].map(n => `×${n + over}`);
  g.font = `900 ${13 * S}px ui-rounded, system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  labels.forEach((l, i) => {
    const lit = table.mult >= i + 2, x = X(126 + i * 40), y = Y(410);
    g.fillStyle = lit ? '#ffcc3a' : 'rgba(255,255,255,0.1)';
    if (lit) { g.shadowColor = '#ffcc3a'; g.shadowBlur = 12 * S; }
    g.beginPath(); g.ellipse(x, y, 16 * S, 11 * S, 0, 0, 7); g.fill(); g.shadowBlur = 0;
    g.fillStyle = lit ? '#2a1a04' : 'rgba(255,255,255,0.35)'; g.fillText(l, x, y + 1);
  });
  // the show: which act is on, how far along, and what it brings
  if (state !== 'menu') {
    const a = table.show, fin = table.finaleLeft > 0, mid = X(186), big = fin || table.ballsInPlay > 1;
    g.fillStyle = 'rgba(255,255,255,0.6)'; g.font = `800 ${11 * S}px ui-rounded, system-ui, sans-serif`;
    g.fillText(fin ? 'GRAND FINALE' : table.prizeNight ? `NIGHT ${table.night} · ACT ${a.n + 1}` : `ACT ${a.n + 1} OF ${ACTS.length}`, mid, Y(446));
    g.fillStyle = fin && Math.sin(clock * 10) > 0 ? '#ffcc3a' : '#fff'; g.font = `900 ${17 * S}px ui-rounded, system-ui, sans-serif`;
    g.fillText(fin ? 'Double points!' : a.name, mid, Y(467));
    const part = fin ? table.finaleLeft / FINALE_TIME : a.done / a.need;
    g.fillStyle = 'rgba(255,255,255,0.14)'; g.beginPath(); g.roundRect(X(131), Y(482), 110 * S, 9 * S, 5 * S); g.fill();
    if (part > 0) { g.fillStyle = fin ? '#ff4f8a' : '#ffcc3a'; g.beginPath(); g.roundRect(X(131), Y(482), Math.max(9, 110 * part) * S, 9 * S, 5 * S); g.fill(); }
    g.fillStyle = '#7dffb0'; g.font = `800 ${12 * S}px ui-rounded, system-ui, sans-serif`;
    g.fillText(fin ? '' : `wins ${table.prizeNight ? 'a prize and ' : ''}${a.reward === 'save' ? 'a ball saver' : a.reward === 'two' ? 'a second ball' : 'the grand finale'}`, mid, Y(507));
    const notes = table.picks ? `🎁 ×${table.picks} next launch` : big && !fin ? `${table.ballsInPlay} balls!` : '';
    if (notes) { g.fillStyle = '#ffcc3a'; g.font = `900 ${15 * S}px ui-rounded, system-ui, sans-serif`; g.fillText(notes, mid, Y(527)); }
  }
  // ball save light
  const saving = table.saveLeft > 0 && (table.saveLeft > 2 || Math.sin(clock * 20) > 0);
  g.fillStyle = saving ? '#7dffb0' : 'rgba(255,255,255,0.08)';
  if (saving) { g.shadowColor = '#7dffb0'; g.shadowBlur = 14 * S; }
  g.beginPath(); g.roundRect(X(160), Y(650), 52 * S, 18 * S, 9 * S); g.fill(); g.shadowBlur = 0;
  g.fillStyle = saving ? '#05301a' : 'rgba(255,255,255,0.3)'; g.font = `900 ${10 * S}px ui-rounded, system-ui, sans-serif`;
  g.fillText('SAVE', X(186), Y(659.5));
  g.restore();

  // slingshots: filled triangles with a bright rubber edge
  for (const s of table.slings) {
    const cx = s.a.x;
    g.fillStyle = 'rgba(255,79,138,0.35)';
    g.beginPath(); g.moveTo(X(s.a.x), Y(s.a.y)); g.lineTo(X(s.b.x), Y(s.b.y)); g.lineTo(X(cx), Y(s.b.y - 18)); g.closePath(); g.fill();
    const hot = slingFlash[s.id!] > 0;
    g.strokeStyle = hot ? '#fff' : '#ff4f8a'; g.lineWidth = 5 * S; g.lineCap = 'round';
    g.beginPath(); g.moveTo(X(s.a.x), Y(s.a.y)); g.lineTo(X(s.b.x), Y(s.b.y)); g.stroke();
  }
  // walls
  g.strokeStyle = '#d9c8ff'; g.lineWidth = 4 * S; g.lineCap = 'round';
  for (const w of table.walls) { g.beginPath(); g.moveTo(X(w.a.x), Y(w.a.y)); g.lineTo(X(w.b.x), Y(w.b.y)); g.stroke(); }
  if (!table.inLane) { g.strokeStyle = 'rgba(217,200,255,0.5)'; g.beginPath(); g.moveTo(X(table.gate.a.x), Y(table.gate.a.y)); g.lineTo(X(table.gate.b.x), Y(table.gate.b.y)); g.stroke(); }
  // chasing bulbs along the arch
  for (let i = 0; i <= 24; i++) {
    const a = Math.PI + Math.PI * i / 24, on = (Math.floor(clock * 6) + i) % 3 === 0;
    const bx = X(201 + Math.cos(a) * 192), by = Y(205 + Math.sin(a) * 192);
    g.fillStyle = on ? '#ffe28a' : 'rgba(255,226,138,0.25)';
    if (on) { g.shadowColor = '#ffcc3a'; g.shadowBlur = 8 * S; }
    g.beginPath(); g.arc(bx, by, 3 * S, 0, 7); g.fill(); g.shadowBlur = 0;
  }
  // star lanes
  table.rollovers.forEach((r, i) => {
    const glow = r.lit || r.flash > 0;
    star(X(r.x), Y(r.y), 9 * S, glow ? '#ffcc3a' : 'rgba(255,255,255,0.15)', glow);
    void i;
  });
  // targets
  table.targets.forEach((s, i) => {
    const lit = table.targetHit[i];
    g.fillStyle = lit ? '#7dffb0' : '#ff8a3a';
    if (lit) { g.shadowColor = '#7dffb0'; g.shadowBlur = 10 * S; }
    g.beginPath(); g.roundRect(X(s.a.x - 2), Y(s.a.y), 8 * S, (s.b.y - s.a.y) * S, 3 * S); g.fill(); g.shadowBlur = 0;
  });
  // bumpers
  table.bumpers.forEach((b, i) => {
    const hot = b.flash > 0, c = BUMPER_COLORS[i];
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.arc(X(b.x + 3), Y(b.y + 4), b.r * S, 0, 7); g.fill();
    g.fillStyle = hot ? '#ffffff' : c;
    if (hot) { g.shadowColor = c; g.shadowBlur = 26 * S; }
    g.beginPath(); g.arc(X(b.x), Y(b.y), (b.r + (hot ? 2 : 0)) * S, 0, 7); g.fill(); g.shadowBlur = 0;
    g.fillStyle = 'rgba(20,8,36,0.8)'; g.beginPath(); g.arc(X(b.x), Y(b.y), b.r * 0.62 * S, 0, 7); g.fill();
    star(X(b.x), Y(b.y), b.r * 0.42 * S, hot ? '#fff' : c, false);
  });
  // what to aim for in this act
  if (state !== 'menu' && !table.finaleLeft) {
    const beat = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(clock * 5)), goal = table.show.goal;
    g.strokeStyle = g.fillStyle = `rgba(255,240,170,${beat})`; g.lineWidth = 2.5 * S;
    if (goal === 'bumpers') for (const b of table.bumpers) { g.beginPath(); g.arc(X(b.x), Y(b.y), (b.r + 7) * S, 0, 7); g.stroke(); }
    if (goal === 'targets') table.targets.forEach((s, i) => { if (table.targetHit[i]) return; const y = (s.a.y + s.b.y) / 2, x = 38 + 4 * Math.sin(clock * 5); g.beginPath(); g.moveTo(X(x), Y(y)); g.lineTo(X(x + 13), Y(y - 8)); g.lineTo(X(x + 13), Y(y + 8)); g.closePath(); g.fill(); });
    if (goal === 'stars') for (const r of table.rollovers) if (!r.lit) { g.beginPath(); g.arc(X(r.x), Y(r.y), 15 * S, 0, 7); g.stroke(); }
  }
  // plunger
  const py = 652 + table.charge * 30;
  g.fillStyle = '#9a8ab8'; g.fillRect(X(360), Y(py), 14 * S, (TH + 10 - py) * S);
  g.fillStyle = '#ff4f8a'; g.beginPath(); g.roundRect(X(357), Y(py - 4), 20 * S, 8 * S, 3 * S); g.fill();
  // flippers
  for (const fl of table.flippers) {
    const ex = fl.px + Math.cos(fl.a) * fl.len, ey = fl.py + Math.sin(fl.a) * fl.len;
    const nx = -Math.sin(fl.a), ny = Math.cos(fl.a);
    g.fillStyle = fl.pressed ? '#fff0a0' : '#ffcc3a';
    g.beginPath();
    g.arc(X(fl.px), Y(fl.py), 9 * S, fl.a + Math.PI / 2, fl.a - Math.PI / 2);
    g.lineTo(X(ex + nx * -5), Y(ey + ny * -5));
    g.arc(X(ex), Y(ey), 5 * S, fl.a - Math.PI / 2, fl.a + Math.PI / 2);
    g.closePath(); g.fill();
    g.fillStyle = '#ff4f8a'; g.beginPath(); g.arc(X(fl.px), Y(fl.py), 3.5 * S, 0, 7); g.fill();
  }
  // the spring post, with a pip for each bounce it has left
  if (table.postLeft > 0) {
    g.fillStyle = '#7dffb0'; g.shadowColor = '#7dffb0'; g.shadowBlur = 12 * S;
    g.beginPath(); g.arc(X(POST.x), Y(POST.y), POST.r * S, 0, 7); g.fill(); g.shadowBlur = 0;
    g.fillStyle = '#05301a'; g.font = `900 ${11 * S}px ui-rounded, system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(table.postLeft), X(POST.x), Y(POST.y) + 1);
  }
  // ball
  for (const b of [table.ball, ...table.extras]) {
    const bg = g.createRadialGradient(X(b.x - 3), Y(b.y - 3), 1, X(b.x), Y(b.y), BALL_R * S);
    bg.addColorStop(0, '#ffffff'); bg.addColorStop(0.5, '#c8c8d8'); bg.addColorStop(1, '#5a5670');
    g.fillStyle = bg; g.beginPath(); g.arc(X(b.x), Y(b.y), BALL_R * S, 0, 7); g.fill();
  }
}
function star(x: number, y: number, r: number, color: string, glow: boolean) {
  g.fillStyle = color;
  if (glow) { g.shadowColor = color; g.shadowBlur = 12; }
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  g.closePath(); g.fill(); g.shadowBlur = 0;
}
const slingFlash = [0, 0];

function draw() {
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawBackground();
  g.save();
  if (shake > 0) g.translate((Math.random() - 0.5) * 8 * shake, (Math.random() - 0.5) * 8 * shake);
  drawTable();
  g.font = `900 ${14 * S}px ui-rounded, system-ui, sans-serif`; g.textAlign = 'center';
  for (const p of pops) { g.globalAlpha = Math.max(0, 1 - p.t / 0.9); g.fillStyle = p.color; g.fillText(p.text, X(p.x), Y(p.y - p.t * 40)); }
  g.globalAlpha = 1;
  g.restore();
}

// ---------- the loop ----------
const STEP = 1 / 120;
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  clock += dt;
  if (state === 'play' || state === 'menu' || state === 'over') {
    acc += dt;
    while (acc >= STEP) {
      if (demo) demoBot();
      table.step(STEP);
      acc -= STEP;
    }
    handle(table.drainEvents());
    if (state === 'play' && table.choosing) openBooth();
  }
  shake = Math.max(0, shake - dt * 3);
  slingFlash[0] = Math.max(0, slingFlash[0] - dt); slingFlash[1] = Math.max(0, slingFlash[1] - dt);
  for (const p of pops) p.t += dt;
  while (pops.length && pops[0].t > 0.9) pops.shift();
  if (state === 'play') { hud(); hints(dt); }
  draw();
  requestAnimationFrame(frame);
}

let demoHold = 0;
function demoBot() {
  const t = table, b = t.ball;
  if (t.over) { table = new Table(); return; }
  if (t.inLane) { if (!t.charging) t.plunge(true); else if (t.charge > 0.55 + Math.random() * 0.4) t.plunge(false); return; }
  if (t.extras.length) { const low = [b, ...t.extras].filter(q => q.y > 545 && q.y < 620 && q.vy > -50); t.flip(-1, low.some(q => q.x < 190)); t.flip(1, low.some(q => q.x >= 182)); return; }
  demoHold = Math.hypot(b.vx, b.vy) < 40 && b.y > 540 ? demoHold + 1 : 0;
  const near = b.y > 545 && b.y < 620 && b.vy > -50 && demoHold < 40;
  t.flip(-1, near && b.x < 190); t.flip(1, near && b.x >= 182);
}

function handle(events: Event[]) {
  const quiet = demo;
  for (const e of events) {
    switch (e.type) {
      case 'bumper': { const bp = table.bumpers[e.i]; if (!quiet) sfx('bumper', e.i); pop(bp.x, bp.y - 30, `+${table.bumperPts(e.i) * table.mult}`, '#fff'); break; }
      case 'sling': slingFlash[e.side] = 0.12; if (!quiet) sfx('sling'); break;
      case 'flip': if (!quiet && !table.inLane) flips++; if (!quiet) sfx('flip', e.side); break;
      case 'wall': if (!quiet) sfx('wall', e.speed); break;
      case 'rollover': { const r = table.rollovers[e.i]; if (!quiet) sfx('rollover', e.i); pop(r.x, r.y + 18, '★', '#ffcc3a'); break; }
      case 'lanes': if (!quiet) { sfx('lanes'); if (!events.some(x => x.type === 'act')) banner(`Stars lit! ×${e.mult}`); } break;
      case 'target': { const s = table.targets[e.i]; if (!quiet) sfx('target', e.i); pop(50, (s.a.y + s.b.y) / 2, `+${table.targetPts * table.mult}`, '#7dffb0'); break; }
      case 'targets': if (!quiet) { sfx('targets'); if (!events.some(x => x.type === 'act')) banner(`Targets! +${table.prizes.targets ? '10,000' : '5,000'}`); } break;
      case 'launch': if (!quiet) sfx('launch'); break;
      case 'act': if (!quiet) {
        sfx('lanes'); shake = 0.3;
        banner(e.reward === 'finale' ? 'Grand finale!' : e.reward === 'two' ? 'Two balls!' : 'Ball saver on!');
        break;
      } break;
      case 'ballIn': if (!quiet) sfx('ball'); break;
      case 'ballOut': if (!quiet) { sfx('drain'); shake = 0.25; } break;
      case 'finaleEnd': if (!quiet) banner(table.prizeNight ? `Night ${table.night}! Steeper table` : 'What a show!'); break;
      case 'post': if (!quiet) { sfx('save'); pop(POST.x, POST.y - 22, 'Boing!', '#7dffb0'); } break;
      case 'save': if (!quiet) { sfx('save'); banner('Ball saved!'); } break;
      case 'drain': if (!quiet) { sfx('drain'); shake = 0.6; if (e.left > 0) { banner(e.left === 1 ? 'Last ball!' : `Ball ${table.ballNo}`); setTimeout(() => state === 'play' && sfx('ball'), 600); } } break;
      case 'over': if (!quiet) gameOver(); break;
    }
  }
}
// short tips in the first few games, one at a time
let flips = 0, showT = 0;
function hints(dt: number) {
  const touch = matchMedia('(pointer: coarse)').matches;
  let text = '';
  if (best.games < 3 && table.ballNo === 1) {
    if (table.inLane) { if (!table.charging && table.ball.y > 630) text = 'Hold to pull the plunger, let go to launch'; }
    else if (flips < 4 && best.games === 0) text = touch ? 'Tap the left or right side to flip' : '← and → work the flippers';
    else if (showT < 6) { showT += dt; text = `The show: ${table.show.name.toLowerCase()}! ${table.show.goal === 'bumpers' ? 'They have glowing rings.' : ''}`; }
  }
  if ($('hint').textContent !== text) $('hint').textContent = text;
  $('hint').hidden = !text;
}
function pop(x: number, y: number, text: string, color: string) { pops.push({ x, y, text, t: 0, color }); }

function hud() {
  $('score').textContent = table.score.toLocaleString();
  $('mult').textContent = `×${table.mult}`;
  $('balls').textContent = `${table.ballNo} of ${table.ballNo + table.ballsLeft - 1}`;
  const a = table.show, act = table.finaleLeft > 0 ? '<b>Double points!</b>' : `${a.name} <b>${a.done}/${a.need}</b>`;
  if ($('h-act').innerHTML !== act) $('h-act').innerHTML = act;
}
function banner(text: string) { const b = $('banner'); b.textContent = text; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show'); }

// ---------- the prize booth ----------
let pickAt = 0;
const chips = () => PRIZES.filter(p => table.prizes[p.id]).map(p => `<span>${p.icon} ${p.name}${table.prizes[p.id]! > 1 ? ` <b>×${table.prizes[p.id]}</b>` : ''}</span>`).join('');
function openBooth() {
  state = 'pick'; $('hint').hidden = true; keys.clear(); holds.clear(); table.flip(-1, false); table.flip(1, false);
  $('booth-title').textContent = table.picks > 1 ? `Pick a prize (${table.picks} to go)` : 'Pick a prize';
  $('offer').innerHTML = table.offer.map((id, i) => { const p = PRIZES.find(q => q.id === id)!, n = table.prizes[id] ?? 0; return `<button class="prize" type="button" data-id="${id}"><i>${p.icon}</i><b>${p.name}</b><span>${p.text}</span><em>${n ? `You have ${n}` : ''}</em><kbd>${i + 1}</kbd></button>`; }).join('');
  $('owned').innerHTML = chips();
  sfx('targets'); show('booth'); (document.activeElement as HTMLElement | null)?.blur();
  pickAt = performance.now();   // a flipper press still on its way down shouldn't pick for you
}
function pick(i: number) {
  const id = table.offer[i];
  if (state !== 'pick' || !id || performance.now() - pickAt < 350 || !table.take(id)) return;
  sfx('lanes');
  if (table.choosing) return openBooth();
  state = 'play'; hideAll(); last = performance.now(); acc = 0; hud();
  banner(PRIZES.find(p => p.id === id)!.name + '!');
}
$('offer').addEventListener('click', e => { const b = (e.target as HTMLElement).closest('.prize'); if (b) pick([...$('offer').children].indexOf(b)); });

function start(night = table.prizeNight) {
  table = new Table(night); demo = false; pops.length = 0; flips = 0; showT = 0;
  state = 'play'; hideAll();
  $('hud').hidden = false;
  keys.clear(); holds.clear();
  setPlaying(true);
  sfx('ball'); banner('Ball 1');
  last = performance.now(); acc = 0;
  hud();
}
/** Leaving a game from the pause screen keeps a new high score. */
function keepScore() {
  if (!table.prizeNight) { if (table.score > best.score) best.score = table.score; return; }
  if (table.score > best.prize) best.prize = table.score;
  if (table.night > best.night) best.night = table.night;
}
function gameOver() {
  state = 'over'; setPlaying(false); $('hint').hidden = true;
  sfx('over');
  best.games = best.games + 1;
  const score = table.score, prev = table.prizeNight ? best.prize : best.score, isBest = score > prev;
  const night = table.prizeNight ? `You reached night ${table.night}, act ${table.show.n + 1}. ` : '', owned = chips();
  keepScore();
  setTimeout(() => {
    $('end-title').textContent = isBest && prev ? 'New high score!' : 'Game over';
    $('end-score').textContent = score.toLocaleString();
    $('end-owned').innerHTML = owned;
    $('end-text').textContent = night + (isBest ? (prev ? `Beat your old best of ${prev.toLocaleString()}!` : 'Your first score on the board!') : `Your best is ${prev.toLocaleString()}.`);
    if (isBest && prev) sfx('best');
    show('end');
  }, 1000);
}
function pause() { if (state !== 'play') return; state = 'paused'; setPlaying(false); table.flip(-1, false); table.flip(1, false); table.charging = false; show('paused'); }
function resume() { if (state !== 'paused') return; state = 'play'; hideAll(); setPlaying(true); last = performance.now(); acc = 0; keys.clear(); holds.clear(); }

// ---------- overlays ----------
const OVERLAYS = ['menu', 'how', 'booth', 'paused', 'end'];
function show(id: string) {
  for (const o of OVERLAYS) $(o).hidden = o !== id;
  if (id === 'end') (document.activeElement as HTMLElement | null)?.blur();
  else ($(id).querySelector('button') as HTMLElement | null)?.focus({ preventScroll: true });
}
function hideAll() { for (const o of OVERLAYS) $(o).hidden = true; }
function syncToggles() {
  const p = getPrefs();
  $('music-btn').setAttribute('aria-pressed', String(p.music)); $('music-btn').textContent = `♪ Music: ${p.music ? 'On' : 'Off'}`;
  $('sfx-btn').setAttribute('aria-pressed', String(p.sfx)); $('sfx-btn').textContent = `🔊 Sound: ${p.sfx ? 'On' : 'Off'}`;
}
function openMenu() {
  state = 'menu'; setPlaying(false); demo = true;
  table = new Table();
  $('hud').hidden = true; $('hint').hidden = true;
  $('records').textContent = [best.prize && `Prize Night best ${best.prize.toLocaleString()} (night ${best.night})`, best.score && `Classic best ${best.score.toLocaleString()}`].filter(Boolean).join(' · ');
  syncToggles();
  show('menu');
}

const click = (id: string, fn: () => void) => $(id).addEventListener('click', () => { unlock(); sfx('click'); fn(); });
click('play-night', () => start(true));
click('play', () => start(false));
click('how-btn', () => show('how'));
click('how-close', openMenu);
click('pause', pause);
click('resume', resume);
click('restart', () => { keepScore(); start(); });
click('quit', () => { keepScore(); openMenu(); });
click('end-primary', () => start());
click('end-secondary', openMenu);
$('music-btn').addEventListener('click', () => { unlock(); setMusic(!getPrefs().music); syncToggles(); });
$('sfx-btn').addEventListener('click', () => { unlock(); setSfx(!getPrefs().sfx); syncToggles(); sfx('click'); });

// ---------- controls ----------
const keys = new HeldKeys();
function applyInput() {
  if (state !== 'play') return;
  const kl = keys.any(LEFT), kr = keys.any(RIGHT);
  let tl = false, tr = false, tp = false;
  for (const side of holds.values()) { if (table.inLane) tp = true; else if (side < 0) tl = true; else tr = true; }
  table.flip(-1, kl || tl); table.flip(1, kr || tr);
  const wantPlunge = keys.any(PLUNGE) || tp;
  if (wantPlunge !== table.charging) table.plunge(wantPlunge);
}
addEventListener('keydown', e => {
  unlock();
  const k = e.key.toLowerCase();
  if (state === 'play' && [...LEFT, ...RIGHT, ...PLUNGE].includes(k)) {
    e.preventDefault();
    if (e.repeat) return;
    keys.down(e); applyInput();
    return;
  }
  if (state === 'pick') {
    const at = [...$('offer').children].indexOf(document.activeElement as Element), n = table.offer.length;
    if (k >= '1' && k <= '3') { pick(Number(k) - 1); return; }
    if (k.startsWith('arrow')) { e.preventDefault(); const d = k === 'arrowleft' || k === 'arrowup' ? -1 : 1; ($('offer').children[at < 0 ? 0 : (at + d + n) % n] as HTMLElement).focus(); return; }
    if (k === ' ' && at < 0) { e.preventDefault(); return; }
  }
  if (k === 'escape' || k === 'p') {
    if (state === 'play') return pause();
    if (state === 'paused') return resume();
    if (k === 'escape' && !$('how').hidden) return openMenu();
    if (k === 'escape' && !$('end').hidden) return openMenu();
  }
  if (!$('end').hidden && k === 'enter' && document.activeElement === document.body) { e.preventDefault(); $('end-primary').click(); }
});
addEventListener('keyup', e => { keys.up(e); applyInput(); });
// touch / mouse: hold the left or right half; while the ball waits in the lane, hold anywhere to pull the plunger
const holds = new Map<number, number>();
cv.addEventListener('pointerdown', e => { unlock(); if (state !== 'play') return; e.preventDefault(); holds.set(e.pointerId, e.clientX < W / 2 ? -1 : 1); applyInput(); });
for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, e => { if (holds.delete((e as PointerEvent).pointerId)) applyInput(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
addEventListener('blur', () => { keys.clear(); holds.clear(); pause(); });

openMenu();
requestAnimationFrame(frame);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  addEventListener('load', () => navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {}));
}

(window as unknown as Record<string, unknown>).__pin = {
  get table() { return table; },
  get state() { return state; },
  start,
};
