// Проверка готового ролика перед отправкой: формат для Instagram, чёрные и застывшие кадры, тишина, громкость.
import { spawnSync } from 'node:child_process';
import { openSync, readSync, closeSync, statSync } from 'node:fs';
import { FFMPEG } from './render.mjs';
import { loudness } from './audio.mjs';

const FFPROBE = process.env.FFPROBE || FFMPEG.replace(/ffmpeg(\.exe)?$/, (_, e) => 'ffprobe' + (e || ''));
export const LIMITS = { min: 7, max: 60, bytes: 19 * 1024 * 1024 };

export function check(file, { hasVoice = true } = {}) {
  const bad = [], info = {};
  const p = spawnSync(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration,size:stream=codec_name,codec_type,width,height,r_frame_rate,pix_fmt,sample_rate,channels,duration', '-of', 'json', file], { encoding: 'utf8' });
  if (p.status !== 0) return { ok: false, bad: ['видео не читается'], info };
  const j = JSON.parse(p.stdout), v = j.streams.find(s => s.codec_type === 'video') || {}, a = j.streams.find(s => s.codec_type === 'audio');
  info.duration = +Number(j.format.duration).toFixed(2); info.bytes = statSync(file).size;
  if (v.codec_name !== 'h264' || v.pix_fmt !== 'yuv420p') bad.push(`кодек ${v.codec_name} ${v.pix_fmt}`);
  if (v.width !== 1080 || v.height !== 1920) bad.push(`размер ${v.width}×${v.height}`);
  if (v.r_frame_rate !== '30/1') bad.push('кадров в секунду ' + v.r_frame_rate);
  if (!a || a.codec_name !== 'aac') bad.push('нет звука AAC');
  const gap = a ? Number(a.duration) - Number(v.duration) : 0; if (!(Math.abs(gap) <= 0.2)) bad.push(`картинка и звук разной длины: ${Number(v.duration).toFixed(2)} и ${Number(a.duration).toFixed(2)} с`);
  if (info.duration < LIMITS.min || info.duration > LIMITS.max) bad.push(`длина ${info.duration} с`);
  if (info.bytes > LIMITS.bytes) bad.push(`вес ${(info.bytes / 1048576).toFixed(1)} МБ`);
  const h = Buffer.alloc(64), fd = openSync(file, 'r'); readSync(fd, h, 0, 64, 0); closeSync(fd);
  if (h.indexOf('moov') < 0) bad.push('файл не готов к быстрому просмотру');
  const s = spawnSync(FFMPEG, ['-hide_banner', '-i', file, '-vf', 'scale=270:-2,blackdetect=d=0.15:pix_th=0.04:pic_th=0.995,freezedetect=n=-62dB:d=1.6', '-af', `silencedetect=n=-45dB:d=${hasVoice ? 1.6 : 3}`, '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 26 });
  const log = String(s.stderr);
  if (/black_start/.test(log)) bad.push('чёрный кадр на ' + (/black_start:([\d.]+)/.exec(log) || [])[1] + ' с');
  if (/freeze_start/.test(log)) bad.push('картинка застыла на ' + (/freeze_start: ([\d.]+)/.exec(log) || [])[1] + ' с');
  if (/silence_start/.test(log)) bad.push('тишина на ' + (/silence_start: ([\d.]+)/.exec(log) || [])[1] + ' с');
  const q = loudness(file); info.lufs = q.i; info.peak = q.peak;
  if (q.i < -17 || q.i > -11.5) bad.push(`громкость ${q.i} LUFS`);
  if (q.peak > 0.2) bad.push('звук перегружен');
  return { ok: !bad.length, bad, info };
}
