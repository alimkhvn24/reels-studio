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
// Ищем паузы и выбираем те, что лучше всего совпадают с длиной текста.
export function cut(x, texts) {
  const n = texts.length; if (n === 1) return [trim(x)];
  const w = Math.round(SR * 0.02), env = []; let peak = 0;
  for (let i = 0; i + w <= x.length; i += w) { let s = 0; for (let j = 0; j < w; j++) s += x[i + j] ** 2; const v = Math.sqrt(s / w); env.push(v); peak = Math.max(peak, v); }
  const gaps = []; let a = -1; const lim = Math.max(0.0025, peak * 0.035);
  env.forEach((v, i) => { if (v < lim) { if (a < 0) a = i; } else { if (a > 0 && i - a >= 8) gaps.push({ mid: (a + i) / 2 * w, len: (i - a) * 0.02 }); a = -1; } });
  if (gaps.length < n - 1) return null;
  const len = texts.map(t => t.length + 6), total = len.reduce((s, v) => s + v, 0), want = []; let c = 0; for (let i = 0; i < n - 1; i++) { c += len[i]; want.push(c / total * x.length); }
  const cost = (i, g) => Math.abs(g.mid - want[i]) / SR - Math.min(1.4, g.len) * 2.2, best = want.map(() => gaps.map(() => [Infinity, -1]));
  for (let i = 0; i < n - 1; i++) for (let k = i; k < gaps.length; k++) { if (!i) { best[0][k] = [cost(0, gaps[k]), -1]; continue; } for (let p = i - 1; p < k; p++) { const v = best[i - 1][p][0] + cost(i, gaps[k]); if (v < best[i][k][0]) best[i][k] = [v, p]; } }
  let k = gaps.map((_, j) => j).reduce((m, j) => (best[n - 2][j][0] < best[n - 2][m][0] ? j : m), n - 2); const cuts = [];
  for (let i = n - 2; i >= 0; i--) { cuts.unshift(Math.round(gaps[k].mid)); k = best[i][k][1]; }
  const parts = [0, ...cuts, x.length].slice(0, -1).map((s, i, all) => trim(x.slice(s, all[i + 1] ?? x.length)));
  // если какая-то фраза вышла подозрительно короткой или длинной, лучше взять запасной голос, чем испортить ролик
  const rate = parts.map((p, i) => texts[i].length / (p.length / SR)), mid = [...rate].sort((q, r) => q - r)[Math.floor(n / 2)];
  return rate.every(r => r > mid * 0.42 && r < mid * 2.4) ? parts : null;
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

// ask — функция, которая просит у сервера голос Google и возвращает WAV или null. needs: 'google' — запасной голос не подходит.
export async function voiceover(scenario, dir, ask, needs) {
  mkdirSync(dir, { recursive: true });
  const list = lines(scenario), lang = scenario.lang || 'uz'; if (!list.length) return { clips: {}, by: 'без голоса' };
  if (ask) try {
    const wav = await ask({ lang, lines: list.map(l => ({ text: speakable(l.text, lang), style: l.style })) });
    if (wav) { const f = join(dir, 'google.wav'); writeFileSync(f, wav); const parts = cut(decode(f), list.map(l => speakable(l.text, lang))); if (parts) return { clips: Object.fromEntries(list.map((l, i) => [l.id, parts[i]])), by: 'google' }; console.warn('голос Google не разделился на фразы, беру запасной'); }
  } catch (e) { console.warn('голос Google:', e.message); }
  const clips = needs !== 'google' ? silero(list, dir, lang) : null;
  return clips ? { clips, by: 'silero' } : { clips: {}, by: 'без голоса' };
}
export const durations = clips => Object.fromEntries(Object.entries(clips).map(([k, v]) => [k, +(v.length / SR).toFixed(3)]));
