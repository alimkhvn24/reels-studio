// Голос за кадром. Сначала бесплатный голос Google (через наш сервер, если есть ключ), запасной — Silero на том же компьютере.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { lines } from './stage/say.js';
import { SR, decode, trim } from './audio.mjs';

// ---------- числа словами ----------
const U1 = ['', 'bir', 'ikki', 'uch', 'to‘rt', 'besh', 'olti', 'yetti', 'sakkiz', 'to‘qqiz'], U10 = ['', 'o‘n', 'yigirma', 'o‘ttiz', 'qirq', 'ellik', 'oltmish', 'yetmish', 'sakson', 'to‘qson'];
const R1 = ['', 'один', 'два', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять', 'десять', 'одиннадцать', 'двенадцать', 'тринадцать', 'четырнадцать', 'пятнадцать', 'шестнадцать', 'семнадцать', 'восемнадцать', 'девятнадцать'];
const R10 = ['', '', 'двадцать', 'тридцать', 'сорок', 'пятьдесят', 'шестьдесят', 'семьдесят', 'восемьдесят', 'девяносто'], R100 = ['', 'сто', 'двести', 'триста', 'четыреста', 'пятьсот', 'шестьсот', 'семьсот', 'восемьсот', 'девятьсот'];
const form = (n, a, b, c) => (n % 100 > 10 && n % 100 < 20 ? c : n % 10 === 1 ? a : n % 10 > 1 && n % 10 < 5 ? b : c);
export function uz(n) {
  if (!n) return 'nol'; const out = [];
  for (const [v, w] of [[1e9, 'milliard'], [1e6, 'million'], [1e3, 'ming'], [1, '']]) {
    const k = Math.floor(n / v) % 1000; if (!k) continue;
    const h = Math.floor(k / 100), p = [h ? (h > 1 || v > 1 ? U1[h] + ' ' : 'bir ') + 'yuz' : '', U10[Math.floor(k / 10) % 10], U1[k % 10]].filter(Boolean).join(' ');
    out.push((v === 1000 && k === 1 ? '' : p + ' ') + w);
  }
  return out.join(' ').replace(/\s+/g, ' ').trim();
}
export function ru(n) {
  if (!n) return 'ноль'; const out = [];
  for (const [v, a, b, c] of [[1e9, 'миллиард', 'миллиарда', 'миллиардов'], [1e6, 'миллион', 'миллиона', 'миллионов'], [1e3, 'тысяча', 'тысячи', 'тысяч'], [1, '', '', '']]) {
    const k = Math.floor(n / v) % 1000; if (!k) continue;
    const d = k % 100; let w = [R100[Math.floor(k / 100)], d < 20 ? R1[d] : R10[Math.floor(d / 10)], d < 20 ? '' : R1[d % 10]].filter(Boolean).join(' ');
    if (v === 1000) w = w.replace(/один$/, 'одна').replace(/два$/, 'две');
    out.push(w, form(k, a, b, c));
  }
  return out.filter(Boolean).join(' ');
}
const ordinal = n => { const w = uz(n); return w + (/[aeiou‘]$/.test(w) ? 'nchi' : 'inchi'); };

// «38-й», «2-я», «5-го» по-русски: основа и окончание.
const O1 = ['', 'перв', 'втор', 'трет', 'четвёрт', 'пят', 'шест', 'седьм', 'восьм', 'девят', 'десят'], O10 = ['', '', 'двадцат', 'тридцат', 'сороков', 'пятидесят', 'шестидесят', 'семидесят', 'восьмидесят', 'девяност'];
const END = { й: 'ый', я: 'ая', е: 'ое', го: 'ого', му: 'ому', м: 'ом', х: 'ых', ю: 'ую' }, SOFT = { й: 'ий', я: 'ья', е: 'ье', го: 'ьего', му: 'ьему', м: 'ьем', х: 'ьих', ю: 'ью' };
export function nth(n, end = 'й') {
  const d = n % 100, k = d < 20 ? d : d % 10; if (!d) return n === 100 || n === 1000 ? (n === 100 ? 'сот' : 'тысячн') + END[end] : ru(n); const head = n - (k || d), stem = !k ? O10[d / 10] : k < 11 ? O1[k] : R1[k].slice(0, -1);
  return [head ? ru(head) : '', stem + (k === 3 ? SOFT : end === 'й' && (k === 2 || (k > 5 && k < 9) || d === 40) ? { й: 'ой' } : END)[end]].filter(Boolean).join(' ');
}
const SHE = '(?=(?:минут|секунд|недел|штук|фраз|сумк|цен|карт|девушк|кнопк|пар|подруг|строк)(?:а|у|ы|и|я|ю)(?![а-яё]))'; // «две минуты», а не «два минуты»
const russian = t => t.replace(/(\d+) (?=размер(?![а-яё]))/g, '$1-й ').replace(/(\d+)-(го|му|й|я|е|м|х|ю)(?![а-яё])/g, (_, n, e) => nth(+n, e)).replace(new RegExp('(\\d+) ' + SHE + '([а-яё]+)', 'g'), (_, n, w) => `${ru(+n).replace(/два$/, 'две').replace(/один$/, /[ую]$/.test(w) ? 'одну' : 'одна')} ${w}`);

// Текст с экрана → то, что можно произнести: без цифр, значков и смайликов.
export function speakable(text, lang = 'uz') {
  const num = lang === 'ru' ? ru : uz, plain = String(text).replace(/[*_«»"“”]/g, '').replace(/\p{Extended_Pictographic}/gu, '').replace(/(\d)[\s\u00a0](?=\d{3}(?!\d))/g, '$1');
  return (lang === 'ru' ? russian(plain) : plain)
    .replace(/(\d+)\s*%/g, (_, n) => num(+n) + (lang === 'ru' ? ' ' + form(+n, 'процент', 'процента', 'процентов') : ' foiz'))
    .replace(/\b(\d{1,2}):(\d{2})\b/g, (_, h, m) => (lang === 'ru' ? '' : 'soat ') + num(+h) + ' ' + (+m ? (+m < 10 ? num(0) + ' ' : '') + num(+m) : (lang === 'ru' ? 'ноль ноль' : '')))
    .replace(/(\d+)-(?=\p{L})/gu, (_, n) => (lang === 'ru' ? ru(+n) + ' ' : ordinal(+n) + ' '))
    .replace(/(\d+)ta(?=\p{L}*)/gu, (_, n) => (lang === 'ru' ? ru(+n) + ' ta' : uz(+n) + 'ta'))
    .replace(/\d+/g, n => num(+n)).replace(/\s*[—–:;]\s*/g, ', ').replace(/[()[\]/\\+#@]/g, ' ').replace(/\s+([,.!?])/g, '$1').replace(/\s+/g, ' ').trim();
}

// Узбекская латиница → кириллица: запасной голос читает её чище.
const NAMES = [[/GetSavdo/gi, 'Гет савдо'], [/Instagram/gi, 'Инстаграм'], [/Telegram/gi, 'Телеграм'], [/\bAI\b/g, 'сунъий интеллект'], [/Threads/gi, 'Тредс'], [/WhatsApp/gi, 'Вотсап'], [/\bCRM\b/g, 'си ар эм'], [/\bTEST\b/gi, 'тест'], [/\bDEMO\b/gi, 'демо'], [/online|onlayn/gi, 'онлайн']];
const PAIR = { 'yo‘': 'йў', 'o‘': 'ў', 'g‘': 'ғ', sh: 'ш', ch: 'ч', yo: 'ё', yu: 'ю', ya: 'я', ye: 'е', ts: 'ц' };
const ONE = { a: 'а', b: 'б', c: 'к', d: 'д', e: 'е', f: 'ф', g: 'г', h: 'ҳ', i: 'и', j: 'ж', k: 'к', l: 'л', m: 'м', n: 'н', o: 'о', p: 'п', q: 'қ', r: 'р', s: 'с', t: 'т', u: 'у', v: 'в', w: 'в', x: 'х', y: 'й', z: 'з', '’': 'ъ' };
export function cyrillic(text) {
  let s = String(text); for (const [a, b] of NAMES) s = s.replace(a, b);
  s = s.toLowerCase().replace(/([og])[ʻ'`‘’ʼ]/g, '$1‘').replace(/[ʼ'`]/g, '’').replace(/s’h/g, 'сҳ');
  s = s.replace(/yo‘|o‘|g‘|sh|ch|yo|yu|ya|ye|ts/g, m => PAIR[m]).replace(/(^|[^\p{L}’])e/gu, '$1э').replace(/([аоуиэеўяюё])e/g, '$1э');
  return s.replace(/[a-z’]/g, m => ONE[m]).replace(/[^\p{Script=Cyrillic}\s.,!?-]/gu, ' ').replace(/\s+/g, ' ').trim();
}

// ---------- одна дорожка на все фразы → отдельные фразы ----------
// Голос иногда молчит внутри фразы дольше, чем между фразами, поэтому одной длины паузы мало. Берём такие места, при которых
// каждая фраза звучит с одной и той же скоростью (считаем только саму речь, без тишины), а паузы между фразами подлиннее.
const FRAME = Math.round(SR * 0.02);
function pauses(x, k = 0.035) { // тишина не короче 0,16 с; talk[i] — сколько кадров речи было до кадра i
  const env = [], gaps = [], talk = [0]; let peak = 0, a = -1;
  for (let i = 0; i + FRAME <= x.length; i += FRAME) { let s = 0; for (let j = 0; j < FRAME; j++) s += x[i + j] ** 2; const v = Math.sqrt(s / FRAME); env.push(v); peak = Math.max(peak, v); }
  const lim = Math.max(0.0025, peak * k); env.forEach((v, i) => { const quiet = v < lim; talk.push(talk[i] + !quiet); if (quiet) { if (a < 0) a = i; } else { if (a > 0 && i - a >= 8) gaps.push({ a, b: i, len: (i - a) * 0.02 }); a = -1; } });
  return { gaps, talk };
}
function split(gaps, talk, len, rate) {
  const n = len.length - 1, m = gaps.length, T = gaps.map(g => talk[g.a]), best = Array.from({ length: n }, () => new Array(m).fill(Infinity)), prev = best.map(() => new Array(m).fill(-1));
  const off = (i, t) => Math.log(Math.max(1, t) / (len[i] * rate[i])) ** 2 / (0.034 + 18 / len[i] ** 2); // короткие фразы гуляют по скорости сильнее длинных
  for (let i = 0; i < n; i++) for (let k = i; k < m; k++) for (let p = i ? i - 1 : k - 1; p < k; p++) { const v = (i ? best[i - 1][p] : 0) + off(i, T[k] - (i ? T[p] : 0)) - Math.min(1.4, gaps[k].len) * 3; if (v < best[i][k]) { best[i][k] = v; prev[i][k] = p; } }
  let k = -1, low = Infinity; for (let j = n - 1; j < m; j++) { const v = best[n - 1][j] + off(n, talk.at(-1) - T[j]); if (v < low) { low = v; k = j; } } if (k < 0) return null;
  const cuts = []; for (let i = n - 1; i >= 0; i--) { cuts.unshift(k); k = prev[i][k]; } return { cuts, spoken: [...cuts.map(c => T[c]), talk.at(-1)].map((t, i) => t - (i ? T[cuts[i - 1]] : 0)) };
}
export function cut(x, texts, who = []) { // who — кто говорит: у рассказчика и героя разная скорость
  if (texts.length === 1) return [trim(x)];
  const len = texts.map(t => Math.max(3, String(t).replace(/[^\p{L}\p{N}]+/gu, ' ').trim().length)), sum = len.reduce((s, v) => s + v, 0);
  for (const k of [0.035, 0.06, 0.1]) {
    const { gaps, talk } = pauses(x, k), pace = talk.at(-1) / sum; let rate = len.map(() => pace), r = null; if (gaps.length < texts.length - 1) continue;
    for (let turn = 0; turn < 2; turn++) { r = split(gaps, talk, len, rate); if (!r) break; const by = {}; r.spoken.forEach((t, i) => { const w = by[who[i] || ''] ||= { t: 40 * pace, c: 40 }; w.t += t; w.c += len[i]; }); rate = len.map((_, i) => by[who[i] || ''].t / by[who[i] || ''].c); }
    // если какая-то фраза вышла подозрительно короткой или длинной, лучше взять запасной голос, чем испортить ролик
    if (r && r.spoken.every((t, i) => { const q = t / (len[i] * rate[i]), wide = len[i] < 12 ? 3.5 : 2.2; return q < wide && q > 1 / wide; })) { const at = r.cuts.map(c => Math.round((gaps[c].a + gaps[c].b) / 2 * FRAME)); return [0, ...at].map((p, i) => trim(x.slice(p, at[i] ?? x.length))); }
  }
  return null;
}
// Тишина внутри фразы не длиннее трети секунды: в коротком ролике она звучит как обрыв. Многоточие оставляет паузу подлиннее.
export function tighten(x, most = 0.34) {
  const keep = Math.round(most * SR), out = []; let from = 0; for (const g of pauses(x).gaps) { const extra = (g.b - g.a) * FRAME - keep; if (extra <= 0) continue; const at = g.a * FRAME + (keep >> 1); out.push(x.subarray(from, at)); from = at + extra; }
  if (!from) return x; out.push(x.subarray(from)); const r = new Float32Array(out.reduce((n, p) => n + p.length, 0)); let p = 0; for (const q of out) { r.set(q, p); p += q.length; } return r;
}

// Русский текст для запасного голоса: названия кириллицей, лишние знаки убраны. Ударения и «ё» модель ставит сама.
const RU_NAMES = [[/\bAI\b/g, 'искусственный интеллект'], ...NAMES];
export function cyrillicRu(text) { let s = String(text); for (const [a, b] of RU_NAMES) s = s.replace(a, b); return s.replace(/[^\p{Script=Cyrillic}\s.,!?-]/gu, ' ').replace(/\s+/g, ' ').trim(); }

const model = () => process.env.SILERO_MODEL || join(import.meta.dirname, '..', '.cache', 'silero.pt');
function silero(list, dir, lang) {
  if (!existsSync(model())) return null;
  const jobs = join(dir, 'silero.json'); writeFileSync(jobs, JSON.stringify(list.map(l => ({ id: l.id, text: (lang === 'ru' ? cyrillicRu : cyrillic)(speakable(l.text, lang)).replace(/([^.!?])$/, '$1.') }))));
  const r = spawnSync(process.env.PYTHON || 'python3', [join(import.meta.dirname, 'silero.py'), model(), jobs, dir, lang === 'ru' ? 'ru_ekaterina' : 'uzb_saida'], { encoding: 'utf8' });
  if (r.status !== 0) { console.warn('запасной голос не сработал:', String(r.stderr || r.error).slice(-400)); return null; }
  return Object.fromEntries(list.map(l => [l.id, trim(decode(join(dir, l.id + '.wav')))]));
}

// Узбекские oʻ и gʻ для Google пишем настоящей буквой ʻ (U+02BB), а не кавычкой: в пробе голосов с ней было меньше всего ошибок.
const letters = t => t.replace(/([og])[‘'`]/gi, '$1ʻ').replace(/(\p{L})’(?=\p{L})/gu, '$1ʼ');
// ask — функция, которая просит у сервера голос Google и возвращает WAV или null. needs: 'google' — запасной голос не подходит.
// ear — проверка на слух (ear.mjs). Дубль не разделился на фразы или сказан не так — просим второй, другим голосом, и берём лучший. Оба плохие — ролик ждёт завтра.
const TAKES = 2;
export async function voiceover(scenario, dir, ask, needs, ear) {
  mkdirSync(dir, { recursive: true });
  const list = lines(scenario), lang = scenario.lang || 'uz', said = list.map(l => speakable(l.text, lang)); if (!list.length) return { clips: {}, by: 'без голоса' }; let best = null, takes = 0;
  if (ask) try {
    for (let k = 0; k < TAKES; k++) {
      const wav = await ask({ lang, host: scenario.host, take: k, lines: list.map((l, i) => ({ text: letters(said[i]), style: l.style, by: l.by })) }); if (!wav) break; takes++;
      const f = join(dir, `google${k || ''}.wav`); writeFileSync(f, wav); const parts = cut(decode(f), said, list.map(l => (l.by && l.by !== scenario.host ? l.by : ''))); if (!parts) { console.warn('  дубль не разделился на фразы'); continue; }
      const heard = ear ? await ear(f, list.map(l => l.text).join(' '), lang) : null; if (heard && !heard.ok) console.warn(`  на слух: расхождений ${heard.bad}%`);
      if (!best || heard && (heard.ok || heard.bad < (best.heard ? best.heard.bad : 100))) best = { parts, heard }; if (!heard || heard.ok) break;
    }
  } catch (e) { console.warn('голос Google:', e.message); }
  const h = best && best.heard; if (h && h.poor) throw Object.assign(new Error(`озвучка: в двух дублях слышно не то, расхождений ${h.bad}%: ${h.diff.slice(0, 3).join('; ')}`), { voice: true });
  if (best) return { clips: Object.fromEntries(list.map((l, i) => [l.id, tighten(best.parts[i], /…/.test(l.text) ? 0.6 : 0.34)])), by: 'google', heard: h && { bad: h.bad, takes, diff: h.ok ? [] : h.diff.slice(0, 3) } };
  if (needs === 'google' && takes) throw Object.assign(new Error('озвучка: голос не разделился на фразы'), { voice: true });
  const clips = needs !== 'google' ? silero(list, dir, lang) : null;
  return clips ? { clips, by: 'silero' } : { clips: {}, by: 'без голоса' };
}
export const durations = clips => Object.fromEntries(Object.entries(clips).map(([k, v]) => [k, +(v.length / SR).toFixed(3)]));
