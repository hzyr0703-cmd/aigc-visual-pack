#!/usr/bin/env node
// sound_pad.cjs - 合成雨夜环境音（雨声底噪 + 稀疏掌声 + 薄铃），输出 48k 立体声 Float32LE 裸流。
// 用法:
//   node sound_pad.cjs --out tmp/work/sound.f32 --seconds 8 --seed 82
//   node sound_pad.cjs --out a.f32 --seconds 6 --no-claps      (只要雨声)
//   node sound_pad.cjs --out a.f32 --seconds 6 --rain 0        (不要雨声)
// 原始配方: 《返场》8 秒动态试片 sound.cjs (2026-12-16)，此处参数化(时长/种子/开关)。
'use strict';
const fs = require('node:fs');

const argv = process.argv.slice(2);
const opt = {};
for (let i = 0; i < argv.length; i++) {
  const k = argv[i];
  if (k.startsWith('--')) {
    const next = argv[i + 1];
    if (next && !next.startsWith('--')) { opt[k.slice(2)] = next; i++; }
    else opt[k.slice(2)] = '1';
  }
}
const seconds = Math.max(0.5, Number(opt.seconds || 8));
const out = opt.out || 'work/sound.f32';
const seed = Number(opt.seed || 82) >>> 0;
const rainOn = opt.rain !== '0';
const clapsOn = opt.claps !== '0';
const rate = 48000;
const n = Math.round(seconds * rate);
const k = seconds / 8;            // 原 8 秒时间轴 -> 目标时长
const T = (t) => t * k;           // 原时间(秒) -> 输出时间(秒)

let s = seed;
function rand() { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }
const noise = () => rand() + rand() + rand() - 1.5;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const mix = [new Float32Array(n), new Float32Array(n)];
const room = [new Float32Array(n), new Float32Array(n)];

function clap(startOrig, gain, pan) {
  const offset = Math.floor(T(startOrig) * rate);
  if (offset >= n) return;
  const carrier = 740 + rand() * 490, pitch = 2 * Math.PI * carrier / rate;
  const tone = 2 * Math.cos(pitch) * 0.946;
  let a = 0, b = 0, fast = 0, slow = 0;
  const len = Math.min(6400, n - offset);
  for (let i = 0; i < len; i++) {
    const t = i / rate;
    const h = noise(); fast += 0.48 * (h - fast); slow += 0.087 * (h - slow);
    const mid = tone * a - 0.946 ** 2 * b + (fast - slow) * 0.037;
    b = a; a = mid;
    const hit = Math.exp(-t * 93) + 0.72 * Math.exp(-Math.abs(t - 0.007) * 209) + 0.34 * Math.exp(-Math.abs(t - 0.017) * 281);
    const body = 0.28 * Math.sin(t * carrier * 2.6) * Math.exp(-t * 175);
    const value = gain * ((mid * 0.6 + (fast - slow) * 0.84 + 0.08 * h) * hit + body);
    room[0][offset + i] += value * (1 - pan * 0.51);
    room[1][offset + i] += value * (1 + pan * 0.51);
  }
}

if (clapsOn) {
  // 开场由密到疏的稀疏掌声
  const mainClaps = [[0.32, 0.83], [0.89, 0.78], [1.37, 0.72], [1.88, 0.65], [2.34, 0.58], [2.78, 0.5], [3.14, 0.55], [3.52, 0.38], [3.97, 0.16]];
  for (const [t, g] of mainClaps) clap(t, g, 0.25);
  for (let j = 0; j < 13; j++) {
    const pan = rand() * 2 - 1, beat = 0.29 + rand() * 0.24;
    for (let t = 1.02 + rand() * 1.71; t < 4.6; t += beat * (0.85 + rand() * 0.3)) {
      clap(t, (0.19 + rand() * 0.24) * smooth(4.6, 3.38, t), pan);
    }
  }
}

for (let c = 0; c < 2; c++) {
  // 混响：34 条早期反射 + 梳状延迟
  const reverb = new Float32Array(n);
  for (let j = 0; j < 34; j++) {
    const delay = Math.round((0.019 + rand() ** 1.25 * 0.34) * rate);
    const gain = 0.162 * Math.exp(-delay / rate * 6.5) * (rand() > 0.5 ? 1 : -1);
    const input = room[j % 2];
    for (let i = delay; i < n; i++) reverb[i] += input[i - delay] * gain;
  }
  const delays = [1447, 2137, 2699, 3391, 4261, 5137, 6343];
  for (const delay of delays) {
    let previous = 0;
    for (let i = delay + c * 93; i < n; i++) {
      const d = i - delay - c * 93;
      previous = 0.4 * previous + 0.6 * (reverb[d] + 0.04 * room[c][d]);
      reverb[i] += 0.34 * previous;
    }
  }
  let lf = 0, mf = 0, hf = 0, vlf = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate, x = noise();
    lf += 0.033 * (x - lf); vlf += 0.012 * (lf - vlf); mf += 0.19 * (x - mf); hf += 0.622 * (x - hf);
    const level = rainOn
      ? (0.026 + 0.123 * smooth(T(0.25), T(4.68), t)) * (1 + 0.08 * Math.sin(t * 3 * k) + 0.055 * Math.cos(t * 7.3 * k))
      : 0;
    mix[c][i] = room[c][i] * 0.69 + reverb[i] * 1.1 + level * (0.85 * (lf - vlf) + 0.33 * mf + 0.093 * hf + 0.025 * x);
  }
}

if (rainOn) {
  // 稀疏细响（雨点/杂音层）
  for (let j = 0; j < Math.round(3600 * k); j++) {
    const t = rand() * seconds, p = rand() * 2 - 1;
    const vol = (0.015 + 0.071 * rand() ** 6) * (0.15 + 0.83 * smooth(0, T(4), t));
    const f = 1000 + rand() ** 2 * 7200, pos = Math.floor(t * rate), decay = 115 + rand() * 670;
    let phase = 0, low = 0;
    for (let i = 0; i < 1420 && i + pos < n; i++) {
      const u = i / rate; low += 0.42 * (noise() - low); phase += Math.PI * 2 * f * (1 + u * 9) / rate;
      const z = (low + 0.18 * Math.sin(phase)) * vol * Math.exp(-u * decay);
      mix[0][pos + i] += z * (1 - p * 0.79); mix[1][pos + i] += z * (1 + p * 0.79);
    }
  }
}

// 清铃（4.78 / 5.65 / 6.09 / 7.31 原时间轴）
for (const tOrig of [4.78, 5.65, 6.09, 7.31]) {
  const pos = Math.floor(T(tOrig) * rate);
  if (pos >= n) continue;
  const fund = 852 + rand() * 415;
  for (let i = 0; i < 14200 && i + pos < n; i++) {
    const u = i / rate;
    const ring = (Math.sin(Math.PI * 2 * fund * u * (1 + u * 1.1)) + 0.53 * Math.sin(2 * Math.PI * fund * 2.63 * u) + 1.62 * noise()) * 0.064 * Math.exp(-u * 59);
    mix[0][pos + i] += ring; mix[1][pos + i] += 0.82 * ring;
  }
}

const raw = new Float32Array(n * 2);
const fadeIn = smooth(0, T(0.25), 0), _ = fadeIn; // 占位：下面按输出秒计算淡入淡出
for (let i = 0; i < n; i++) {
  const t = i / rate;
  const env = smooth(0, T(0.25), t) * smooth(seconds, Math.min(seconds, T(7.49)), t);
  for (let c = 0; c < 2; c++) raw[2 * i + c] = Math.tanh(2.78 * mix[c][i]) * 0.92 * env;
}
fs.mkdirSync(require('node:path').dirname(out), { recursive: true });
fs.writeFileSync(out, Buffer.from(raw.buffer));
console.log(`sound_pad: ${seconds}s seed=${seed} rain=${rainOn ? 1 : 0} claps=${clapsOn ? 1 : 0} -> ${out} (${(raw.byteLength / 1048576).toFixed(2)} MB)`);
