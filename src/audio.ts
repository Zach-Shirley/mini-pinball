// All sound is synthesised with Web Audio: no audio files.
// Music: an original carnival-night waltz on a little calliope, with oom-pah-pah bass.

import { saved } from './storage';

let ctx: AudioContext | null = null;
let master: GainNode, sfxBus: GainNode, musicBus: GainNode, verb: ConvolverNode;
const KEY = 'mini-pinball';
const prefs = { music: saved.getItem(`${KEY}.music`) !== '0', sfx: saved.getItem(`${KEY}.sfx`) !== '0' };
const MUSIC_VOL = 0.32;

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 0.85; master.connect(ctx.destination);
  verb = ctx.createConvolver();
  const len = ctx.sampleRate * 2.5, buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.5); }
  verb.buffer = buf;
  const wet = ctx.createGain(); wet.gain.value = 0.4; verb.connect(wet).connect(master);
  sfxBus = ctx.createGain(); sfxBus.gain.value = prefs.sfx ? 0.8 : 0; sfxBus.connect(master);
  musicBus = ctx.createGain(); musicBus.gain.value = prefs.music ? MUSIC_VOL : 0; musicBus.connect(master); musicBus.connect(verb);
  return ctx;
}
export function unlock() {
  const c = ensure();
  if (c && c.state === 'suspended') c.resume();
  if (c && !timer) startMusic();
}
export const getPrefs = () => ({ ...prefs });
export function setMusic(on: boolean) {
  prefs.music = on; saved.setItem(`${KEY}.music`, on ? '1' : '0');
  if (ctx) musicBus.gain.setTargetAtTime(on ? MUSIC_VOL : 0, ctx.currentTime, 0.1);
}
export function setSfx(on: boolean) {
  prefs.sfx = on; saved.setItem(`${KEY}.sfx`, on ? '1' : '0');
  if (ctx) sfxBus.gain.setTargetAtTime(on ? 0.8 : 0, ctx.currentTime, 0.05);
}

const mtof = (m: number) => 440 * 2 ** ((m - 69) / 12);
function tone(bus: AudioNode, t: number, f: number, vol: number, dur: number, type: OscillatorType = 'sine', f2?: number) {
  const c = ctx!;
  const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(bus); o.start(t); o.stop(t + dur + 0.05);
}
// music-box tine: sine plus a bright, fast-decaying overtone
function tine(bus: AudioNode, t: number, f: number, vol: number) {
  tone(bus, t, f, vol, 1.4, 'sine');
  tone(bus, t, f * 4.02, vol * 0.25, 0.25, 'sine');
}
function noiseHit(t: number, vol: number, dur: number, freq: number) {
  const c = ctx!;
  const b = c.createBuffer(1, c.sampleRate * dur, c.sampleRate);
  const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const n = c.createBufferSource(); n.buffer = b;
  const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq;
  const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  n.connect(f).connect(g).connect(sfxBus); n.start(t);
}

export type Sfx = 'bumper' | 'sling' | 'flip' | 'wall' | 'rollover' | 'lanes' | 'target' | 'targets' | 'launch' | 'save' | 'drain' | 'over' | 'click' | 'best' | 'ball';
let bumpRun = 0;
export function sfx(kind: Sfx, x = 0) {
  const c = ensure(); if (!c || !prefs.sfx) return;
  const t = c.currentTime + 0.005;
  switch (kind) {
    case 'bumper': { const m = 72 + [0, 4, 7, 12][bumpRun++ % 4] + x * 2; tone(sfxBus, t, mtof(m), 0.08, 0.12, 'square'); tone(sfxBus, t, 180, 0.1, 0.08, 'sine', 60); break; }
    case 'sling': tone(sfxBus, t, 320, 0.08, 0.08, 'square', 900); noiseHit(t, 0.06, 0.05, 2500); break;
    case 'flip': noiseHit(t, 0.05, 0.04, 400 + x * 100); tone(sfxBus, t, 110, 0.05, 0.05, 'triangle', 70); break;
    case 'wall': noiseHit(t, Math.min(0.06, x / 12000), 0.03, 1200); break;
    case 'rollover': tine(sfxBus, t, mtof(84 + x * 3), 0.06); break;
    case 'lanes': [72, 76, 79, 84].forEach((m, i) => tone(sfxBus, t + i * 0.06, mtof(m), 0.06, 0.16, 'square')); break;
    case 'target': tone(sfxBus, t, mtof(67 + x * 4), 0.08, 0.15, 'triangle'); noiseHit(t, 0.05, 0.04, 3000); break;
    case 'targets': [67, 71, 74, 79, 83].forEach((m, i) => tone(sfxBus, t + i * 0.07, mtof(m), 0.07, 0.2, 'triangle')); break;
    case 'launch': noiseHit(t, 0.1, 0.25, 700); tone(sfxBus, t, 140, 0.1, 0.25, 'sawtooth', 380); break;
    case 'save': [79, 76, 79, 84].forEach((m, i) => tine(sfxBus, t + i * 0.08, mtof(m), 0.06)); break;
    case 'drain': tone(sfxBus, t, 440, 0.08, 0.7, 'triangle', 110); break;
    case 'over': [67, 63, 60, 55].forEach((m, i) => tone(sfxBus, t + i * 0.22, mtof(m), 0.07, 0.3, 'triangle')); break;
    case 'best': [72, 76, 79, 84, 88].forEach((m, i) => tine(sfxBus, t + 0.6 + i * 0.1, mtof(m), 0.07)); break;
    case 'ball': tone(sfxBus, t, mtof(79), 0.05, 0.1, 'square'); tone(sfxBus, t + 0.1, mtof(84), 0.05, 0.14, 'square'); break;
    case 'click': tone(sfxBus, t, mtof(84), 0.04, 0.06, 'square'); break;
  }
}

// ---- music: a waltz in F major (3/4, eighth-note grid), calliope lead ----
let timer = 0, step = 0, next = 0, playing = false;
const BPM = 150;
export function setPlaying(on: boolean) { playing = on; }
// F – C – Dm – Bb – F – C – Bb C – F
const ROOTS = [41, 36, 38, 34, 41, 36, 34, 41];
const THIRD = [4, 4, 3, 4, 4, 4, 4, 4];
const LEAD = [
  [72, -1, 77, -1, 81, 79], [76, -1, 72, -1, 79, -1], [77, -1, 74, -1, 81, 77], [74, -1, 77, -1, 82, 81],
  [81, -1, 79, 77, 76, 77], [79, -1, 76, -1, 72, -1], [74, 77, 82, -1, 79, 76], [77, -1, -1, -1, 72, -1],
];
function calliope(t: number, f: number, vol: number, dur: number) {
  tone(musicBus, t, f, vol, dur, 'square');
  tone(musicBus, t, f * 2.005, vol * 0.4, dur * 0.8, 'triangle');
}
function scheduleStep(t: number, s: number) {
  const bar = Math.floor(s / 6) % 8, pos = s % 6, cyc = Math.floor(s / 48);
  const r = ROOTS[bar];
  if (pos === 0) { tone(musicBus, t, mtof(r), 0.09, 0.3, 'triangle'); tone(musicBus, t, 110, 0.08, 0.1, 'sine', 50); }
  if (pos === 2 || pos === 4) { tone(musicBus, t, mtof(r + 12 + THIRD[bar]), 0.035, 0.14, 'triangle'); tone(musicBus, t, mtof(r + 19), 0.03, 0.14, 'triangle'); }
  if (playing && pos % 2 === 1) noiseHit(t, 0.01, 0.03, 6500);
  const n = LEAD[bar][pos];
  if (n > 0 && (playing || cyc % 2 === 0)) calliope(t, mtof(n), 0.02, 0.22);
}
function startMusic() {
  const c = ctx!;
  next = c.currentTime + 0.1;
  timer = window.setInterval(() => {
    if (c.state !== 'running') return;
    while (next < c.currentTime + 0.25) { scheduleStep(next, step++); next += 60 / BPM / 2; }
  }, 40);
}
document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) ctx.suspend(); else { ctx.resume(); next = ctx.currentTime + 0.1; }
});
