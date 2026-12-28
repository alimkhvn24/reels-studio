// Мелкие инструменты анимации. Всё считается от времени t: один и тот же кадр всегда выглядит одинаково.
import { words } from './say.js';

export const W = 1080, H = 1920;
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, p) => a + (b - a) * p;
export const pr = (t, start, dur) => clamp((t - start) / dur);
export const E = {
  out: p => 1 - (1 - p) ** 3,
  in: p => p ** 3,
  io: p => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2),
  expo: p => (p >= 1 ? 1 : 1 - 2 ** (-10 * p))
};
// Пружина: 0 → 1 с лёгким перелётом.
export const spring = (t, f = 2.6, z = 0.5) => (t <= 0 ? 0 : 1 - Math.exp(-z * 6.2832 * f * t) * Math.cos(6.2832 * f * Math.sqrt(1 - z * z) * t));
export function rng(seed) { // одинаковый «случай» при одинаковом зерне
  let a = (seed >>> 0) || 1;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const glue = s => String(s ?? '').replace(/(\d) (?=\d{3}(?!\d))/g, '$1\u00a0'); // «4 900 000» не разрывается между строками
// В русских заголовках короткое слово не остаётся одно в строке: «в следующий», «на 3 дня» переносятся вместе.
export const stick = s => glue(s).replace(/ (?=[—–](?: |$)|(?:бы|же|ли)(?![а-яё]))/giu, '\u00a0').replace(/(?<![а-яё])(\d{1,3}|[а-яё]{1,2}) (?=\*?([\p{L}\d]+))/giu, (m, a, w) => (/[а-яё]/i.test(a + w) && w.length < 13 && !/^(?:бы|же|ли)$/i.test(a) ? a + '\u00a0' : m)); // тире и «бы, же, ли» держатся за слово слева
export const esc = s => glue(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export function el(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }
export const css = (n, o) => { for (const k in o) n.style[k] = o[k]; return n; };
export const tf = (n, x = 0, y = 0, s = 1, r = 0) => { n.style.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) scale(${s.toFixed(4)})${r ? ` rotate(${r.toFixed(2)}deg)` : ''}`; };
export const show = (n, o) => { n.style.opacity = o <= 0.003 ? '0' : o >= 0.997 ? '1' : o.toFixed(3); n.style.visibility = o <= 0.003 ? 'hidden' : 'visible'; };

export const ICON = {
  ok: (c = 'currentColor', s = 44) => `<svg width="${s}" height="${s}" viewBox="0 0 40 40"><path d="M8 21l8 9L33 10" fill="none" stroke="${c}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  no: (c = 'currentColor', s = 44) => `<svg width="${s}" height="${s}" viewBox="0 0 40 40"><path d="M10 10l20 20M30 10L10 30" fill="none" stroke="${c}" stroke-width="6" stroke-linecap="round"/></svg>`,
  chat: (c = '#fff', s = 62) => `<svg width="${s}" height="${s}" viewBox="0 0 48 48"><path d="M13 5h22a9 9 0 0 1 9 9v13a9 9 0 0 1-9 9H22l-10 8v-8a9 9 0 0 1-8-9V14a9 9 0 0 1 9-9z" fill="${c}"/></svg>`,
  send: (c = '#04121a', s = 58) => `<svg width="${s}" height="${s}" viewBox="0 0 48 48"><path d="M24 40V9M11 21L24 8l13 13" fill="none" stroke="${c}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  play: (c = '#3f6bf0', s = 40) => `<svg width="${s}" height="${s}" viewBox="0 0 40 40"><path d="M12 7l22 13-22 13z" fill="${c}"/></svg>`
};

// Подогнать размер шрифта, чтобы блок влез по ширине и высоте. Возвращает false, если не влез даже самым мелким.
export function fit(node, maxW, maxH, size, min, parts = '.w') {
  for (let s = size; ; s -= Math.max(2, Math.round(s * 0.04))) {
    node.style.fontSize = Math.max(s, min) + 'px';
    const wide = [...node.querySelectorAll(parts)].some(w => w.offsetWidth > maxW);
    if (!wide && node.offsetHeight <= maxH) return true;
    if (s <= min) return false;
  }
}

// Заголовок: строки, слова отдельно, *слово* красится в фирменный градиент.
export function title(rows, { top, height, size = 118, min = 54, valign = 'center' }) {
  const node = el('<div class="title"></div>');
  const ws = [];
  const all = Array.isArray(rows) ? rows : [rows];
  all.forEach((row, line) => {
    const ln = el('<span class="ln"></span>');
    let hot = false;
    stick(row).split(/(\*)/).forEach(part => {
      if (part === '*') { hot = !hot; return; }
      part.split(/([ \t\n]+)/).forEach(w => {
        if (!w) return;
        if (/^\s+$/.test(w)) { ln.append(' '); return; }
        const n = el(hot ? `<span class="w hl"><span class="t">${esc(w)}</span></span>` : `<span class="w">${esc(w)}</span>`);
        ln.append(n); ws.push({ n, hot, line });
      });
    });
    node.append(ln);
  });
  return {
    node, ws, rows: all.length,
    place(c, name) {
      if (!fit(node, W - 140, height, size, min)) c.problem(`${name}: заголовок не влез`);
      const h = node.offsetHeight;
      node.style.top = (valign === 'center' ? top + (height - h) / 2 : top) + 'px';
      this.bottom = parseFloat(node.style.top) + h;
      this.top = parseFloat(node.style.top);
    },
    // punch: текст виден с первого кадра и «впечатывается»; rise: слова выскакивают по очереди.
    // beat(k): на какой секунде появляется строка k (первая видна сразу).
    at(t, mode = 'rise', step = 0.07, beat = () => 0) {
      ws.forEach(({ n, hot, line }, i) => {
        const q0 = t - beat(line);
        if (mode === 'punch' || beat(line) > 0.1) {
          const first = mode === 'punch' && beat(line) <= 0.1;
          const s = 1 + (first ? (hot ? 0.22 : 0.10) : 0.75) * (1 - spring(q0 + 0.02, first ? 2.4 : 3.1, first ? 0.42 : 0.6));
          n.style.transform = `scale(${s.toFixed(4)})`; n.style.opacity = first ? 1 : clamp(q0 / 0.05);
        } else {
          const q = t - i * step, p = spring(q, 2.7, 0.62);
          n.style.transform = `translateY(${((1 - p) * 60).toFixed(1)}px) scale(${lerp(hot ? 0.6 : 0.85, 1, p).toFixed(4)})`;
          n.style.opacity = clamp(q / 0.1);
        }
      });
    }
  };
}

// Бесплатная нейросеть иногда заканчивает картинку глухой тёмной полосой вместо тени. Где полоса начинается: доля высоты, 1 — её нет. px — точки RGBA построчно.
export function bandTop(px, w, h) {
  let y = h; for (; y > h / 2; y--) {
    let lo = 255, hi = 0, sum = 0; for (let i = (y - 1) * w * 4, e = i + w * 4; i < e; i += 4) { const v = px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11; lo = Math.min(lo, v); hi = Math.max(hi, v); sum += v; }
    if (hi - lo > 26 || sum / w > 64) break;
  }
  return h - y < h * 0.03 ? 1 : y / h;
}
const band = im => { try { const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 64; c.height = 584; x.drawImage(im, 0, 0, 64, 584); return bandTop(x.getImageData(0, 0, 64, 584).data, 64, 584); } catch { return 1; } }; // картинку с чужого адреса прочитать нельзя

// Картинка во весь экран с медленным движением камеры.
export function picture(src, move = 'in', shade = 'bottom') {
  const node = el(`<div class="img"><img src="${esc(src)}"></div>`);
  const im = node.firstElementChild;
  const g = { bottom: 'linear-gradient(180deg,rgba(5,8,15,.62) 0%,rgba(5,8,15,.05) 24%,rgba(5,8,15,.10) 46%,rgba(5,8,15,.86) 74%,rgba(5,8,15,.96) 100%)',
    top: 'linear-gradient(180deg,rgba(5,8,15,.9) 0%,rgba(5,8,15,.66) 26%,rgba(5,8,15,.08) 42%,rgba(5,8,15,.06) 62%,rgba(5,8,15,.8) 82%,rgba(5,8,15,.95) 100%)',
    all: 'linear-gradient(180deg,rgba(5,8,15,.72),rgba(5,8,15,.58) 40%,rgba(5,8,15,.86))', none: 'none',
    duel: 'linear-gradient(180deg,rgba(5,8,15,.88) 0%,rgba(5,8,15,.6) 32%,rgba(5,8,15,.06) 48%,rgba(5,8,15,.05) 64%,rgba(5,8,15,.8) 82%,rgba(5,8,15,.95) 100%)' }[shade];
  node.append(css(el('<div class="shade"></div>'), { background: g }));
  let base = 1; const low = shade === 'duel'; // над схваткой висят счётчики, внизу подпись: лица поднимаем между ними
  return {
    node,
    place(up = 0) { // up — поднять картинку. Низ поднятой и всё над чёрной полосой плавно тает, иначе на светлом кадре видна резкая черта
      const r = Math.max(W / im.naturalWidth, H / im.naturalHeight), b = band(im) * 100; base = r * (low ? 1.18 : 1.04); im.style.width = im.naturalWidth + 'px'; im.style.margin = `${-im.naturalHeight / 2 - up}px 0 0 ${-im.naturalWidth / 2}px`;
      if (up || b < 100) im.style.maskImage = `linear-gradient(#000 ${Math.min(up ? 74 : 100, b - 8).toFixed(1)}%,transparent ${b.toFixed(1)}%)`;
    },
    at(p) {
      const q = E.io(clamp(p)) * 0.5 + clamp(p) * 0.5;
      const m = { in: [1, 1.17, 0, 0, 0, -30], out: [1.18, 1.02, 0, 0, -26, 0], left: [1.14, 1.14, 60, -60, 0, 0], right: [1.14, 1.14, -60, 60, 0, 0], up: [1.14, 1.16, 0, 0, 60, -60] }[move] || [1, 1.15, 0, 0, 0, 0];
      im.style.transform = `translate(${lerp(m[2], m[3], q).toFixed(2)}px,${(lerp(m[4], m[5], q) - (low ? 125 : 0)).toFixed(2)}px) scale(${(base * (low ? lerp(1, 1.06, q) : lerp(m[0], m[1], q))).toFixed(5)})`;
    }
  };
}

// Подписи к голосу: по 2 строки, активное слово подсвечено, мелкий перевод ниже.
export class Captions {
  constructor(node) { this.node = node; this.list = []; this.cur = null; }
  add(cap) { // {t, dur, text, ru, y}
    const ws = words(cap.text, cap.dur);
    const chunks = []; let cur = [];
    const len = l => l.reduce((s, x) => s + x.w.length + 1, 0);
    for (const w of ws) {
      if (cur.length && len(cur) + w.w.length > (cap.max || 46)) { chunks.push(cur); cur = []; }
      cur.push(w);
      if (/[.!?…]$/.test(w.w) && len(cur) > 16) { chunks.push(cur); cur = []; }
    }
    if (cur.length) { if (chunks.length && len(cur) < 9) chunks[chunks.length - 1].push(...cur); else chunks.push(cur); }
    this.list.push({ ...cap, chunks });
  }
  at(t) {
    const c = this.list.find(x => t >= x.t - 0.04 && t < x.t + x.dur + (x.tail ?? 0.18));
    if (!c) { if (this.cur) { this.node.innerHTML = ''; this.cur = null; } return; }
    const q = t - c.t;
    let k = c.chunks.findIndex(ch => q < ch[ch.length - 1].t + ch[ch.length - 1].d);
    if (k < 0) k = c.chunks.length - 1;
    const id = c.t + ':' + k;
    if (this.cur !== id) {
      this.cur = id;
      this.node.innerHTML = (c.bare ? '' : `<div class="uz">${c.chunks[k].map(x => `<span>${esc(x.w)}</span>`).join(' ')}</div>`) + (c.ru ? `<div class="rus">${esc(c.ru)}</div>` : '');
      this.node.style.top = c.y + 'px';
      const uz = this.node.querySelector('.uz');
      if (uz) { let s = 62; while (uz.offsetHeight > 160 && s > 46) { s -= 3; uz.style.fontSize = s + 'px'; } }
      if (c.anchor === 'bottom') this.node.style.top = (c.y - this.node.offsetHeight) + 'px';
      if (c.anchor === 'middle') this.node.style.top = (c.y - this.node.offsetHeight / 2) + 'px';
    }
    const uz = this.node.querySelector('.uz');
    if (!uz) return;
    c.chunks[k].forEach((x, i) => {
      const n = uz.children[i], on = q >= x.t - 0.03, now = on && q < x.t + x.d;
      const pop = on ? spring(q - x.t + 0.03, 3.2, 0.55) : 0;
      n.style.opacity = on ? 1 : 0.34;
      n.style.color = now ? 'var(--a)' : '';
      const grow = Math.min(0.06, 10 / (n.offsetWidth || 1)); // длинное слово растёт меньше, чтобы не прилипало к соседнему
      n.style.transform = `translateY(${((1 - pop) * 6).toFixed(1)}px) scale(${(now ? 1 + grow * pop : 1).toFixed(4)})`;
    });
  }
}
