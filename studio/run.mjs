// Удалённый компьютер: берёт сценарии у «мозга», собирает ролики и отдаёт готовые файлы.
// Запуск: WORKER_URL и STUDIO_KEY в окружении, потом node studio/run.mjs [сколько роликов]
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { make } from './make.mjs';

const API = String(process.env.WORKER_URL || '').replace(/\/$/, ''), KEY = process.env.STUDIO_KEY, MAX = Number(process.argv[2] || process.env.MAX_REELS || 4), UNTIL = Date.now() + Number(process.env.MINUTES || 32) * 60000;
if (!API || !KEY) { console.error('Нужны WORKER_URL и STUDIO_KEY'); process.exit(1); }
const QUIET = process.env.QUIET === '1'; // журнал GitHub может быть открытым: названия и подробности туда не пишем
const NAP = Number(process.env.NAP_MS || 180000); // часы прыгнули дальше этого — компьютер спал, и ролик ни при чём
const auth = { authorization: 'Bearer ' + KEY }, ASSETS = join(import.meta.dirname, 'assets'), OUT = process.env.OUT_DIR || join(import.meta.dirname, '..', 'out');

async function api(path, init = {}, tries = 3) {
  for (let i = 1; ; i++) try {
    const r = await fetch(API + '/studio/' + path, { ...init, headers: { ...auth, ...init.headers }, signal: AbortSignal.timeout(150000) });
    if (r.status >= 500 && i < tries) throw new Error('сервер ответил ' + r.status); return r;
  } catch (e) { if (i >= tries) throw e; console.log('повтор', path.split('?')[0], e.message); await new Promise(ok => setTimeout(ok, 4000 * i)); }
}
const post = (path, body) => api(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

// Голос Google: ответ большой, поэтому разбираем его здесь, а не в «мозге».
async function voice(q) {
  const r = await post('voice', q); if (r.status !== 200) return null; const d = await r.json(), parts = (d.steps || []).filter(s => s.type === 'model_output').flatMap(s => s.content || []).filter(c => c.type === 'audio' && c.data);
  return parts.length ? Buffer.from(parts[0].data, 'base64') : null;
}
// Картинка от видеокарт Cloudflare. ref — портрет героя, чтобы он не менялся от сцены к сцене.
export async function picture(prompt, { w = 656, h = 1168, seed = 1, ref } = {}) {
  const r = await api(`image?w=${w}&h=${h}&seed=${seed}`, { method: 'POST', headers: { 'x-prompt': encodeURIComponent(prompt), 'content-type': 'application/octet-stream' }, body: ref || new Uint8Array(0) });
  if (r.status === 429) throw Object.assign(new Error('картинки на сегодня закончились'), { soft: true }); const d = await r.json().catch(() => ({})), b = d.image || (d.result && d.result.image);
  if (!r.ok || !b) throw new Error('картинка не вышла: ' + JSON.stringify(d.errors || d.error || r.status).slice(0, 200)); return Buffer.from(b, 'base64');
}
const names = dir => (existsSync(join(ASSETS, dir)) ? readdirSync(join(ASSETS, dir)).filter(f => /\.(jpg|png|webp)$/.test(f)) : []);

async function build(job) {
  const dir = join(OUT, String(job.n)), images = {}, s = job.scenario; rmSync(dir, { recursive: true, force: true }); mkdirSync(join(dir, 'art'), { recursive: true });
  for (const f of names('products')) images[f.replace(/\.\w+$/, '')] = `/assets/products/${f}`;
  let i = 0; for (const [name, a] of Object.entries(job.art || {})) {
    const face = a.who.length === 1 && join(ASSETS, 'cast', a.who[0] + '.jpg'), kept = `${job.bank || job.n}-${name}.jpg`; // картинка уже нарисована и просмотрена: у роликов банка по имени, у написанных ИИ по номеру
    if (existsSync(join(ASSETS, 'story', kept))) { images[name] = '/assets/story/' + kept; continue; }
    const b = await picture(a.prompt, { seed: (s.seed || 1) * 10 + i++, ref: face && existsSync(face) ? readFileSync(face) : undefined }), f = name + (b[0] === 0x89 ? '.png' : '.jpg'); writeFileSync(join(dir, 'art', f), b); images[name] = '/work/art/' + f; console.log('  картинка', name);
  }
  const r = await make({ scenario: s, images, dir, ask: ({ take = 0, ...q }) => voice({ ...q, seed: (s.seed || job.n) + take, best: !!job.again }), needs: job.needs || 'any' }); if (!r.ok) throw new Error('проверка: ' + r.bad.join('; '));
  for (const [kind, f] of [['video', r.video], ['cover', r.cover]]) { const u = await api(`file?n=${job.n}&kind=${kind}`, { method: 'PUT', headers: { 'content-type': 'application/octet-stream' }, body: readFileSync(f) }); if (!u.ok) throw new Error(`файл ${kind} не принят: ${await u.text()}`); }
  await api(`file?n=${job.n}&kind=story`, { method: 'PUT', headers: { 'content-type': 'application/octet-stream' }, body: readFileSync(r.story) }).catch(() => {}); // карточка для сторис: без неё ролик не хуже
  const d = await post('done', { n: job.n, length_ms: Math.round(r.info.duration * 1000), voice: r.info.voice, mood: r.info.mood, scenes: r.info.scenes, heard: r.info.heard, took: `собран за ${r.took.проверка} с` }); if (!d.ok) throw new Error('«мозг» не принял ролик: ' + await d.text());
  console.log(`  готов: ${r.info.duration} с, ${(r.info.bytes / 1048576).toFixed(1)} МБ, голос ${r.info.voice}${r.info.heard ? `, на слух ошибок ${r.info.heard.bad}%` : ''}, музыка ${r.info.mood}, ${r.took.проверка} с работы`);
}

async function main() {
  const skip = []; let made = 0, failed = 0, beat = Date.now(), slept = false; setInterval(() => { slept ||= Date.now() - beat > NAP; beat = Date.now(); }, 5000).unref();
  while (made + failed < MAX && skip.length < 20 && Date.now() < UNTIL) {
    const r = await api('next?skip=' + skip.join(',')).catch(() => null); if (!r || !r.ok) { console.error(r ? `«мозг» не отвечает: ${r.status} ${await r.text()}` : 'нет связи с «мозгом»'); return 1; }
    const job = await r.json(); if (!job.n) break; console.log(`Ролик ${job.n}${QUIET ? '' : ': ' + job.title}${job.again ? ' (живой голос)' : ''}`); slept = false;
    try { await build(job); made++; } catch (e) {
      if (slept || Date.now() - beat > NAP) Object.assign(e, { soft: true, message: 'компьютер уснул посреди ролика' });
      // кончились картинки или голос: ролик ни при чём, попытка не в счёт, пробуем следующий
      if (!e.soft) failed++; skip.push(job.n); console.error('  не вышло', QUIET ? '(причина в журнале «мозга»)' : e.message); await post('fail', { n: job.n, error: e.message, soft: !!e.soft }).catch(() => {});
    }
  }
  console.log(`Собрано: ${made}, не вышло: ${failed}`); return failed && !made ? 1 : 0;
}

// Без process.exit сразу после запросов в сеть: на Windows от этого падает сам Node. Таймер нужен, только если что-то не закрылось.
if (process.argv[1] && import.meta.filename === process.argv[1]) { process.exitCode = await main(); setTimeout(() => process.exit(), 15000).unref(); }
