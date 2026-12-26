// Сцены про деньги: два магазина со счётчиками, чек с расчётом, толпа покупателей. Хозяин магазина должен увидеть свою сумму.
import { clamp, lerp, pr, E, spring, rng, esc, el, css, tf, show, title, picture } from './engine.js';
import { reading } from './say.js';

const box = () => el('<div class="scene"></div>');
const foot = (root, text) => { if (text) root.append(css(el(`<div class="foot">${esc(text)}</div>`), { top: '1462px' })); };
const number = v => (typeof v === 'number' ? v : /^\d[\d\s\u00a0]*$/.test(String(v ?? '')) ? Number(String(v).replace(/\D/g, '')) : null);
const digits = n => Math.round(n).toLocaleString('ru-RU').replace(/\s/g, '\u00a0');
const clockOf = s => { const m = /^(\d\d?):(\d\d)$/.exec(s || ''); return m ? m[1] * 60 + +m[2] : null; };
const hhmm = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(Math.floor(m) % 60).padStart(2, '0')}`;
function shrink(n, max, from, min = 24) { let z = from; n.style.fontSize = z + 'px'; while (n.scrollWidth > max && z > min) n.style.fontSize = (z -= 2) + 'px'; }

// ---------- кто заработал больше: две карточки со счётчиками, день идёт, итог закрыт до конца ----------
export function duel(s, i, c) {
  const root = box(), cues = [[0, 'boom']], caps = [], rows = s.rows || [], CAP = 1440;
  const intro = s.say ? c.voice(`${i}`, s.say) : 0; if (intro) caps.push({ t: 0.05, dur: intro, text: s.say, ru: s.ru, y: CAP, anchor: 'bottom', id: `${i}` });
  let t = 0; const ph = (s.steps || []).map((x, k) => {
    const own = x.say ? c.voice(`${i}.${k}`, x.say) : 0, lead = k ? 0.12 : intro + 0.1, open = x.win ? Math.max(0.5, own * (x.at ?? 0.62)) : 0, p = { ...x, t, open: t + open, len: Math.max(x.hold || 1.8, (own || !k ? lead + own : 0) + 0.2, x.win ? open + 2 : 0) };
    if (own) caps.push({ t: t + lead, dur: own, text: x.say, ru: x.ru, y: CAP, anchor: 'bottom', id: `${i}.${k}` }); t += p.len; return p;
  });
  const pics = [], put = (name, at) => { const p = picture(c.img(name), pics.length % 2 ? 'out' : 'in', 'duel'); root.append(p.node); pics.push({ p, t: at }); };
  if (s.image) put(s.image, 0); ph.forEach(p => { if (p.image) { put(p.image, p.t); cues.push([p.t, 'whoosh']); } });
  const ttl = s.lines ? title(s.lines, { top: 178, height: 176, size: 80, min: 46 }) : null; if (ttl) root.append(ttl.node);
  const Y = ttl ? 380 : 214, side = (h, k) => { const n = el(`<div class="vs ${k ? 'r' : 'l'}" style="left:${k ? 550 : 60}px;top:${Y}px"><div class="nm"><b>${esc(h.name)}</b></div>${rows.map(r => `<div class="rw"><span>${esc(r)}</span><i></i></div>`).join('')}</div>`); root.append(n); return { n, v: [...n.querySelectorAll('.rw i')] }; };
  const two = [side(s.left || {}, 0), side(s.right || {}, 1)], pill = el('<div class="day"><b></b></div>'); root.append(pill); foot(root, s.note);
  const last = ph.at(-1), win = last && last.win ? (last.win === 'r' ? 1 : 0) : -1;
  // дорожка каждого числа: растёт от фазы к фазе, а «???» открывается в конце
  const track = two.map((_, k) => rows.map((_, r) => { let was = 0; return ph.map(p => { const raw = (k ? p.r : p.l)[r], to = number(raw), hid = was == null && to != null, e = { t: hid ? p.open + (k === win ? 0.55 : 0) : p.t, dur: hid ? 0.6 : Math.min(2.6, p.len * 0.8), from: was ?? 0, to, raw, hid }; was = to; return e; }); }));
  if (win >= 0) cues.push([last.open, 'buzz'], [last.open + 0.55, 'cash'], [last.open + 0.62, 'slam']);
  ph.forEach((p, k) => { if (k) cues.push([p.t, 'pop']); for (let z = 0; z < Math.min(9, p.len * 4); z++) if (!p.win) cues.push([p.t + 0.12 + z * 0.24, 'tick']); });
  return {
    el: root, dur: t, cues, caps,
    ready() {
      pics.forEach(x => x.p.place()); if (ttl) ttl.place(c, 'схватка');
      two.forEach((h, k) => { shrink(h.n.querySelector('.nm b'), 424, 38, 22); rows.forEach((_, r) => { const lab = h.v[r].previousElementSibling, wide = Math.max(...ph.map(p => String((k ? p.r : p.l)[r]).length)); shrink(lab, 196, 32, 22); h.v[r].textContent = '8'.repeat(wide); shrink(h.v[r], 420 - lab.offsetWidth - 14, 54, 26); h.v[r].textContent = ''; }); });
      pill.style.top = Y + two[0].n.offsetHeight + 26 + 'px';
    },
    at(q) {
      pics.forEach((x, k) => { const on = q >= x.t && (!pics[k + 1] || q < pics[k + 1].t + 0.3); x.p.node.style.display = on ? '' : 'none'; if (on) { x.p.at((q - x.t) / ((pics[k + 1] ? pics[k + 1].t : t) - x.t)); x.p.node.style.opacity = k ? clamp((q - x.t) / 0.28) : 1; } });
      if (ttl) ttl.at(q, 'punch', 0.07, () => 0);
      const done = win >= 0 && q >= last.open + 0.55, jolt = win >= 0 && q > last.open ? 9 * Math.exp(-(q - last.open) * 8) + (done ? 12 * Math.exp(-(q - last.open - 0.55) * 7) : 0) : 0;
      two.forEach((h, k) => {
        const p = spring(q + 0.08 - k * 0.06, 2.6, 0.62), z = done ? (k === win ? 1 + 0.045 * spring(q - last.open - 0.55, 2.6, 0.4) : 1 - 0.05 * pr(q, last.open + 0.55, 0.25)) : 1;
        tf(h.n, (1 - p) * (k ? 300 : -300) + Math.sin(q * 71 + k) * jolt, Math.cos(q * 63) * jolt * 0.6, z); h.n.classList.toggle('won', done && k === win); h.n.style.filter = done && k !== win ? 'saturate(.35) brightness(.72)' : '';
        rows.forEach((_, r) => { let e = null; for (const x of track[k][r]) if (q >= x.t || !e) e = x.hid && q < x.t ? e : x; const n = h.v[r], v = e.to == null ? String(e.raw) : digits(lerp(e.from, e.to, e.hid ? E.out(pr(q, e.t, e.dur)) : pr(q, e.t, e.dur))); if (n.textContent !== v) n.textContent = v; n.className = e.to == null ? 'hid' : e.hid ? 'open' : ''; n.style.transform = e.to == null ? `scale(${(1 + 0.05 * Math.sin(q * 6 + k)).toFixed(3)})` : e.hid ? `scale(${(1 + 0.5 * Math.exp(-(q - e.t) * 6)).toFixed(3)})` : ''; });
      });
      let cur = ph[0], old = null; for (const p of ph) if (q >= p.t) { old = cur === p ? old : cur; cur = p; } const a = old && clockOf(old.time), b = clockOf(cur.time); pill.firstElementChild.textContent = a != null && b != null ? hhmm(lerp(a, b, E.io(pr(q, cur.t, 0.9)))) : cur.time || ''; show(pill, cur.time ? 1 : 0); pill.style.transform = `scale(${(1 + 0.18 * Math.exp(-(q - cur.t) * 7)).toFixed(3)})`; pill.classList.toggle('end', !!cur.win);
    }
  };
}

// ---------- чек: строки выезжают из кассы одна за другой, внизу итог ----------
export function calc(s, i, c) {
  const root = box(), cues = [[0, 'whoosh']], caps = [], CAP = 190, SLOT = 1400; let pic = null;
  if (s.image) { pic = picture(c.img(s.image), s.move || 'in', 'all'); root.append(pic.node); }
  const wrap = el(`<div class="abs" style="left:0;right:0;top:0;height:${SLOT}px;overflow:hidden"></div>`), paper = el(`<div class="rcpt"><div class="hd"><b>${esc(s.title || '')}</b></div></div>`); wrap.append(paper); root.append(wrap, el(`<div class="slot" style="top:${SLOT - 14}px"></div>`)); foot(root, s.note);
  const v = s.say ? c.voice(`${i}`, s.say) : 0; if (v) caps.push({ t: 0.05, dur: v, text: s.say, ru: s.ru, y: CAP, id: `${i}` });
  const list = s.rows || [], spoken = list.some(x => x.say); let t = spoken ? v + 0.1 : 0.3; const gap = spoken || !v ? 0 : (v - 0.2) / list.length;
  const line = (x, cls) => { const n = el(`<div class="${cls}${x.bad ? ' bad' : x.good ? ' good' : ''}"><span>${esc(x.text)}</span><b>${esc(x.value)}</b></div>`); paper.append(n); return n; };
  const rows = list.map((x, j) => { const n = line(x, 'rl'), d = x.say ? c.voice(`${i}.${j}`, x.say) : 0, e = { n, t: Math.max(0.2, t), x }; if (d) caps.push({ t: e.t + 0.02, dur: d, text: x.say, ru: x.ru, y: CAP, id: `${i}.${j}` }); cues.push([e.t, 'key'], [e.t + 0.08, 'key'], [e.t + 0.16, 'tick']); t = e.t + (d ? d + 0.12 : gap || Math.max(0.75, reading(x.text + x.value) * 0.8)); return e; });
  const sum = s.total || {}, tn = line(sum, 'tt'), T = Math.max(t, v ? v + 0.1 : 0), sv = sum.say ? c.voice(`${i}.r`, sum.say) : 0, n = /^\D*\d[\d\s\u00a0]*\D*$/.test(sum.value || '') ? number(String(sum.value).replace(/[^\d\s\u00a0]/g, '').trim()) : null, pre = String(sum.value || '').match(/^\D*/)[0], suf = String(sum.value || '').match(/\D*$/)[0];
  if (sv) caps.push({ t: T + 0.05, dur: sv, text: sum.say, ru: sum.ru, y: CAP, id: `${i}.r` });
  cues.push([T, 'key'], [T + 0.1, 'key'], [T + 0.55, sum.bad ? 'slam' : 'cash']); const dur = Math.max(T + 2.1, T + sv + 0.4), val = tn.querySelector('b'); let hs = [], full = 0, pop = 0.3;
  return {
    el: root, dur, cues, caps,
    ready() {
      if (pic) pic.place(); shrink(paper.querySelector('.hd b'), 740, 50, 30); for (const r of rows) shrink(r.n.querySelector('b'), 420, 50, 30); shrink(val, 780, 92, 44); pop = clamp(860 / Math.max(1, val.offsetWidth) - 1, 0.04, 0.3); // на ударе сумма не вылезает за край чека
      hs = rows.map(r => r.n.offsetTop + r.n.offsetHeight + 26); full = paper.offsetHeight; if (full > 960) c.problem('чек не влез');
    },
    at(q) {
      if (pic) pic.at(q / dur); let h = lerp(0, paper.querySelector('.hd').offsetHeight + 20, E.out(pr(q, 0, 0.3)));
      rows.forEach((r, k) => { const p = pr(q, r.t, 0.24); h = lerp(h, Math.max(h, hs[k]), Math.min(1, Math.ceil(p * 4) / 4 * 0.5 + p * 0.5)); r.n.style.opacity = p > 0 ? 1 : 0; });
      const off = E.out(pr(q, T + 0.28, 0.34)); h = lerp(h, full + 70 * off, E.out(pr(q, T, 0.26))); const jolt = q > T + 0.55 ? 13 * Math.exp(-(q - T - 0.55) * 8) : 0;
      paper.style.transform = `translate(${(Math.sin(q * 70) * jolt).toFixed(1)}px,${(SLOT - h).toFixed(1)}px) rotate(${(-1.4 * off).toFixed(2)}deg) scale(${(1 + 0.02 * off).toFixed(4)})`;
      const p = E.out(pr(q, T + 0.05, 0.5)); if (n != null) val.textContent = pre + digits(n * p) + (suf.trim() ? '\u00a0' + suf.trim() : ''); val.style.transform = `scale(${(1 + (q > T + 0.55 ? pop * Math.exp(-(q - T - 0.55) * 7) : 0)).toFixed(3)})`;
    }
  };
}

// ---------- толпа: люди написали, часть краснеет и уходит, у каждого ушедшего своя цена ----------
const SKIN = ['#f3cda9', '#e9b88f', '#dba277'], HAIR = ['#2b1d14', '#17110d', '#3b271a', '#5b3b23'], COAT = ['#5f7fe8', '#33a1a3', '#8f6bff', '#e08a3c', '#4c9f70', '#c9607f', '#6b7a99', '#d9b23c'], pick = (r, l) => l[Math.floor(r() * l.length)];
function person(r) {
  const skin = pick(r, SKIN), hair = pick(r, HAIR), coat = pick(r, COAT), kind = r();
  const back = kind < 0.42 ? `<path d="M24 52C22 6 98 6 96 52v40c-7 9-15 3-15-8H39c0 11-8 17-15 8z" fill="${hair}"/>` : kind < 0.55 ? `<path d="M22 56C16 4 104 4 98 56c2 26-8 42-38 42S20 82 22 56z" fill="${coat}"/>` : '';
  const top = kind < 0.42 ? `<path d="M30 48C30 18 90 18 90 48 78 42 70 30 60 30S42 42 30 48z" fill="${hair}"/>` : kind < 0.55 ? `<path d="M31 46C32 22 88 22 89 46 78 34 42 34 31 46z" fill="${coat}"/>` : kind < 0.75 ? '<path d="M31 36c3-20 55-20 58 0l1 7H30z" fill="#141a26"/><path d="M40 33q5-9 10 0M55 31q5-9 10 0M70 33q5-9 10 0" fill="none" stroke="#fff" stroke-width="3"/>' : `<path d="M29 50C24 16 96 16 91 50 86 38 78 34 60 34S34 38 29 50z" fill="${hair}"/>`;
  return `<svg viewBox="0 0 120 140" width="100%" height="100%">${back}<path class="bd" d="M10 140c0-38 22-50 50-50s50 12 50 50z" fill="${coat}"/><path d="M48 74h24v20a12 9 0 0 1-24 0z" fill="${skin}" style="filter:brightness(.86)"/><circle class="fc" cx="60" cy="54" r="30" fill="${skin}"/>${top}<circle cx="49" cy="55" r="3.6" fill="#1b2130"/><circle cx="71" cy="55" r="3.6" fill="#1b2130"/><path class="ok" d="M50 66q10 9 20 0" fill="none" stroke="#1b2130" stroke-width="3.6" stroke-linecap="round"/><path class="sad" d="M50 71q10-9 20 0" fill="none" stroke="#1b2130" stroke-width="3.6" stroke-linecap="round"/></svg>`;
}
export function crowd(s, i, c) {
  const root = box(), N = Math.max(1, Math.min(40, Number(s.count) || 12)), r = rng(c.seed + i * 17), v = s.say ? c.voice(`${i}`, s.say) : 0, CAP = 190, caps = v ? [{ t: 0.05, dur: v, text: s.say, ru: s.ru, y: CAP, id: `${i}` }] : [];
  const cues = [[0, 'whoosh'], ...Array.from({ length: Math.min(9, N) }, (_, k) => [0.12 + k * 0.1, 'pop'])], head = el('<div class="cnt"><b></b><span></span></div>'); root.append(head); foot(root, s.note);
  const cols = N <= 8 ? 4 : N <= 15 ? 5 : N <= 20 ? 5 : N <= 30 ? 6 : 8, lines = Math.ceil(N / cols), cell = 920 / cols, size = Math.min(cell * 0.8, 730 / lines / 1.24), rowH = size * 1.24, top = 700 + (740 - lines * rowH) / 2;
  const all = Array.from({ length: N }, (_, k) => { const inRow = Math.min(cols, N - Math.floor(k / cols) * cols), x = 540 - inRow * cell / 2 + (k % cols) * cell + (cell - size) / 2, y = top + Math.floor(k / cols) * rowH, pos = `left:${x.toFixed(0)}px;top:${y.toFixed(0)}px;width:${size.toFixed(0)}px;height:${(size * 1.167).toFixed(0)}px`, gh = el(`<i class="gst" style="${pos}"></i>`), n = el(`<div class="man" style="${pos}">${person(r)}<em>?</em></div>`); root.append(gh, n); return { n, gh, k, x, y }; });
  const shuffled = all.map(m => [r(), m]).sort((a, b) => a[0] - b[0]).map(x => x[1]), gone = [], steps = s.steps || []; let t = Math.max(1.5, v + 0.12);
  const marks = steps.map((x, j) => {
    const d = x.say ? c.voice(`${i}.${j}`, x.say) : 0, from = x.kind === 'gold' ? gone : shuffled, who = from.filter(m => (x.kind === 'gold' ? !m.gold : !m.bad)).slice(0, Number(x.take) || 0), e = { ...x, t, who };
    who.forEach((m, k) => { const at = t + 0.15 + k * Math.min(0.22, 1.2 / who.length); if (x.kind === 'gold') { m.gold = at; m.tag = el(`<div class="tag">${esc(x.tag || '')}</div>`); css(m.tag, { left: clamp(m.x + size / 2, 205, 875) + 'px', top: m.y + size * 0.42 + 'px' }); root.append(m.tag); cues.push([at, 'cash']); } else { m.bad = at; gone.push(m); if (k < 7) cues.push([at, 'pop']); } });
    cues.push([t, x.kind === 'gold' ? 'boom' : 'buzz']); if (d) caps.push({ t: t + 0.05, dur: d, text: x.say, ru: x.ru, y: CAP, id: `${i}.${j}` }); t += Math.max(x.hold || 1.9, d + 0.15); return e;
  });
  const num = head.querySelector('b'), lab = head.querySelector('span');
  return {
    el: root, dur: t + 0.1, cues, caps,
    ready() { num.textContent = N; for (const l of [s.label, ...steps.map(x => x.label)]) { lab.textContent = l || ''; for (let z = 58; lab.offsetHeight > 150 && z > 34;) lab.style.fontSize = (z -= 2) + 'px'; } },
    at(q) {
      let m = null; for (const x of marks) if (q >= x.t) m = x; const at = m ? m.t : 0, val = m ? m.who.length : Math.round(N * E.out(pr(q, 0.05, 0.9)));
      num.textContent = m && m.value ? m.value : val; lab.textContent = (m ? m.label : s.label) || ''; head.className = 'cnt' + (m ? (m.kind === 'gold' ? ' gold' : ' bad') : ''); head.style.transform = `scale(${(1 + 0.22 * Math.exp(-(q - at) * 6)).toFixed(3)})`;
      for (const p of all) {
        const a = spring(q - 0.08 - p.k * 0.035, 2.8, 0.6), bad = p.bad && q >= p.bad, go = p.bad ? E.in(pr(q, p.bad + 0.45, 0.75)) : 0, dir = p.x > 400 ? 1 : -1;
        show(p.n, clamp((q - 0.08 - p.k * 0.035) / 0.08) * (1 - pr(q, p.bad ? p.bad + 1 : 99, 0.2))); p.n.classList.toggle('bad', !!bad); tf(p.n, go * 700 * dir, (1 - a) * 50 - (go > 0 && go < 1 ? Math.abs(Math.sin(q * 16)) * 16 : 0) + (bad ? -14 * Math.exp(-(q - p.bad) * 6) : 0), lerp(0.4, 1, a)); p.n.style.zIndex = bad ? 5 : 1;
        show(p.gh, p.bad ? pr(q, p.bad + 0.5, 0.2) * (p.gold && q >= p.gold ? 1 : 0.8) : 0); p.gh.classList.toggle('gold', !!(p.gold && q >= p.gold));
        if (p.tag) { const g = q - p.gold, z = spring(g, 2.8, 0.45); show(p.tag, clamp(g / 0.08)); p.tag.style.transform = `translate(-50%,-50%) scale(${lerp(0.3, 1, z).toFixed(3)}) rotate(-5deg)`; }
      }
    }
  };
}
