// Проверка озвучки на слух: что прозвучало на самом деле и совпало ли это с текстом.
// Речь распознаёт отдельная программа на этом компьютере (HEAR, запускает её PYTHON). Нет её или видеокарта занята — ролик снимаем без проверки.
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { cyrillicRu, ru, speakable, uz } from './voice.mjs';

// Насколько услышанное похоже на текст. Цифры и названия с обеих сторон приводим к словам, чтобы «20%» и «двадцать процентов» совпали.
const words = (t, lang) => (lang === 'ru' ? cyrillicRu(speakable(t, lang)) : speakable(t, lang)).toLowerCase().replace(/ё/g, 'е').replace(/[ʻʼ‘’'`]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').filter(Boolean);
const far = (a, b) => { let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); p = q; } return p[b.length]; };
function match(text, heard, lang) {
  const a = words(text, lang), b = words(heard, lang), A = a.join(' '), d = [Array.from({ length: b.length + 1 }, (_, j) => j)], odd = (x, y) => far(x, y) / Math.max(x.length, y.length);
  for (let i = 1; i <= a.length; i++) { d.push([i]); for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + odd(a[i - 1], b[j - 1])); }
  const pairs = []; let i = a.length, j = b.length, want = [], got = []; const flush = () => { if (want.length || got.length) pairs.unshift([want, got]); want = []; got = []; };
  while (i || j) { // идём с конца и собираем соседние расхождения в одну строку; мелкие огрехи распознавания в одну-две буквы не показываем
    const o = i && j ? odd(a[i - 1], b[j - 1]) : 9; if (i && j && d[i][j] === d[i - 1][j - 1] + o) { i--; j--; if (o > 0.34) { want.unshift(a[i]); got.unshift(b[j]); } else flush(); }
    else if (i && d[i][j] === d[i - 1][j] + 1) want.unshift(a[--i]); else got.unshift(b[--j]);
  }
  flush(); return { bad: +(far(A, b.join(' ')) / Math.max(1, A.length) * 100).toFixed(1), pairs };
}
const show = pairs => pairs.map(([w, g]) => `«${w.join(' ')}» → «${g.join(' ')}»`);
export function compare(text, heard, lang) { const m = match(text, heard, lang); return { bad: m.bad, diff: show(m.pairs) }; }

// Дубль годится, если расхождений немного, целые куски не пропали и не добавились, а числа названы верно: в роликах про деньги ошибка в сумме хуже любой другой.
// poor — настолько мимо, что в ролик такое брать нельзя.
const LIMIT = 6;
const NUMBERS = new Set(Array.from({ length: 1000 }, (_, n) => [ru(n), uz(n)]).flat().join(' ').toLowerCase().replace(/ё/g, 'е').replace(/[‘’]/g, '').split(' ').concat('тысяча', 'тысячи', 'тысяч', 'миллион', 'миллиона', 'миллионов', 'ming', 'million'));
export function verdict(text, heard, lang) {
  const { bad, pairs } = match(text, heard, lang), nums = list => list.filter(w => NUMBERS.has(w)).join(' ');
  const sum = pairs.some(([w, g]) => nums(w) && nums(w) !== nums(g) && (nums(g) || !g.length)), piece = pairs.some(([w, g]) => Math.abs(w.length - g.length) >= 3);
  return { bad, diff: show(pairs), ok: bad <= LIMIT && !sum && !piece, poor: bad > LIMIT };
}

export async function ear(file, text, lang, { HEAR, PYTHON, FFMPEG } = process.env) {
  if (!HEAR || !PYTHON || !existsSync(HEAR)) return null; const out = file + '.json';
  const r = await new Promise(done => { let err = ''; const p = spawn(PYTHON, [HEAR, FFMPEG || 'ffmpeg', out, `${lang}:${file}`], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] }), late = setTimeout(() => p.kill(), 150000), ok = x => { clearTimeout(late); done(x); }; p.stderr.on('data', d => { err += d; }); p.on('error', e => ok(e.message)); p.on('close', c => ok(c === 0 ? '' : err || 'код ' + c)); });
  try { if (r) throw new Error(r); return verdict(text, JSON.parse(readFileSync(out, 'utf8'))[file], lang); } catch (e) { console.warn('  на слух не проверено:', String(e.message).trim().split('\n').at(-1).slice(0, 160)); return null; }
}
