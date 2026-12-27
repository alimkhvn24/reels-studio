// Сцены, из которых ИИ собирает ролик. Каждая функция возвращает { el, dur, at(t), cues, caps, ready }.
// cues — звуки (секунда, имя), caps — подписи к голосу. Безопасная зона Instagram: y 170–1490, справа 120 px занято кнопками.
import { W, H, clamp, lerp, pr, E, spring, rng, esc, el, css, tf, show, ICON, title, picture } from './engine.js';
import { reading } from './say.js';
import { duel, calc, crowd } from './money.js';

const CAP_TOP = 190;
const box = () => el('<div class="scene"></div>');
// Реплики после главной фразы (steps у хука и истории): вопрос героя, ответ другого. show — что написать на экране, если звучит иначе.
const answers = (s, i, c, from, where) => { let t = from; const caps = withIds(s, i).filter(x => x.say).map(x => { const d = c.voice(x.id, x.say), k = { t: t + 0.12, dur: d, text: x.show || x.say, ru: x.ru, id: x.id, ...where }; t += d + 0.12; return k; }); return { caps, end: t }; };
const note = (root, text) => { if (text) root.append(css(el(`<div class="foot">${esc(text)}</div>`), { top: '1462px' })); };

// ---------- хук и крупная фраза ----------
function hook(s, i, c, mode = 'punch') {
  const root = box(), cues = [], caps = [];
  const d = c.voice(`${i}`, s.say), more = answers(s, i, c, d, s.high ? { y: 1455, anchor: 'bottom' } : { y: CAP_TOP + 30 }), dur = Math.max(s.dur || 0, more.end + 0.3, 1.7);
  let pic = null;
  if (s.image) { pic = picture(c.img(s.image), s.move || 'in', s.shade || (s.high ? 'top' : 'bottom')); root.append(pic.node); }
  const prop = hookProp(s, c, cues);
  const low = !!s.image; // с картинкой текст внизу, предмет вверху, герой посередине; high — заголовок сверху, когда герой в нижней половине кадра
  const ttl = title(s.lines || [s.say], { top: s.high ? 200 : low ? 960 : prop ? 860 : 520, height: s.high ? 360 : low ? 400 : prop ? 440 : 700, size: s.image || prop ? 112 : 132 });
  let kick = null;
  if (s.kicker) { kick = el(`<div class="kick"><b>${esc(s.kicker)}</b></div>`); root.append(kick); }
  if (prop) root.append(prop.el);
  root.append(ttl.node);
  const ru = s.ru ? el(`<div class="ru">${esc(s.ru)}</div>`) : null;
  if (ru) root.append(ru);
  if (s.say) caps.push({ t: 0.02, dur: d, text: s.say, hidden: true, id: `${i}` }); caps.push(...more.caps);
  const rows = ttl.rows, beat = k => (s.beats === false || rows < 2 ? 0 : k * Math.min(i ? 1.25 : 0.8, d * 0.52 / (rows - 1))); // первый кадр раскрывается быстрее: там решают, листать ли дальше
  cues.push([0, mode === 'punch' ? 'boom' : 'whoosh']);
  for (let k = 1; k < rows; k++) if (beat(k) > 0.1) cues.push([beat(k), k === rows - 1 ? 'slam' : 'pop']);
  return {
    el: root, dur, cues, caps,
    ready() {
      if (pic) pic.place();
      ttl.place(c, 'хук');
      if (ru) ru.style.top = ttl.bottom + 34 + 'px';
      if (kick) kick.style.top = ttl.top - 118 + 'px';
      if (prop && prop.ready) prop.ready();
    },
    at(t) {
      if (pic) pic.at(t / dur);
      let shake = mode === 'punch' ? 11 * Math.exp(-t * 9) : 0;
      for (let k = 1; k < rows; k++) { const z = t - beat(k); if (beat(k) > 0.1 && z > 0) shake += 13 * Math.exp(-z * 10); }
      ttl.node.style.transform = `translate(${(Math.sin(t * 73) * shake).toFixed(1)}px,${(Math.cos(t * 61) * shake).toFixed(1)}px) scale(${(1 + 0.028 * t / dur).toFixed(4)})`;
      ttl.at(t, mode, 0.07, beat);
      if (ru) show(ru, mode === 'punch' ? 1 : pr(t, 0.25, 0.2));
      if (kick) kick.style.transform = `scale(${lerp(mode === 'punch' ? 1.1 : 0.7, 1, spring(t, 2.6, 0.5)).toFixed(4)})`;
      if (prop) prop.at(t);
    }
  };
}

// Предмет над хуком: сообщение, фото товара, часы, счётчик.
function hookProp(s, c, cues) {
  const p = s.prop, up = !!s.image;
  if (!p) return null;
  if (p.bubble) {
    const n = el(`<div class="abs" style="left:0;right:0;top:470px;display:flex;justify-content:center"><div class="bub" style="max-width:900px;padding:44px 64px 50px;border-radius:78px;border-bottom-right-radius:18px;font-size:92px;font-weight:800;color:#fff;background:linear-gradient(135deg,#6a54f0,#3f86f0);box-shadow:0 50px 120px -30px rgba(74,110,240,.9)">${esc(p.bubble)}</div></div>`);
    const b = n.firstElementChild;
    cues.push([0.02, 'msg']);
    return { el: n, ready() { let z = up ? 70 : 92; b.style.fontSize = z + 'px'; if (up) b.style.padding = '30px 48px 36px'; while (b.offsetHeight > (up ? 190 : 290) && z > 46) { z -= 4; b.style.fontSize = z + 'px'; } n.style.top = up ? '225px' : 780 - b.offsetHeight + 'px'; }, at: t => { b.style.transform = `scale(${lerp(0.86, 1, spring(t + 0.03, 2.5, 0.42)).toFixed(4)}) rotate(${(-1.6 + Math.sin(t * 2.1) * 0.7).toFixed(2)}deg)`; } };
  }
  if (p.photo) {
    const n = el(`<div class="snap" style="left:275px;top:250px;width:530px;height:560px"><div class="ph"><img src="${esc(c.img(p.photo))}"></div><span>${esc(p.label || '')}</span></div>`);
    cues.push([0.02, 'shutter']);
    return { el: n, at: t => tf(n, 0, lerp(-46, 0, spring(t + 0.05, 2, 0.5)), lerp(1.1, 1, spring(t + 0.05, 2.2, 0.45)), -4 + Math.sin(t * 1.7) * 1.2) };
  }
  if (p.time) {
    const n = el(`<div class="abs" style="left:0;right:0;top:${up ? 215 : 500}px;text-align:center;font:700 ${up ? 190 : 270}px/1 Unbounded;letter-spacing:-.06em"><span class="g">${esc(p.time)}</span></div>`);
    cues.push([0, 'tick'], [0.5, 'tick'], [1, 'tick'], [1.5, 'tick']);
    return { el: n, at: t => { n.style.transform = `scale(${lerp(1.16, 1, spring(t + 0.03, 2.2, 0.45)).toFixed(4)})`; } };
  }
  if (p.count) {
    const n = el(`<div class="abs" style="left:0;right:0;top:${up ? (p.unit ? 236 : 205) : 450}px;text-align:center;font:800 330px/1 Unbounded;letter-spacing:-.06em"></div>`), hue = p.bad ? 'loss' : 'g', unit = p.unit ? `<div class="unl">${esc(p.unit)}</div>` : '';
    const to = Number(p.count), pre = p.prefix || '';
    for (let k = 0; k < 9; k++) cues.push([k * 0.09, 'tick']);
    return { el: n, ready() { n.innerHTML = `<span class="${hue}">${pre}${to.toLocaleString('ru-RU')}</span>${unit}`; let z = up ? 210 : 330; n.style.fontSize = z + 'px'; while (n.firstElementChild.offsetWidth > 960 && z > 90) { z -= 10; n.style.fontSize = z + 'px'; } },
      at: t => { n.firstElementChild.textContent = pre + Math.round(to * lerp(0.35, 1, E.out(pr(t, 0, 0.9)))).toLocaleString('ru-RU'); n.style.transform = `scale(${(1 + 0.05 * Math.exp(-((t - 0.95) ** 2) * 90)).toFixed(4)})`; } };
  }
  return null;
}
const big = (s, i, c) => hook(s, i, c, 'rise');

// ---------- сообщения ----------
function bubble(x, c) {
  const side = x.from === 'c' ? 'c' : x.from === 'x' ? 'x' : 'b';
  if (x.wait) return el(`<div class="msg gap"><b>${esc(x.wait)}</b></div>`);
  if (x.photo) return el(`<div class="msg ${side}"><div class="photo"><img src="${esc(c.img(x.photo))}"></div></div>`);
  if (x.voice) {
    const r = rng(String(x.text || x.voice).length * 7 + 3);
    const bars = Array.from({ length: 27 }, () => `<i style="height:${(18 + r() * 82).toFixed(0)}%"></i>`).join('');
    return el(`<div class="msg ${side}"><div class="bub"><div class="vo"><div class="pl">${ICON.play()}</div><div class="wv">${bars}</div><div class="tm">0:${String(x.voice).padStart(2, '0')}</div></div>${x.text ? `<span class="tr">«${esc(x.text)}»</span>` : ''}</div></div>`);
  }
  if (x.card) return el(`<div class="msg ${side}"><div class="card"><div class="pic"><img src="${esc(c.img(x.card.img))}"></div><div class="in"><div class="nm">${esc(x.card.name)}</div><div class="pr">${esc(x.card.price)}</div>${x.card.note ? `<div class="nt">${esc(x.card.note)}</div>` : ''}</div></div></div>`);
  if (x.order) return el(`<div class="msg ${side}"><div class="order"><div class="hd"><div class="ck">${ICON.ok('#04121a', 42)}</div><div>${esc(x.order.title)}</div></div>${(x.order.lines || []).map(l => `<div class="ln">${esc(l)}</div>`).join('')}${x.order.sum ? `<div class="sm">${esc(x.order.sum)}</div>` : ''}</div></div>`);
  return el(`<div class="msg ${side}"><div class="bub">${esc(x.text)}${x.tr ? `<span class="tr">${esc(x.tr)}</span>` : ''}</div></div>`); // tr — перевод под сообщением, в роликах для обоих языков сразу
}
const read = x => (x.wait ? 0.85 : x.photo ? 0.95 : x.voice ? Math.max(1.5, reading(x.text) + 0.3) : x.card ? 1.5 : x.order ? 1.7 : reading(x.text));
const sound = x => (x.wait ? 'wait' : x.order ? 'cash' : x.card ? 'card' : x.from === 'c' ? 'send' : 'msg');

// Лента сообщений: расставляет события по времени и прокручивает к последнему.
function feed(list, c, { win, start, typing = 0.55, lead = 0 }) {
  const root = el('<div class="feed"></div>'), ev = [];
  let t = start, prev = '';
  const bot = x => x.from === 'b' && !x.wait;
  for (const x of list) {
    const e = { x, type: 0 };
    if (x.text || x.photo || x.voice || x.card || x.order || x.wait) {
      e.node = bubble(x, c); root.append(e.node);
      if (x.at != null) t = Math.max(t, start + x.at);
      if (bot(x) && prev !== 'b') { e.type = x.typing ?? typing; t += e.type; }
      prev = x.wait ? prev : x.from;
    }
    e.t = t;
    const v = x.say ? c.voice(x.id, x.say) : 0;
    e.voice = v;
    t += Math.max(e.node ? (x.hold ?? read(x)) : 0, v ? v + 0.12 : 0, x.pause || 0);
    ev.push(e);
  }
  const typ = el('<div class="typing"><i></i><i></i><i></i></div>');
  root.append(typ);
  let ys = [];
  return {
    root, ev, end: t + lead,
    ready() {
      let last = 0;
      ys = ev.map(e => { if (!e.node) return last; e.top = e.node.offsetTop; e.h = e.node.offsetHeight; last = Math.max(0, e.top + e.h - win); if (e.h > win) c.problem('сообщение выше экрана'); return last; });
    },
    at(q) {
      let y = 0, dots = null;
      ev.forEach((e, k) => {
        if (!e.node) return;
        const a = q - e.t;
        if (e.type && a > -e.type && a < 0) dots = e;
        const roll = e.type ? pr(q, e.t - e.type, 0.3) * clamp((e.top + 116 - win - y) / Math.max(1, ys[k] - y)) : 0;
        y = lerp(y, Math.max(y, ys[k]), E.out(Math.max(roll, pr(q, e.t - 0.04, 0.34))));
        const p = spring(a + 0.02, 2.9, 0.6);
        show(e.node, clamp((a + 0.02) / 0.09));
        const left = e.x.from !== 'c' && !e.x.wait;
        e.node.style.transformOrigin = e.x.wait ? '50% 50%' : left ? '0 100%' : '100% 100%';
        tf(e.node, 0, (1 - p) * 46, lerp(0.8, 1, p));
      });
      root.style.transform = `translateY(${(-y).toFixed(1)}px)`;
      show(typ, dots ? 1 : 0);
      if (dots) { typ.style.top = dots.top + 'px'; [...typ.children].forEach((n, k) => { n.style.transform = `translateY(${(-9 * Math.max(0, Math.sin(q * 11 - k * 0.9))).toFixed(1)}px)`; }); }
    },
    cues: () => ev.filter(e => e.node).flatMap(e => [...(e.type > 0.3 ? [[e.t - e.type + 0.05, 'type']] : []), [e.t, sound(e.x)]]),
    caps: y => ev.filter(e => e.x.say).map(e => ({ t: e.t, dur: e.voice, text: e.x.say, ru: e.x.ru, y, id: e.x.id }))
  };
}
const withIds = (s, i) => (s.steps || []).map((x, j) => ({ ...x, id: `${i}.${j}` }));

const mins = s => { const m = /^(\d\d?):(\d\d)$/.exec(s || ''); return m ? m[1] * 60 + +m[2] : null; };
const hhmm = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(Math.floor(m) % 60).padStart(2, '0')}`;

// ---------- переписка в телефоне ----------
function chat(s, i, c) {
  const root = box();
  const seller = s.who === 'seller';
  const steps = withIds(s, i).map(x => (seller && x.from === 'b' ? { ...x, from: 'x' } : x));
  if (s.say) steps.unshift({ say: s.say, ru: s.ru, id: `${i}` });
  const wants = steps.some(x => x.want != null), extra = wants || s.meter, TOP = extra ? 566 : 452, fd = feed(steps, c, { win: 1480 - TOP - 210, start: 0.42, lead: s.tail ?? 0.55 });
  const phone = el(`<div class="phone" style="top:${TOP}px"><div class="screen"><div class="head"><div class="ava"><div>${esc((s.shop || 'G').replace(/[^\p{L}]/gu, '').slice(0, 1).toUpperCase())}</div></div><div class="who"><b>${esc(s.shop || 'GetSavdo')}</b><span class="on">${esc(s.status || (c.ru ? 'онлайн' : 'onlayn'))}</span></div><div class="demo">demo</div>${s.clock ? `<div class="clock">${esc(s.clock)}</div>` : ''}</div></div></div>`);
  phone.firstElementChild.append(fd.root);
  root.append(phone);
  const clk = phone.querySelector('.clock');
  const jumps = []; let m = mins(s.clock);
  fd.ev.forEach(e => { if (e.x.clock && m != null) { const to = mins(e.x.clock); if (to != null) { jumps.push({ t: e.t, a: m, b: to < m ? to + 1440 : to, d: s.meter ? Math.max(0.8, (e.x.hold || 0.9) * 0.92) : 0.8 }); m = to; } } });
  const gauge = extra ? overlay(s, c, fd, jumps) : null; if (gauge) root.append(gauge.el);
  const hot = fd.ev.filter(e => e.x.card || e.x.order).map(e => e.t);
  return {
    el: root, dur: fd.end, cues: [[0, 'whoosh'], ...fd.cues(), ...(gauge ? gauge.cues : [])], caps: fd.caps(CAP_TOP),
    ready() { const b = phone.querySelector('.who b'); for (let z = 42; z > 28 && b.scrollWidth > b.clientWidth;) b.style.fontSize = (z -= 2) + 'px'; fd.ready(); if (gauge) gauge.ready(); }, // длинное название уменьшаем, а не обрезаем
    at(t) {
      const p = E.expo(pr(t, 0, 0.62));
      const bump = hot.reduce((z, h) => z + 0.022 * E.out(pr(t, h, 0.3)) * (1 - E.io(pr(t, h + 1.3, 0.6))), 0);
      const z = 1 + 0.018 * t / fd.end + bump;
      phone.style.transform = `perspective(2600px) translate(${(Math.sin(t * 0.7) * 5).toFixed(2)}px,${(lerp(760, 0, p) + Math.cos(t * 0.9) * 5).toFixed(2)}px) rotateY(${lerp(-16, 0, E.out(pr(t, 0, 0.9))) + Math.sin(t * 0.55) * 1.1}deg) rotateX(${lerp(12, 0, E.out(pr(t, 0, 0.8)))}deg) scale(${z.toFixed(4)})`;
      fd.at(t); if (gauge) gauge.at(t);
      if (clk && jumps.length) { let v = jumps[0].a; for (const j of jumps) if (t >= j.t) v = lerp(j.a, j.b, E.io(pr(t, j.t, j.d))); clk.textContent = hhmm(v); clk.style.color = jumps.some(j => t > j.t && t < j.t + j.d + 0.05) ? 'var(--a)' : ''; }
    }
  };
}

// Над телефоном: шкала «хочет купить» (падает от неудачной фразы) или счётчик, который считает деньги за каждую минуту молчания.
const FACE = v => (v >= 85 ? '😍' : v >= 60 ? '🙂' : v >= 35 ? '😐' : v > 5 ? '😒' : '🚶');
function overlay(s, c, fd, jumps) {
  if (s.meter) {
    const rate = Number(s.meter.rate) || 0, from = mins(s.clock) ?? 0, node = el(`<div class="meter"><small>${esc(s.meter.label || (c.ru ? 'Цена молчания' : 'Jimlik narxi'))}</small><div><b>0</b><em>${c.ru ? 'сум' : 'so‘m'}</em></div></div>`), b = node.querySelector('b'), cues = jumps.flatMap(j => Array.from({ length: Math.round(j.d / 0.13) }, (_, k) => [j.t + k * 0.13, 'tick']));
    return { el: node, cues, ready() {}, at(t) { let v = from, hot = false; for (const j of jumps) if (t >= j.t) { v = lerp(j.a, j.b, E.io(pr(t, j.t, j.d))); hot = t < j.t + j.d; } b.textContent = Math.round((v - from) * rate).toLocaleString('ru-RU'); node.style.transform = `translateY(${(hot ? Math.sin(t * 60) * 2.5 : 0).toFixed(1)}px) scale(${(E.out(pr(t, 0.1, 0.35)) * (hot ? 1.03 : 1)).toFixed(3)})`; node.classList.toggle('hot', hot); } };
  }
  const pts = fd.ev.filter(e => e.x.want != null).map(e => ({ t: e.t + 0.12, v: clamp(Number(e.x.want), 0, 100) })), node = el(`<div class="want"><span>${esc(s.want || (c.ru ? 'Хочет купить' : 'Olish istagi'))}</span><div class="tr"><i></i></div><b></b></div>`), bar = node.querySelector('i'), face = node.querySelector('b');
  const cues = pts.slice(1).map((p, k) => [p.t, p.v < pts[k].v ? 'buzz' : 'pop']);
  return { el: node, cues, ready() {}, at(t) { let v = pts[0].v, jolt = 0; pts.forEach((p, k) => { if (k && t >= p.t) { v = lerp(v, p.v, E.out(pr(t, p.t, 0.5))); if (p.v < pts[k - 1].v) jolt = 10 * Math.exp(-(t - p.t) * 6); } }); bar.style.width = Math.max(3, v).toFixed(1) + '%'; bar.style.background = v >= 60 ? 'linear-gradient(90deg,#28c98d,#4cf0b4)' : v >= 35 ? 'linear-gradient(90deg,#f0a53a,#ffd04f)' : 'linear-gradient(90deg,#d8304a,#ff5d6c)'; const f = FACE(v); if (face.textContent !== f) face.textContent = f; node.style.transform = `translateX(${(Math.sin(t * 70) * jolt).toFixed(1)}px) scale(${E.out(pr(t, 0.1, 0.35)).toFixed(3)})`; } };
}

// ---------- кто продаст быстрее: два чата друг над другом ----------
function split(s, i, c) {
  const root = box(), cues = [[0, 'whoosh']];
  const steps = withIds(s, i);
  const A = s.top || {}, B = s.bottom || {};
  // события двух половин идут по общему времени: at задаёт секунду, без at — следом за предыдущим
  let t = 0.45; const caps = [];
  const put = [];
  if (s.say) { const v = c.voice(`${i}`, s.say); caps.push({ t: 0.3, dur: v, text: s.say, ru: s.ru, y: 178, id: `${i}` }); t = Math.max(t, 0.3 + v * 0.55); }
  let free = caps.length ? caps[0].t + caps[0].dur + 0.1 : 0;
  for (const x of steps) {
    let v = 0;
    if (x.say) { v = c.voice(x.id, x.say); const a = Math.max(t, free); caps.push({ t: a, dur: v, text: x.say, ru: x.ru, y: 178, id: x.id }); free = a + v + 0.1; }
    if (x.side || x.both) { put.push({ ...x, t }); t += x.gap ?? Math.max(0.62, read(x) * 0.62); }
    else t = Math.max(t, free);
  }
  const mk = (h, cls, y) => { const n = el(`<div class="half ${cls}" style="top:${y}px;height:545px"><div class="tt">${esc(h.title || '')}</div><div class="fd"></div></div>`); root.append(n); return { n, fd: n.querySelector('.fd'), ev: [], win: 545 - 104 - 26 }; };
  const T = mk(A, 'bad', 372), G = mk(B, 'good', 945);
  for (const x of put) for (const h of x.both ? [T, G] : [x.side === 'top' ? T : G]) {
    const node = bubble({ ...x, from: x.both ? 'c' : x.from || 'b' }, c); h.fd.append(node); h.ev.push({ node, t: x.t, x });
    cues.push([x.t, sound(x.both ? { from: 'c' } : x)]);
  }
  const stampAt = Math.max(t, 0) + 0.05;
  const st = [[A.result, 'bad', T], [B.result, 'good', G]].filter(z => z[0]).map(([txt, cls, h], k) => { const n = el(`<div class="stamp ${cls}">${esc(txt)}</div>`); h.n.append(n); const a = stampAt + k * 0.7; cues.push([a, cls === 'bad' ? 'buzz' : 'cash']); return { n, a, r: cls === 'bad' ? -7 : 5 }; });
  const end = Math.max(stampAt + st.length * 0.7 + 0.9, free + 0.2);
  const tm = s.timer ? el('<div class="timer">0:00</div>') : null;
  if (tm) { tm.style.top = '879px'; root.append(tm); }
  return {
    el: root, dur: end, cues, caps,
    ready() {
      for (const h of [T, G]) { let last = 0; h.ys = h.ev.map(e => { e.top = e.node.offsetTop; last = Math.max(0, e.top + e.node.offsetHeight - h.win); return last; }); }
      for (const z of st) { let f = 62; while (z.n.offsetWidth > 860 && f > 34) { f -= 3; z.n.style.fontSize = f + 'px'; } }
    },
    at(q) {
      tf(T.n, lerp(-1100, 0, E.expo(pr(q, 0, 0.55))) + Math.sin(q * 0.8) * 3, 0, 1);
      tf(G.n, lerp(1100, 0, E.expo(pr(q, 0.08, 0.55))) + Math.cos(q * 0.8) * 3, 0, 1 + 0.012 * pr(q, 0, end));
      for (const h of [T, G]) {
        let y = 0;
        h.ev.forEach((e, k) => { const a = q - e.t, p = spring(a, 2.9, 0.6); show(e.node, clamp(a / 0.09)); e.node.style.transformOrigin = e.x.both || e.x.from === 'c' ? '100% 100%' : '0 100%'; tf(e.node, 0, (1 - p) * 40, lerp(0.8, 1, p)); y = lerp(y, Math.max(y, h.ys[k]), E.out(pr(q, e.t - 0.04, 0.3))); });
        h.fd.style.transform = `translateY(${(-y).toFixed(1)}px)`;
      }
      for (const z of st) { const a = q - z.a, p = spring(a, 3, 0.55); show(z.n, clamp(a / 0.06)); z.n.style.transform = `translate(-50%,-50%) scale(${lerp(2.1, 1, p).toFixed(3)}) rotate(${z.r}deg)`; }
      if (tm) { const v = Math.max(0, q - 0.45) * (s.speed || 1); tm.textContent = `${Math.floor(v / 60)}:${String(Math.floor(v % 60)).padStart(2, '0')}`; tm.style.transform = `scale(${spring(q - 0.2, 2.6, 0.55).toFixed(4)})`; }
    }
  };
}

// ---------- поиск товара по фото ----------
function match(s, i, c) {
  const root = box(), r = rng(c.seed + i * 31);
  const v = c.voice(`${i}`, s.say);
  const grid = el('<div class="abs" style="inset:0"></div>');
  const pics = [...new Set((s.tiles || []).filter(x => x !== s.found))];
  const N = 9, win = [4, 3, 5, 7][Math.floor(r() * 4)];
  const tiles = Array.from({ length: N }, (_, k) => {
    const id = k === win ? s.found : pics[k % Math.max(1, pics.length)] || s.found;
    const n = el(`<div class="tile" style="width:290px;height:290px;left:${81 + (k % 3) * 314}px;top:${560 + Math.floor(k / 3) * 314}px"><img src="${esc(c.img(id))}"></div>`);
    grid.append(n); return n;
  });
  const sel = el('<div class="sel" style="width:312px;height:312px"></div>'); grid.append(sel);
  root.append(grid);
  const snap = el(`<div class="snap" style="left:215px;top:500px;width:650px;height:760px"><div class="ph"><img src="${esc(c.img(s.photo))}"><div class="scan"></div></div><span>${esc(s.label || (c.ru ? 'Такое есть?' : 'Shunisi bormi?'))}</span></div>`);
  root.append(snap);
  const card = el(`<div class="abs" style="left:150px;top:470px;width:780px"><div class="card" style="width:780px"><div class="pic" style="height:640px"><img src="${esc(c.img(s.found))}"></div><div class="in"><div class="nm" style="font-size:54px">${esc(s.name || '')}</div>${s.price ? `<div class="pr" style="font-size:72px">${esc(s.price)}</div>` : ''}${s.note ? `<div class="nt" style="font-size:38px">${esc(s.note)}</div>` : ''}</div></div></div>`);
  root.append(card);
  const scan = 1.45, hops = [];
  let t = scan + 0.35, step = 0.07, last = -1;
  while (step < 0.34) { let k; do k = Math.floor(r() * N); while (k === last || k === win); hops.push({ t, k }); last = k; t += step; step *= 1.22; }
  const lock = t; hops.push({ t, k: win });
  const dur = Math.max(lock + 2.1, v + 0.5);
  const scanBar = snap.querySelector('.scan');
  return {
    el: root, dur, cues: [[0, 'shutter'], [0.1, 'scan'], [scan, 'whoosh'], ...hops.map((h, k) => [h.t, k === hops.length - 1 ? 'found' : 'tick'])],
    caps: s.say ? [{ t: 0.1, dur: v, text: s.say, ru: s.ru, y: CAP_TOP, id: `${i}` }] : [],
    ready() {},
    at(q) {
      const go = E.io(pr(q, scan - 0.1, 0.5));
      tf(snap, 0, lerp(0, -120, go), lerp(lerp(1.12, 1, spring(q + 0.05, 2.2, 0.5)), 0.5, go), lerp(-3, -8, go) + Math.sin(q * 1.4));
      show(snap, 1 - pr(q, scan + 0.1, 0.25));
      scanBar.style.top = lerp(-170, 640, (q / 0.72) % 1) + 'px';
      const won = q >= lock;
      tiles.forEach((n, k) => { const p = spring(q - scan - k * 0.025, 2.8, 0.6); const off = won && k !== win ? pr(q, lock + 0.15, 0.3) : 0; show(n, clamp((q - scan) / 0.12) * (1 - off * 0.9)); tf(n, 0, (1 - p) * 60, lerp(0.7, 1, p) * (won && k === win ? 1 + 0.12 * spring(q - lock, 3, 0.4) : 1)); });
      let h = null; for (const x of hops) if (q >= x.t) h = x;
      show(sel, h ? 1 - pr(q, lock + 0.45, 0.15) : 0);
      if (h) { sel.style.left = 81 - 11 + (h.k % 3) * 314 + 'px'; sel.style.top = 560 - 11 + Math.floor(h.k / 3) * 314 + 'px'; sel.style.transform = `scale(${won ? 1 + 0.12 * spring(q - lock, 3, 0.4) : 1})`; }
      show(grid, 1 - pr(q, lock + 0.5, 0.25));
      const a = q - lock - 0.45, p = spring(a, 2.3, 0.58); show(card, clamp(a / 0.12)); tf(card, 0, (1 - p) * 160, lerp(0.82, 1, p) * (1 + 0.02 * pr(q, lock, 2)));
    }
  };
}

// ---------- экран блокировки, лавина уведомлений ----------
function lock(s, i, c) {
  const root = box(), cues = [[0, 'boom']];
  const v = c.voice(`${i}`, s.say);
  let pic = null;
  if (s.image) { pic = picture(c.img(s.image), 'in', 'all'); root.append(pic.node); }
  const clk = css(el(`<div class="lockt">${esc(s.time || '02:47')}</div>`), { top: '430px' }), dat = css(el(`<div class="lockd">${esc(s.date || '')}</div>`), { top: '690px' });
  root.append(dat, clk);
  const list = s.notifs || [], total = Number(s.count) || list.length;
  const ns = []; let t = s.first ?? 0.08, gap = s.gap || 0.95;
  const shown = Math.max(list.length, Math.min(16, total));
  for (let k = 0; k < shown; k++) { ns.push({ t, x: list[k % list.length] }); cues.push([t, 'ding']); t += gap; gap = Math.max(0.12, gap * 0.8); }
  const dur = Math.max(t + 0.85, v + 0.4);
  ns.forEach(n => { n.el = el(`<div class="ntf"><div class="ic">${ICON.chat()}</div><div class="tx"><b>${esc(n.x.who)}</b><p>${esc(n.x.text)}</p></div>${total > 2 ? '' : `<em>${esc(n.x.when || (c.ru ? 'сейчас' : 'hozir'))}</em>`}</div>`); root.append(n.el); });
  const badge = total > 2 ? el('<div class="badge" style="right:56px;top:704px;min-width:184px;height:184px;padding:0 36px"></div>') : null;
  if (badge) root.append(badge);
  return {
    el: root, dur, cues,
    caps: s.say ? [{ t: 0.05, dur: v, text: s.say, ru: s.ru, y: 210, id: `${i}` }] : [],
    ready() { if (pic) pic.place(); if (s.say) clk.style.top = '445px'; },
    at(q) {
      if (pic) pic.at(q / dur);
      const pulse = ns.reduce((z, n) => z + (q >= n.t ? Math.exp(-(q - n.t) * 9) : 0), 0);
      clk.style.transform = `scale(${(1 + 0.012 * Math.min(1.5, pulse)).toFixed(4)})`;
      ns.forEach((n, k) => {
        const a = q - n.t;
        let above = 0; for (let z = k + 1; z < ns.length; z++) above += spring(q - ns[z].t, 3.2, 0.75);
        const p = spring(a, 3, 0.6), y = 790 + above * 192, far = clamp((y - 1290) / 260);
        show(n.el, clamp(a / 0.07) * (1 - far)); tf(n.el, 0, y - (1 - p) * 120, lerp(0.86, 1, p) * (1 - far * 0.1)); n.el.style.top = 0; n.el.style.zIndex = 20 - Math.min(18, Math.round(above));
      });
      if (badge) { const seen = ns.filter(n => q >= n.t).length; badge.textContent = seen >= ns.length ? total : Math.max(1, Math.round(total * (seen / ns.length) ** 1.6)); show(badge, seen > 1 ? 1 : 0); badge.style.transform = `scale(${(1 + 0.16 * Math.min(1, pulse)).toFixed(3)}) rotate(-6deg)`; }
    }
  };
}

// ---------- викторина ----------
function quiz(s, i, c) {
  const root = box(), v = c.voice(`${i}`, s.say), n = s.options.length;
  const ttl = title(s.lines || [s.question], { top: 205, height: 330, size: 84, min: 50 }); root.append(ttl.node);
  const ru = s.ru ? el(`<div class="ru">${esc(s.ru)}</div>`) : null; if (ru) root.append(ru);
  const ops = s.options.map((o, k) => { const [a, b] = Array.isArray(o) ? o : [o]; const e = el(`<div class="opt"><div class="no">${(c.ru ? 'АБВГ' : 'ABCD')[k]}</div><p>${esc(a)}${b ? `<small>${esc(b)}</small>` : ''}</p></div>`); root.append(e); return e; });
  const ring = el('<div class="ring"><svg width="230" height="230" viewBox="0 0 230 230"><circle cx="115" cy="115" r="96" fill="rgba(7,11,20,.7)" stroke="#27344f" stroke-width="18"/><circle class="arc" cx="115" cy="115" r="96" fill="none" stroke="var(--a)" stroke-width="18" stroke-linecap="round" stroke-dasharray="603" transform="rotate(-90 115 115)"/></svg><b>3</b></div>'); root.append(ring);
  const think = s.count || 3, start = Math.max(0.5 + n * 0.12, v + 0.1), open = start + think;
  const rv = s.reveal && s.reveal.say ? c.voice(`${i}.r`, s.reveal.say) : 0;
  const dur = open + Math.max(1.5, rv + 0.4);
  const cues = [[0, 'whoosh'], ...ops.map((_, k) => [0.35 + k * 0.12, 'pop']), ...Array.from({ length: think }, (_, k) => [start + k, 'tick2']), [open, 'found']];
  const caps = s.say ? [{ t: 0.05, dur: v, text: s.say, hidden: true, id: `${i}` }] : [];
  if (rv) caps.push({ t: open + 0.1, dur: rv, text: s.reveal.say, ru: s.reveal.ru, y: 1235, id: `${i}.r` });
  const arc = ring.querySelector('.arc'), num = ring.querySelector('b');
  return {
    el: root, dur, cues, caps,
    ready() {
      ttl.place(c, 'вопрос'); if (ru) ru.style.top = ttl.bottom + 20 + 'px';
      let y = (ru ? ttl.bottom + 20 + ru.offsetHeight : ttl.bottom) + 46; const h = Math.min(190, Math.max(140, (1190 - y) / n - 24));
      ops.forEach(o => { o.style.top = y + 'px'; o.style.height = h + 'px'; y += h + 24; }); ring.style.top = Math.min(1240, y + 14) + 'px';
      if (y > 1260) c.problem('викторина не влезла');
    },
    at(q) {
      ttl.at(q); if (ru) show(ru, pr(q, 0.3, 0.2));
      ops.forEach((o, k) => { const p = spring(q - 0.35 - k * 0.12, 2.7, 0.6), done = q >= open, ok = k === s.answer; o.classList.toggle('ok', done && ok); o.classList.toggle('no', done && !ok); show(o, clamp((q - 0.35 - k * 0.12) / 0.1) * (done && !ok ? lerp(1, 0.42, pr(q, open, 0.25)) : 1)); tf(o, (1 - p) * -120, 0, done && ok ? 1 + 0.045 * spring(q - open, 3, 0.4) : 1); });
      const left = clamp((open - q) / think); arc.style.strokeDashoffset = (603 * (1 - left)).toFixed(1); num.textContent = Math.max(1, Math.ceil(open - q)) > think ? think : Math.max(1, Math.ceil(open - q));
      show(ring, pr(q, start - 0.3, 0.2) * (1 - pr(q, open, 0.12))); ring.style.transform = `scale(${(1 + 0.07 * Math.exp(-((q - start) % 1) * 7) * (q > start ? 1 : 0)).toFixed(3)})`;
    }
  };
}

// ---------- число и точки-люди ----------
function stat(s, i, c) {
  const root = box(), v = c.voice(`${i}`, s.say), N = Number(s.big) || 0, P = Number(s.part) || 0;
  const num = css(el('<div class="num"><span class="g"></span></div>'), { top: '468px' }), un = css(el(`<div class="unit"></div>`), { top: '772px' });
  root.append(num, un);
  const dots = []; const cols = N > 60 ? 13 : 10, gap = N > 60 ? 66 : 84, size = N > 60 ? 45 : 60, rows = Math.ceil(N / cols);
  if (N && N <= 120) { const x0 = (W - (cols - 1) * gap - size) / 2; for (let k = 0; k < N; k++) { const n = el(`<i class="abs" style="left:${x0 + (k % cols) * gap}px;top:${902 + Math.floor(k / cols) * gap}px;width:${size}px;height:${size}px;border-radius:50%"></i>`); root.append(n); dots.push(n); } if (902 + rows * gap > 1500) c.problem('точки не влезли'); }
  note(root, s.note);
  const steps = withIds(s, i); const turn = P ? Math.max(1.5, v * (s.turn || 0.55)) : 99;
  let t = Math.max(P ? turn + 1.7 : 1.9, v + 0.3); const caps = s.say ? [{ t: 0.1, dur: v, text: s.say, ru: s.ru, y: CAP_TOP, id: `${i}` }] : [];
  for (const x of steps) if (x.say) { const d = c.voice(x.id, x.say); caps.push({ t, dur: d, text: x.say, ru: x.ru, y: CAP_TOP, id: x.id }); t += d + 0.15; }
  const cues = [[0, 'whoosh'], ...Array.from({ length: 8 }, (_, k) => [0.1 + k * 0.11, 'tick']), [1, 'pop'], ...(P ? [[turn, 'boom']] : [])];
  const span = num.firstElementChild, r = rng(c.seed + 5), order = dots.map((_, k) => [r(), k]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  const rank = []; order.forEach((k, z) => { rank[k] = z; });
  return {
    el: root, dur: t + 0.25, cues, caps, ready() { for (const l of [s.unit, s.part_label]) { un.textContent = l || ''; for (let k = 62; un.offsetHeight > 112 && k > 34;) un.style.fontSize = (k -= 2) + 'px'; } delete un.dataset.v; span.textContent = (s.pre || '') + N + (s.suf || ''); let z = 290; num.style.fontSize = z + 'px'; while (span.offsetWidth > 940 && z > 90) { z -= 10; num.style.fontSize = z + 'px'; } },
    at(q) {
      const two = q >= turn;
      span.textContent = (s.pre || '') + (two ? Math.round(lerp(N, P, E.out(pr(q, turn, 0.45)))) : Math.round(N * E.out(pr(q, 0.05, 0.95)))).toLocaleString('ru-RU') + (s.suf || '');
      num.style.transform = `scale(${(lerp(0.8, 1, spring(q + 0.04, 2.4, 0.5)) + (two ? 0.14 * Math.exp(-(q - turn) * 6) : 0)).toFixed(4)})`;
      const label = two ? s.part_label : s.unit; if (un.dataset.v !== label) { un.dataset.v = label; un.textContent = label || ''; } show(un, two ? pr(q, turn, 0.15) : pr(q, 0.2, 0.2));
      dots.forEach((n, k) => { const on = rank[k] < P && q > turn + rank[k] * 0.012; const p = spring(q - 0.1 - k * 0.0075, 3, 0.6); n.style.transform = `scale(${(p * (on ? 1 + 0.35 * Math.exp(-(q - turn - rank[k] * 0.012) * 7) : 1)).toFixed(3)})`; n.style.background = on ? 'var(--a)' : two ? '#1f2b45' : '#5f7296'; });
    }
  };
}

// ---------- список ----------
function list(s, i, c) {
  const root = box(), v = c.voice(`${i}`, s.say), abc = c.ru ? 'АБВГ' : 'ABCD', pic = s.image ? picture(c.img(s.image), s.move || 'in', 'all') : null; if (pic) root.append(pic.node);
  const ttl = title(s.lines || [s.title], { top: 190, height: 250, size: 84, min: 48 }); root.append(ttl.node);
  let t = s.say ? v + 0.15 : 0.7; const caps = s.say ? [{ t: 0.05, dur: v, text: s.say, hidden: true, id: `${i}` }] : [], cues = [[0, 'whoosh']];
  const items = s.items.map((x, j) => {
    const bad = x.ok === false, mark = s.vote ? abc[j] : x.ok == null ? j + 1 : bad ? ICON.no('#fff', 50) : ICON.ok('#04121a', 50);
    const n = el(`<div class="item"><div class="mk ${bad ? 'no' : ''}">${mark}</div><p>${esc(x.text)}${x.ru ? `<small>${esc(x.ru)}</small>` : ''}</p></div>`); root.append(n);
    const d = x.say ? c.voice(`${i}.${j}`, x.say) : 0; const e = { n, t }; if (d) caps.push({ t: t + 0.05, dur: d, text: x.say, hidden: true, id: `${i}.${j}` });
    cues.push([t, bad ? 'buzz' : 'pop']); t += Math.max(reading(x.text) + 0.25, d + 0.2); return e;
  });
  note(root, s.note); const end = t + (s.vote ? 1.3 : 0.45); if (s.vote) cues.push([end - 0.9, 'found']);
  return {
    el: root, dur: end, cues, caps,
    ready() { if (pic) pic.place(); ttl.place(c, 'список'); let y = Math.max(ttl.bottom + 44, 440); const hs = items.map(e => e.n.offsetHeight), sum = hs.reduce((a, b) => a + b, 0), gap = Math.min(36, Math.max(12, (1470 - y - sum) / items.length)); items.forEach((e, k) => { e.n.style.top = y + 'px'; e.g = css(el(`<div class="ghost"><b>${s.vote ? abc[k] : k + 1}</b></div>`), { top: y + 'px', height: hs[k] + 'px' }); root.insertBefore(e.g, items[0].n); y += hs[k] + gap; }); if (y > 1540) c.problem('список не влез'); },
    at(q) { ttl.at(q); if (pic) pic.at(q / end); items.forEach((e, k) => { show(e.g, pr(q, 0.15 + k * 0.1, 0.2) * (1 - pr(q, e.t, 0.12))); });
      items.forEach((e, k) => { const a = q - e.t, p = spring(a, 2.6, 0.58), next = items[k + 1]; const dim = (next ? pr(q, next.t, 0.25) * 0.42 : 0) * (s.vote ? 1 - pr(q, end - 0.9, 0.3) : 1); show(e.n, clamp(a / 0.1) * (1 - dim)); tf(e.n, (1 - p) * 200, 0, lerp(0.9, 1, p)); });
    }
  };
}

// ---------- кадр истории ----------
function story(s, i, c) {
  const root = box(), v = c.voice(`${i}`, s.say), low = { y: 1455, anchor: 'bottom' }, more = answers(s, i, c, v, low), talk = more.caps.length > 0, dur = Math.max(s.dur || 0, more.end + 0.22, 1.5); // talk: вопрос в облачке, ответ подписью
  const pic = picture(c.img(s.image), s.move || 'in'); root.append(pic.node);
  const tag = s.tag ? el(`<div class="kick" style="top:215px"><b>${esc(s.tag)}</b></div>`) : null; if (tag) root.append(tag);
  const math = (s.math || []).map((m, k, l) => ({ n: el(`<div class="mth">${esc(m).replace(/\*([^*]+)\*/g, '<b>$1</b>')}</div>`), t: (talk ? more.caps[0].t + 0.2 : 0.15) + k * Math.max(0.6, (talk ? more.end - v : v) * 0.75 / l.length) })), sums = math.length ? css(el('<div class="mths"></div>'), { top: s.math_y ? s.math_y + 'px' : tag ? '310px' : '205px' }) : null; if (sums) { math.forEach(m => sums.append(m.n)); root.append(sums); }
  let say = null; // реплика героя
  if (s.bubble) { say = el(`<div class="abs" style="left:70px;right:70px;top:${s.bubble_y || 330}px;display:flex;justify-content:${s.bubble_side === 'right' ? 'flex-end' : 'flex-start'}"><div class="bub" style="max-width:820px;background:#fff;color:#111a2c;font-weight:800;font-size:58px;border-bottom-${s.bubble_side === 'right' ? 'right' : 'left'}-radius:12px;box-shadow:0 30px 70px -20px rgba(0,0,0,.7)">${esc(s.bubble)}</div></div>`); root.append(say); }
  return {
    el: root, dur, cues: [[0, s.sfx || 'whoosh'], ...(s.bubble ? [[0.3, 'pop']] : []), ...math.map(m => [m.t, 'pop'])],
    caps: [...(s.say ? [{ t: 0.05, dur: v, text: s.say, ru: s.ru, ...low, id: `${i}`, hidden: talk && !!s.bubble }] : []), ...more.caps],
    ready() { pic.place(); for (const m of math) for (let z = 62; m.n.scrollWidth > 900 && z > 32;) m.n.style.fontSize = (z -= 2) + 'px'; },
    at(t) { pic.at(t / dur); for (const m of math) { const p = spring(t - m.t, 2.7, 0.5); show(m.n, clamp((t - m.t) / 0.08)); m.n.style.transform = `scale(${lerp(0.7, 1, p).toFixed(3)})`; } if (tag) tag.style.transform = `scale(${spring(t, 2.6, 0.55).toFixed(3)})`; if (say) { const p = spring(t - 0.28, 2.6, 0.5); show(say, clamp((t - 0.28) / 0.08)); say.style.transform = `scale(${lerp(0.7, 1, p).toFixed(3)})`; say.style.transformOrigin = s.bubble_side === 'right' ? '90% 100%' : '10% 100%'; } }
  };
}

// ---------- призыв: набираем слово в Директ ----------
function cta(s, i, c) {
  const root = box(), v = c.voice(`${i}`, s.say), word = s.word || 'TEST';
  const ttl = title(s.lines || [s.line], { top: 400, height: 380, size: 92, min: 50 }); root.append(ttl.node);
  const ru = s.ru ? el(`<div class="ru">${esc(s.ru)}</div>`) : null; if (ru) root.append(ru);
  const inp = el(`<div class="inp"><div class="ty"></div><div class="go">${ICON.send()}</div></div>`); root.append(inp);
  const logo = el('<div class="logo">Get<span class="g">Savdo</span></div>'); root.append(logo);
  const ty = inp.querySelector('.ty'), go = inp.querySelector('.go');
  const a = Math.max(0.45, v * 0.35), per = 0.13, press = a + word.length * per + 0.28, dur = Math.max(press + 0.85, v + 0.35);
  const cues = [[0, 'whoosh'], ...[...word].map((_, k) => [a + k * per, 'key']), [press, 'send'], [press + 0.12, 'found']];
  let shown = null;
  return {
    el: root, dur, cues, caps: s.say ? [{ t: 0.05, dur: v, text: s.say, hidden: true, id: `${i}` }] : [],
    ready() { ttl.place(c, 'призыв'); const y = ttl.bottom + 40; if (ru) ru.style.top = y + 'px'; const z = y + (ru ? ru.offsetHeight : 0) + 70; inp.style.top = z + 'px'; logo.style.top = z + 270 + 'px'; if (z + 340 > 1490) c.problem('призыв не влез'); },
    at(t) {
      ttl.at(t, 'rise', 0.05); if (ru) show(ru, pr(t, 0.3, 0.2));
      const k = clamp(Math.floor((t - a) / per) + 1, 0, word.length), txt = word.slice(0, k), key = txt + (Math.floor(t * 2.4) % 2);
      if (shown !== key) { shown = key; ty.innerHTML = `<span class="g">${esc(txt)}</span><u style="opacity:${Math.floor(t * 2.4) % 2 ? 0.15 : 1}"></u>`; }
      const p = spring(t - 0.12, 2.4, 0.6); show(inp, clamp((t - 0.1) / 0.1)); tf(inp, 0, (1 - p) * 130, 1 + 0.03 * Math.exp(-Math.abs(t - press) * 14));
      go.style.transform = `scale(${(t < press ? 1 + 0.05 * Math.sin(t * 7) : lerp(0.72, 1.12, spring(t - press, 3, 0.4))).toFixed(3)})`;
      show(logo, pr(t, 0.4, 0.25));
    }
  };
}

export const SCENES = { hook, big, chat, split, match, lock, quiz, stat, list, story, cta, duel, calc, crowd };
