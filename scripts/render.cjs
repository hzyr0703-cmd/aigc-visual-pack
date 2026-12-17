#!/usr/bin/env node
// render.cjs - 把帧生成器 stdout 的 raw RGB24 帧 + 可选 f32le 音频封装成 1080x1920 MP4。
// 用法:
//   node render.cjs --frames-cmd "node work/animate.cjs" --audio tmp/work/sound.f32 --out outputs/demo.mp4 --w 941 --h 1672 --fps 24
//   node render.cjs --frames-cmd "node work/animate.cjs" --out outputs/silent.mp4 --w 941 --h 1672 --fps 24 --noise 0
// 说明: frames-cmd 必须连续向 stdout 输出 width*height*3 字节/帧 的 RGB24 帧；日志走 stderr。
'use strict';
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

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
const w = Number(opt.w || 941), h = Number(opt.h || 1672), fps = Number(opt.fps || 24);
const ow = Number(opt.ow || 1080), oh = Number(opt.oh || 1920);
const crf = String(opt.crf || 15), preset = opt.preset || 'fast';
const noise = opt.noise === undefined ? 3 : Number(opt.noise);
const volume = opt.volume || '-1.8dB';
const framesCmd = opt['frames-cmd'];
const audio = opt.audio && opt.audio !== '1' ? opt.audio : '';
const out = opt.out;
if (!framesCmd || !out) {
  console.error('用法: node render.cjs --frames-cmd "node work/animate.cjs" [--audio work/sound.f32] --out outputs/x.mp4 --w 941 --h 1672 --fps 24');
  process.exit(2);
}
if (audio && !fs.existsSync(audio)) { console.error('音频文件不存在: ' + audio); process.exit(2); }
fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });

const vf = `scale=${ow}:${oh}:out_color_matrix=bt709:flags=lanczos,format=yuv420p${noise > 0 ? `,noise=alls=${noise}:allf=t+u` : ''}`;
const ffArgs = [
  '-loglevel', 'warning', '-y',
  '-f', 'rawvideo', '-s', `${w}x${h}`, '-pix_fmt', 'rgb24', '-r', String(fps), '-i', 'pipe:0',
];
if (audio) ffArgs.push('-f', 'f32le', '-ar', '48000', '-ac', '2', '-i', audio);
ffArgs.push('-vf', vf, '-c:v', 'libx264', '-crf', crf, '-preset', preset,
  '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709');
if (audio) ffArgs.push('-af', `volume=${volume}`, '-c:a', 'aac', '-b:a', '224k'); else ffArgs.push('-an');
ffArgs.push('-movflags', '+faststart', out);

console.log(`render: ${w}x${h}@${fps} -> ${ow}x${oh} crf=${crf} noise=${noise} audio=${audio || '(none)'} -> ${out}`);
const frames = spawn(framesCmd, { shell: true, stdio: ['ignore', 'pipe', 'inherit'] });
const ff = spawn('ffmpeg', ffArgs, { stdio: ['pipe', 'inherit', 'inherit'] });

let framesDone = false, ffDone = false, failed = null;
frames.on('error', (e) => { failed = e; try { ff.stdin.end(); } catch {} });
ff.on('error', (e) => {
  console.error('ffmpeg 启动失败: ' + e.message);
  try { frames.kill(); } catch {}
  process.exit(1);
});
frames.stdout.on('error', () => {});
frames.stdout.pipe(ff.stdin);
ff.stdin.on('error', () => {});
frames.on('close', (code) => {
  framesDone = true;
  if (code !== 0) { failed = new Error('帧生成进程退出码 ' + code); try { ff.stdin.end(); } catch {} }
  else console.error('frames done.');
});
ff.on('close', (code) => {
  ffDone = true;
  if (code !== 0) { console.error('ffmpeg 退出码 ' + code); try { frames.kill(); } catch {} process.exitCode = code || 1; return; }
  if (failed) { console.error(failed.message); process.exitCode = 1; return; }
  if (fs.existsSync(out)) console.log(`完成: ${out} (${(fs.statSync(out).size / 1048576).toFixed(2)} MB)`);
  else { console.error('输出文件未生成'); process.exitCode = 1; }
});
process.on('SIGINT', () => { try { frames.kill(); } catch {} try { ff.kill(); } catch {} process.exit(130); });
