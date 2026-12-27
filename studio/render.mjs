// Кадры → видео: свой маленький веб-сервер для сцены, несколько вкладок Chrome и ffmpeg.
import { createServer } from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { createReadStream, existsSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { launch } from './cdp.mjs';

const HERE = import.meta.dirname;
export const FPS = 30;
export const FFMPEG = process.env.FFMPEG || 'ffmpeg';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };

// Раздаёт только папки сцены, картинок и текущей работы, только этому компьютеру.
export async function serve(work) {
  const roots = { stage: join(HERE, 'stage'), assets: join(HERE, 'assets'), work: work && resolve(work) };
  const srv = createServer((q, r) => {
    const [, top, ...rest] = decodeURIComponent(new URL(q.url, 'http://x').pathname).split('/');
    const root = roots[top], file = root && normalize(join(root, rest.join('/')));
    if (!file || !file.startsWith(root + sep) || !existsSync(file) || !statSync(file).isFile()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' }); createReadStream(file).pipe(r);
  });
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
  return { base: `http://127.0.0.1:${srv.address().port}`, close: () => new Promise(ok => { srv.closeAllConnections(); srv.close(ok); }) };
}

export function run(args, input) {
  const r = spawnSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { input, maxBuffer: 1 << 28 });
  if (r.error) throw r.error;
  if (r.status) throw new Error('ffmpeg: ' + String(r.stderr).slice(-600));
  return r;
}

// Открывает сцену в нескольких вкладках и считает времена. pages > 1 ускоряет съёмку на многоядерном компьютере.
export async function openStage({ scenario, voice = {}, images = {}, base, pages = 1 }) {
  const chrome = await launch();
  try {
    const arg = JSON.stringify([scenario, { voice, images }]);
    const tabs = []; let meta;
    for (let i = 0; i < pages; i++) { const p = await chrome.page(base + '/stage/index.html'); meta = await p.run(`GS.load(...${arg})`); tabs.push(p); }
    return { tabs, meta, close: () => chrome.close() };
  } catch (e) { await chrome.close(); throw e; }
}

// Потолок потока в Мбит/с по длине ролика, чтобы файл всегда был легче 18 МБ: тяжелее 20 Telegram владельцу не покажет, а проверка бракует после 19. 14 — запас буфера, 0,21 — звук.
export const ceiling = duration => Math.min(9, +((18 * 8.39 - 14 - 0.21 * duration) / duration).toFixed(2));

// Снимает все кадры по порядку и отдаёт ffmpeg. Ключ -shortest сюда не ставить: он обрезал картинку на 2 секунды раньше звука, пропадал призыв в конце.
export async function film({ tabs, duration, out, audio, crf = 19, preset = 'medium', onProgress }) {
  const total = Math.round(duration * FPS);
  const ff = spawn(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', ...(audio ? ['-i', audio] : []),
    '-vf', 'scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p', '-c:v', 'libx264', '-preset', preset, '-crf', String(crf + (duration > 34 ? 2 : 0)), '-maxrate', ceiling(duration) + 'M', '-bufsize', '14M', '-profile:v', 'high', '-g', '60', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv',
    ...(audio ? ['-c:a', 'copy'] : []), '-movflags', '+faststart', out], { stdio: ['pipe', 'ignore', 'pipe'] });
  let err = ''; ff.stderr.on('data', d => { err += d; });
  const done = new Promise((ok, bad) => { ff.on('error', bad); ff.on('close', c => (c ? bad(new Error('ffmpeg: ' + err.slice(-600))) : ok())); });
  done.catch(() => {});
  ff.stdin.on('error', () => {});
  const ready = new Map(); let next = 0, put = 0;
  const write = b => Promise.race([done, new Promise(ok => { if (ff.stdin.write(b)) ok(); else ff.stdin.once('drain', ok); })]);
  let flushing = Promise.resolve();
  const flush = () => { flushing = flushing.then(async () => { while (ready.has(put)) { const b = ready.get(put); ready.delete(put); put++; await write(b); if (onProgress && put % 90 === 0) onProgress(put / total); } }); return flushing; };
  await Promise.all(tabs.map(async tab => {
    while (next < total) {
      const i = next++;
      while (i - put > 40) await new Promise(r => setTimeout(r, 5));
      const [, pic] = await Promise.all([tab.run(`GS.seek(${(i / FPS).toFixed(4)})`), tab.shot(92)]);
      ready.set(i, pic); flush();
    }
  }));
  await flush(); ff.stdin.end(); await done;
  return total;
}

// Отдельные кадры для просмотра и проверки.
export async function stills(tab, times) { const out = []; for (const t of times) { await tab.run(`GS.seek(${t})`); out.push(await tab.shot(88)); } return out; }
export function sheet(frames, out, cols = 5, width = 330) {
  run(['-f', 'image2pipe', '-framerate', '1', '-c:v', 'mjpeg', '-i', '-', '-vf', `scale=${width}:-1,tile=${cols}x${Math.ceil(frames.length / cols)}:padding=8:color=0x222222`, '-frames:v', '1', '-q:v', '3', out], Buffer.concat(frames));
}
export async function coverShot(tab, spec, images) { const r = await tab.run(`GS.cover(${JSON.stringify(spec)},${JSON.stringify({ images })})`); return { jpg: await tab.shot(90), problems: r.problems }; }
export const save = (f, b) => writeFileSync(f, b);
