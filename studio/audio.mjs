// Звук ролика: своя музыка, свои эффекты и сведение с голосом. Чужих файлов нет, поэтому авторских претензий быть не может.
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { FFMPEG, run } from './render.mjs';

export const SR = 48000;
const TAU = Math.PI * 2;
const rng = seed => { let a = (seed >>> 0) || 1; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const hz = n => 440 * 2 ** ((n - 69) / 12);
const noise = rng(77);
const N = Float32Array.from({ length: SR * 2 }, () => noise() * 2 - 1); // готовый шум, чтобы не считать каждый раз
const ns = i => N[Math.floor(i) % N.length];

class Bus {
  constructor(sec) { this.n = Math.ceil(sec * SR); this.l = new Float32Array(this.n); this.r = new Float32Array(this.n); }
  put(t, dur, gain, pan, fn) {
    const a = Math.round(t * SR), n = Math.min(Math.round(dur * SR), this.n - a), gl = gain * Math.min(1, 1 - pan), gr = gain * Math.min(1, 1 + pan);
    for (let i = Math.max(0, -a); i < n; i++) { const v = fn(i / SR, i); this.l[a + i] += v * gl; this.r[a + i] += v * gr; }
  }
  add(o, g = 1) { for (let i = 0; i < this.n; i++) { this.l[i] += o.l[i] * g; this.r[i] += o.r[i] * g; } return this; }
  each(f) { for (let i = 0; i < this.n; i++) { const g = f(i); this.l[i] *= g; this.r[i] *= g; } return this; }
}
// Фильтр: 0 — низкие, 1 — полоса, 2 — высокие.
const svf = mode => { let a = 0, b = 0, last = -1, g = 0; return (x, fc, q = 0.8) => { if (fc !== last) { last = fc; g = Math.tan(Math.PI * Math.min(fc, 20000) / SR); } const k = 1 / q, a1 = 1 / (1 + g * (g + k)), v3 = x - b, v1 = a1 * a + g * a1 * v3, v2 = b + g * v1; a = 2 * v1 - a; b = 2 * v2 - b; return mode === 0 ? v2 : mode === 1 ? v1 : x - k * v1 - v2; }; };
const saw = (f, ph = 0) => { let p = ph; const d = f / SR; return () => { p += d; if (p >= 1) p -= 1; let v = 2 * p - 1; if (p < d) { const t = p / d; v -= t + t - t * t - 1; } else if (p > 1 - d) { const t = (p - 1) / d; v -= t * t + t + t + 1; } return v; }; };
const sweep = f => { let p = 0; return t => { p += f(t) / SR; return Math.sin(TAU * p); }; };

function reverb(src, size = 0.8, damp = 0.35) {
  const out = new Bus(src.n / SR);
  for (const [inp, o, sp] of [[src.l, out.l, 0], [src.r, out.r, 25]]) {
    for (const d of [1215, 1293, 1390, 1476, 1548]) { const L = d + sp, buf = new Float32Array(L); let k = 0, lp = 0; for (let i = 0; i < src.n; i++) { const y = buf[k]; lp = y * (1 - damp) + lp * damp; buf[k] = inp[i] + lp * size; if (++k === L) k = 0; o[i] += y * 0.2; } }
    for (const d of [605, 480, 371]) { const L = d + sp, buf = new Float32Array(L); let k = 0; for (let i = 0; i < src.n; i++) { const b = buf[k], x = o[i], y = b - x * 0.5; buf[k] = x + b * 0.5; o[i] = y; if (++k === L) k = 0; } }
  }
  return out;
}
function echo(src, time, fb = 0.42) { const d = Math.round(time * SR), out = new Bus(src.n / SR); for (let i = d; i < src.n; i++) { out.l[i] = src.r[i - d] * 0.6 + out.r[i - d] * fb; out.r[i] = src.l[i - d] * 0.6 + out.l[i - d] * fb; } return out; }

// ---------- инструменты ----------
const I = {
  kick(b, t, v = 1, tone = 48) { const s = sweep(x => tone + 130 * Math.exp(-x * 42)); b.put(t, 0.38, v, 0, (x, i) => Math.tanh(1.7 * s(x) * Math.exp(-x * 9.5)) + (x < 0.004 ? ns(i) * 0.5 * (1 - x / 0.004) : 0)); },
  clap(b, t, v = 1) { const f = svf(1); b.put(t, 0.28, v, 0, (x, i) => { const e = x < 0.03 ? Math.exp(-(x % 0.011) * 260) : Math.exp(-(x - 0.03) * 19); return f(ns(i * 3 + 91), 1750, 1.1) * e * 1.7; }); },
  snare(b, t, v = 1) { const f = svf(2), s = sweep(x => 186 + 70 * Math.exp(-x * 60)); b.put(t, 0.26, v, 0, (x, i) => f(ns(i * 5 + 13), 1500) * Math.exp(-x * 20) * 0.8 + s(x) * Math.exp(-x * 26) * 0.7); },
  hat(b, t, v = 1, open = 0, pan = 0.15) { const f = svf(2); b.put(t, open ? 0.2 : 0.07, v, pan, (x, i) => f(ns(i * 7 + 5), 8200) * Math.exp(-x * (open ? 20 : 75))); },
  shaker(b, t, v = 1, pan = -0.3) { const f = svf(1); b.put(t, 0.09, v, pan, (x, i) => f(ns(i * 11), 6400, 1.4) * Math.sin(Math.PI * Math.min(1, x / 0.09)) ** 2); },
  rim(b, t, v = 1) { b.put(t, 0.06, v, 0.2, x => (Math.sin(TAU * 1720 * x) + Math.sin(TAU * 830 * x)) * Math.exp(-x * 90)); },
  sub(b, t, dur, n, v = 1, drive = 1.2) { const s = sweep(() => hz(n)); b.put(t, dur, v, 0, x => Math.tanh(drive * s(x)) * Math.min(1, x * 200) * Math.min(1, (dur - x) * 40) * Math.exp(-x * 1.6)); },
  b808(b, t, dur, n, v = 1) { const s = sweep(x => hz(n) * (1 + 1.6 * Math.exp(-x * 30))); b.put(t, dur, v, 0, x => Math.tanh(3.4 * s(x) * Math.exp(-x * 2.1)) * Math.min(1, x * 400) * Math.min(1, (dur - x) * 60) * 0.8); },
  growl(b, t, dur, n, v = 1) { const o = saw(hz(n)), o2 = saw(hz(n) * 1.007, 0.4), f = svf(0), s = sweep(() => hz(n)); b.put(t, dur, v, 0, x => (f((o() + o2()) * 0.45, 180 + 900 * Math.exp(-x * 11), 1.6) + s(x) * 0.55) * Math.min(1, x * 300) * Math.min(1, (dur - x) * 70)); },
  pluck(b, t, n, v = 1, pan = 0) { const o = saw(hz(n)), o2 = saw(hz(n) * 1.006, 0.3), f = svf(0); b.put(t, 0.42, v, pan, x => f((o() + o2()) * 0.5, 350 + 4200 * Math.exp(-x * 17), 1.2) * Math.exp(-x * 7.5) * Math.min(1, x * 700)); },
  mallet(b, t, n, v = 1, pan = 0) { const f = hz(n); b.put(t, 0.6, v, pan, x => (Math.sin(TAU * f * x) * Math.exp(-x * 7) + Math.sin(TAU * f * 3.98 * x) * Math.exp(-x * 26) * 0.35 + Math.sin(TAU * f * 9.2 * x) * Math.exp(-x * 60) * 0.12) * Math.min(1, x * 900)); },
  bell(b, t, n, v = 1, pan = 0) { const f = hz(n); b.put(t, 1.7, v, pan, x => Math.sin(TAU * f * x + 2.1 * Math.exp(-x * 3) * Math.sin(TAU * f * 3.51 * x)) * Math.exp(-x * 2.8) * Math.min(1, x * 500)); },
  keys(b, t, dur, n, v = 1, pan = 0) { const f = hz(n); b.put(t, dur, v, pan, x => Math.sin(TAU * f * x + 1.15 * Math.exp(-x * 4) * Math.sin(TAU * f * x * 1.002) + 0.25 * Math.exp(-x * 14) * Math.sin(TAU * f * 14 * x)) * Math.exp(-x * 1.5) * Math.min(1, x * 260) * Math.min(1, (dur - x) * 14) * (1 + 0.12 * Math.sin(TAU * 4.6 * x + pan * 3))); },
  cow(b, t, n, v = 1, pan = 0) { const f = hz(n), q = svf(1); b.put(t, 0.34, v, pan, x => q((Math.sin(TAU * f * x) > 0 ? 1 : -1) * 0.5 + (Math.sin(TAU * f * 1.504 * x) > 0 ? 1 : -1) * 0.5, f * 1.9, 1.7) * Math.exp(-x * 10) * Math.min(1, x * 900) * 1.4); },
  pad(b, t, dur, notes, v = 1, cut = 850) { notes.forEach((n, k) => { for (const det of [-0.0045, 0.0045]) { const o = saw(hz(n) * (1 + det), (k * 0.37 + det * 50 + 1) % 1), f = svf(0); b.put(t, dur + 0.25, v, det * 130, x => f(o(), cut * (0.75 + 0.25 * Math.sin(TAU * 0.13 * (t + x)))) * Math.min(1, x / 0.22) * Math.min(1, (dur + 0.25 - x) / 0.25) * 0.3); } }); }
};

// ---------- музыка ----------
const PROG = { sad: [[0, 1], [-4, 0], [3, 0], [-2, 0]], dark: [[0, 1], [0, 1], [-4, 0], [-2, 0]], warm: [[-4, 0], [-2, 0], [0, 1], [3, 0]], tense: [[0, 1], [0, 1], [1, 0], [-2, 0]] };
const MIN = [0, 2, 3, 5, 7, 8, 10];
export const MOODS = {
  drive: { bpm: 122, prog: ['sad', 'warm'], kick: [0, 4, 8, 12], clap: [4, 12], open: [2, 6, 10, 14], shk: 0.35, bass: 'growl', bs: [2, 3, 6, 7, 10, 11, 14, 15], lead: 'pluck', pad: 0.5, duck: 0.75 },
  bounce: { bpm: 100, prog: ['warm', 'sad'], kick: [0, 4, 8, 12], snare: [3, 6, 11, 14], hat: [0, 2, 4, 6, 8, 10, 12, 14], bass: 'sub', bs: [0, 3, 6, 8, 11, 14], lead: 'mallet', pad: 0.35, duck: 0.5 },
  tension: { bpm: 94, prog: ['tense', 'dark'], kick: [0, 10], rim: [4, 12], tick: 1, bass: 'growl', bs: [0, 2, 4, 6, 8, 10, 12, 14], lead: 'bell', pad: 0.9, duck: 0.4 },
  lofi: { bpm: 84, swing: 0.17, prog: ['warm', 'sad'], kick: [0, 7, 10], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14], bass: 'sub', bs: [0, 7, 10], lead: 'keys', pad: 0, crackle: 1, duck: 0.35 },
  phonk: { bpm: 134, prog: ['dark', 'tense'], kick: [0, 6, 10], clap: [4, 12], hat: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], bass: 'b808', bs: [0, 6, 10], lead: 'cow', pad: 0.3, duck: 0.45 }
};

// drop — секунда главного поворота: сетка тактов сдвигается так, чтобы он попал ровно в сильную долю.
export function music(mood, sec, seed, drop) {
  const M = MOODS[mood] || MOODS.drive, r = rng(seed * 7 + 1), beat = 60 / (M.bpm + Math.floor(r() * 5) - 2), s16 = beat / 4, bar = beat * 4;
  const root = 43 + Math.floor(r() * 7), prog = PROG[M.prog[Math.floor(r() * M.prog.length)]];
  const drums = new Bus(sec), low = new Bus(sec), pad = new Bus(sec), lead = new Bus(sec), kicks = [];
  const t0 = drop ? drop - Math.ceil(drop / bar) * bar : 0;
  const hot = t => (drop ? (t < Math.min(2.4, drop * 0.4) ? 0.9 : t < drop - 0.01 ? 0.55 : 1) : 1), hush = t => drop && t > drop - s16 * 1.5 && t < drop - 0.01;
  const chord = b => prog[((b % 4) + 4) % 4], tones = ([o, m]) => [0, m ? 3 : 4, 7].map(x => root + 12 + o + x);
  const riff = Array.from({ length: 16 }, (_, k) => (r() < (k % 4 === 0 ? 0.92 : k % 2 === 0 ? 0.62 : 0.3) ? Math.floor(r() * 5) : -1));
  const cow = Array.from({ length: 16 }, (_, k) => (r() < (k % 4 === 0 ? 0.95 : k % 2 ? 0.28 : 0.55) ? MIN[Math.floor(r() * 5)] : null));
  for (let b = 0; t0 + b * bar < sec; b++) {
    const c = chord(b), tn = tones(c), T = t0 + b * bar;
    if (M.pad) I.pad(pad, T, bar, tn, M.pad * 0.55, hot(T + 0.01) > 0.8 ? 1100 : 620);
    if (M.lead === 'keys') for (const [st, d] of [[0, 5], [6, 4], [11, 4]]) [...tn, tn[1] + 12].forEach((n, k) => I.keys(lead, T + st * s16 + k * 0.012, d * s16, n + 12, 0.16, (k - 1.5) * 0.25));
    for (let s = 0; s < 16; s++) {
      const t = T + s * s16 + (s % 2 ? (M.swing || 0) * s16 * 2 : 0); if (t < -0.02 || hush(t)) continue;
      const h = hot(t), full = h > 0.8;
      if (M.kick.includes(s) && (full || s % 8 === 0)) { I.kick(drums, t, full ? 0.95 : 0.7); kicks.push(t); }
      if (M.clap && M.clap.includes(s) && full) I.clap(drums, t, 0.42);
      if (M.snare && M.snare.includes(s) && (full || s === 12)) I.snare(drums, t, mood === 'lofi' ? 0.4 : 0.34);
      if (M.rim && M.rim.includes(s)) I.rim(drums, t, 0.2);
      if (M.open && M.open.includes(s) && full) I.hat(drums, t, 0.2, 1);
      if (M.hat && M.hat.includes(s)) I.hat(drums, t, (s % 4 === 2 ? 0.17 : 0.1) * (full ? 1 : 0.7));
      if (M.shk) I.shaker(drums, t, M.shk * (s % 2 ? 0.55 : 0.9) * (full ? 1 : 0.6));
      if (M.tick && s % 4 === 0) I.rim(drums, t, 0.1);
      if (M.bs.includes(s)) { const n = root - 12 + c[0] + (n0 => (n0 < 26 ? 12 : 0))(root - 12 + c[0]); const next = M.bs.find(x => x > s) ?? 16; I[M.bass](low, t, Math.min(next - s, 4) * s16 * 0.96, n, M.bass === 'growl' ? (full ? 0.5 : 0.34) : 0.62); }
      if (full && (M.lead === 'pluck' || M.lead === 'mallet') && riff[s] >= 0) { const a = [...tn, tn[0] + 12, tn[1] + 12][riff[s]]; I[M.lead](lead, t, a + 12, M.lead === 'pluck' ? 0.26 : 0.34, s % 2 ? 0.35 : -0.3); }
      if (M.lead === 'bell' && s % 8 === 0 && r() < 0.7) I.bell(lead, t, tn[Math.floor(r() * 3)] + 24, 0.09, r() - 0.5);
      if (full && M.lead === 'cow' && cow[s] != null) I.cow(lead, t, root + 24 + cow[s] + (b % 4 === 3 ? -2 : 0), 0.3, s % 2 ? 0.2 : -0.2);
    }
  }
  if (M.crackle) { const q = rng(seed + 9); for (let t = 0; t < sec; t += 0.02 + q() * 0.14) drums.put(t, 0.003, 0.05 * q(), q() - 0.5, (x, i) => ns(i * 13 + 7)); }
  if (drop > 1.5) { const f = svf(1), d = Math.min(1.9, drop - 0.3); lead.put(drop - d, d - 0.05, 0.3, 0, (x, i) => f(ns(i * 3), 350 + 6500 * (x / d) ** 2.2, 1.6) * (x / d) ** 2); }
  // бас, пэд и мелодия «дышат» вместе с бочкой
  const duck = new Float32Array(drums.n).fill(1); for (const k of kicks) for (let i = Math.max(0, Math.round(k * SR)), j = 0; j < SR * 0.4 && i < duck.length; i++, j++) duck[i] = Math.min(duck[i], 1 - M.duck * Math.exp(-j / SR * 11));
  low.each(i => duck[i]); pad.each(i => duck[i]);
  const send = new Bus(sec).add(lead, 0.7).add(pad, 0.25).add(drums, 0.05);
  return new Bus(sec).add(drums, 0.8).add(low, 0.8).add(pad, 0.7).add(lead, 0.9).add(echo(lead, s16 * 3), 0.55).add(reverb(send, 0.82), 0.5);
}

// ---------- эффекты ----------
const FX = {
  boom(b, t) { const s = sweep(x => 34 + 85 * Math.exp(-x * 9)), f = svf(0); b.put(t, 1.1, 0.95, 0, (x, i) => Math.tanh(2.1 * s(x) * Math.exp(-x * 3.6)) * 0.85 + f(ns(i), 2600 * Math.exp(-x * 9) + 90) * Math.exp(-x * 8) * 0.8); },
  slam(b, t) { const s = sweep(x => 44 + 150 * Math.exp(-x * 26)), f = svf(1); b.put(t, 0.5, 0.85, 0, (x, i) => Math.tanh(2.4 * s(x) * Math.exp(-x * 8)) * 0.8 + f(ns(i * 3), 2100, 0.8) * Math.exp(-x * 24) * 1.1); },
  whoosh(b, t) { const f = svf(1), d = 0.5; b.put(t - 0.2, d, 0.62, 0, (x, i) => { const p = x / d; return f(ns(i * 2 + 31), 300 + 3600 * Math.sin(Math.PI * p) ** 2, 1.3) * Math.sin(Math.PI * p) ** 2.4 * 1.5; }); },
  pop(b, t) { const s = sweep(x => 330 + 620 * Math.min(1, x / 0.05)); b.put(t, 0.13, 0.42, 0, x => s(x) * Math.exp(-x * 34) * Math.min(1, x * 900)); },
  tick(b, t) { const f = svf(1); b.put(t, 0.035, 0.5, 0, (x, i) => (f(ns(i * 3), 3300, 3) + Math.sin(TAU * 2400 * x) * 0.4) * Math.exp(-x * 170)); },
  tick2(b, t) { b.put(t, 0.16, 0.5, 0, x => (Math.sin(TAU * 980 * x) + 0.5 * Math.sin(TAU * 1960 * x)) * Math.exp(-x * 42)); },
  msg(b, t) { for (const [d, n] of [[0, 76], [0.07, 83]]) b.put(t + d, 0.22, 0.26, 0.1, x => Math.sin(TAU * hz(n) * x) * Math.exp(-x * 22) * Math.min(1, x * 500)); },
  send(b, t) { const s = sweep(x => 420 + 900 * (x / 0.1)), f = svf(1); b.put(t, 0.13, 0.36, 0, (x, i) => (s(x) * 0.8 + f(ns(i), 3000, 1) * 0.35) * Math.sin(Math.PI * Math.min(1, x / 0.13))); },
  card(b, t) { [72, 79, 84].forEach((n, k) => I.mallet(b, t + k * 0.055, n, 0.24, (k - 1) * 0.3)); },
  cash(b, t) { const f = svf(2); b.put(t, 0.07, 0.4, 0, (x, i) => f(ns(i * 5), 3000) * Math.exp(-x * 60)); for (const [d, k] of [[0.05, 1], [0.13, 1.335]]) b.put(t + d, 1, 0.19, 0.12, x => (Math.sin(TAU * 2093 * k * x) + 0.6 * Math.sin(TAU * 2793 * 2.02 * k * x) + 0.4 * Math.sin(TAU * 5274 * k * x)) * Math.exp(-x * 5.5)); },
  wait(b, t) { for (let k = 0; k < 7; k++) FX.tick(b, t + k * 0.075); const s = sweep(x => 520 - 330 * x); b.put(t, 0.6, 0.12, 0, x => s(x) * Math.sin(Math.PI * Math.min(1, x / 0.6))); },
  type(b, t) { for (let k = 0; k < 3; k++) b.put(t + k * 0.11, 0.03, 0.14, 0.2, (x, i) => ns(i * 7 + k * 999) * Math.exp(-x * 190)); },
  key(b, t) { const f = svf(1); b.put(t, 0.05, 0.75, 0, (x, i) => f(ns(i * 3 + Math.round(t * 999)), 1900, 1.4) * Math.exp(-x * 120)); },
  buzz(b, t) { const f = svf(0); for (const d of [0, 0.14]) b.put(t + d, 0.11, 0.42, 0, x => f(Math.sin(TAU * 118 * x) > 0 ? 1 : -1, 900) * Math.min(1, x * 200) * Math.min(1, (0.11 - x) * 200)); },
  shutter(b, t) { const f = svf(2); for (const d of [0, 0.065]) b.put(t + 0.03 + d, 0.05, 0.6, 0, (x, i) => f(ns(i * 3 + d * 9999), 2300) * Math.exp(-x * 95)); },
  scan(b, t) { const s = sweep(x => 340 + 760 * x); b.put(t, 1.25, 0.13, 0, x => s(x) * (0.6 + 0.4 * Math.sin(TAU * 13 * x)) * Math.sin(Math.PI * Math.min(1, x / 1.25))); },
  found(b, t) { [72, 76, 79, 84].forEach((n, k) => I.bell(b, t + k * 0.062, n, 0.2, (k - 1.5) * 0.25)); },
  ding(b, t, k = 0) { const n = 84 + Math.min(12, k) * 0.5; for (const [d, z] of [[0, 0], [0.085, 5]]) b.put(t + d, 0.5, 0.2, (k % 3 - 1) * 0.35, x => (Math.sin(TAU * hz(n + z) * x) + 0.3 * Math.sin(TAU * hz(n + z) * 2.76 * x) * Math.exp(-x * 14)) * Math.exp(-x * 9) * Math.min(1, x * 700)); }
};
export const SOUNDS = Object.keys(FX);
export function effects(cues, sec) { const b = new Bus(sec), seen = {}; for (const c of cues) { if (!FX[c.name]) throw new Error('нет звука ' + c.name); FX[c.name](b, c.t, seen[c.name] = (seen[c.name] ?? -1) + 1); } return b.add(reverb(b, 0.7), 0.14); }

// ---------- голос ----------
export function decode(file) { // любой звук → моно 48 кГц
  const r = spawnSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-i', file, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 28 });
  if (r.status) throw new Error('голос не прочитан: ' + String(r.stderr).slice(-300));
  return new Float32Array(r.stdout.buffer.slice(r.stdout.byteOffset, r.stdout.byteOffset + (r.stdout.length & ~3)));
}
export function trim(x, edge = 0.03) { // срезать тишину по краям
  let peak = 0; for (const v of x) { const a = v < 0 ? -v : v; if (a > peak) peak = a; }
  const lim = Math.max(0.004, peak * 0.025); let a = 0, b = x.length - 1; while (a < b && Math.abs(x[a]) < lim) a++; while (b > a && Math.abs(x[b]) < lim) b--;
  return x.slice(Math.max(0, a - edge * SR), Math.min(x.length, b + edge * 2 * SR));
}
function level(x, target = 0.115) { // одинаковая громкость всех фраз, без щелчков на краях
  const w = Math.round(SR * 0.05), rms = []; for (let i = 0; i + w <= x.length; i += w) { let s = 0; for (let j = 0; j < w; j++) s += x[i + j] ** 2; rms.push(Math.sqrt(s / w)); }
  const loud = rms.sort((a, b) => b - a).slice(0, Math.max(1, Math.ceil(rms.length * 0.6))), g = target / Math.max(0.003, Math.sqrt(loud.reduce((s, v) => s + v * v, 0) / loud.length || 0)), f = svf(2), out = new Float32Array(x.length), e = Math.round(SR * 0.008);
  for (let i = 0; i < x.length; i++) out[i] = Math.tanh(f(x[i] * g, 85, 0.7) * 1.25) / 1.12 * Math.min(1, i / e, (x.length - 1 - i) / e);
  return out;
}

export function wav(file, l, r) {
  const n = l.length, b = Buffer.alloc(44 + n * 4); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) { b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, l[i])) * 32767), 44 + i * 4); b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, r[i])) * 32767), 46 + i * 4); }
  writeFileSync(file, b);
}
export function loudness(file) { const r = spawnSync(FFMPEG, ['-hide_banner', '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { maxBuffer: 1 << 26 }); const s = String(r.stderr), k = s.lastIndexOf('Summary'); return { i: Number(/I:\s+(-?[\d.]+) LUFS/.exec(s.slice(k))?.[1] ?? -70), peak: Number(/Peak:\s+(-?[\d.]+) dBFS/.exec(s.slice(k))?.[1] ?? 0) }; }

// Удар на смене сцены глушил первый звук фразы («Бот» слышалось как «Год»): голос вступает чуть позже удара, а эффекты под ним заметно тише.
const LATE = 0.07, UNDER = 0.7;
// Всё вместе: голос главный, музыка и эффекты приседают под ним, на выходе громкость −14 LUFS, как любят соцсети.
export function mix({ duration, cues, voices, clips, mood, seed, drop, out, song = true, late = LATE, under = UNDER }) {
  const main = new Bus(duration), env = new Float32Array(main.n);
  for (const v of voices) { const x = clips[v.id] && level(clips[v.id]); if (!x) continue; const a = Math.round((v.t + late) * SR); for (let i = 0; i < x.length && a + i < main.n; i++) { main.l[a + i] += x[i]; main.r[a + i] += x[i]; } for (let i = Math.max(0, a - SR * 0.08 | 0); i < Math.min(env.length, a + x.length); i++) env[i] = 1; }
  const talk = voices.some(v => clips[v.id]), up = 1 - Math.exp(-1 / (SR * 0.05)), dn = 1 - Math.exp(-1 / (SR * 0.32)); for (let i = 0, e = 0; i < env.length; i++) env[i] = e += (env[i] - e) * (env[i] > e ? up : dn); // 0…1: говорит ли сейчас голос, с мягкими краями
  main.add(effects(cues, duration).each(i => 1 - under * env[i]), talk ? 0.5 : 0.62);
  if (song) {
    const m = music(mood, duration, seed, drop); let s = 0; for (let i = 0; i < m.n; i += 7) s += m.l[i] ** 2 + m.r[i] ** 2; const g = 0.105 / Math.sqrt(s / (m.n / 7) / 2 || 1);
    main.add(m.each(i => g * (1 - 0.74 * env[i])));
  }
  for (let i = 0; i < main.n; i += 97) if (!Number.isFinite(main.l[i])) throw new Error('звук сломан на секунде ' + (i / SR).toFixed(1));
  const tail = Math.round(SR * 0.05); main.each(i => Math.min(1, (main.n - i) / tail));
  for (let i = 0; i < main.n; i++) { main.l[i] = Math.tanh(main.l[i] * 1.1); main.r[i] = Math.tanh(main.r[i] * 1.1); }
  const raw = out.replace(/\.\w+$/, '.raw.wav'); wav(raw, main.l, main.r);
  return master(raw, out);
}

// Громкость и защита от перегруза. Сжатие в AAC само добавляет выбросы на резких ударах, поэтому меряем уже сжатый файл и, если надо, прижимаем сильнее.
export function master(raw, out) {
  const gain = Math.min(14, -13.6 - loudness(raw).i).toFixed(2); let limit = 0.82, q;
  for (let k = 0; k < 4; k++, limit *= 0.86) {
    run(['-i', raw, '-af', `volume=${gain}dB,alimiter=limit=${limit.toFixed(3)}:attack=4:release=80:level=false,afade=t=in:d=0.006`, '-ar', String(SR), '-c:a', 'aac', '-b:a', '192k', '-f', 'mp4', out]);
    q = loudness(out); if (q.peak <= -0.5) break;
  }
  return q;
}
