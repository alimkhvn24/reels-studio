// Сцена целиком: собирает ролик из сцен, считает время, рисует любой кадр по команде GS.seek(секунда).
import { W, H, clamp, lerp, pr, E, rng, esc, el, css, show, title, picture, Captions } from './engine.js';
import { SCENES } from './scenes.js';
import { guess } from './say.js';

const $ = id => document.getElementById(id);
const AI = { uz: 'AI yordamida yaratilgan', ru: 'Создано с помощью ИИ' };
const CROSS = 0.16; // секунды, пока уходит старая сцена и входит новая
let S = null;

function grain(seed) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d'), d = x.createImageData(256, 256), r = rng(seed);
  for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = r() * 255; d.data[i + 3] = 255; }
  x.putImageData(d, 0, 0); return `url(${c.toDataURL()})`;
}
const photos = async root => { await Promise.all([...root.querySelectorAll('img')].map(i => i.decode().catch(() => { throw new Error('картинка не открылась: ' + i.src); }))); };
function context(o, problems) {
  return { seed: o.seed || 7, ru: o.lang === 'ru', problem: m => problems.push(m), voice: (id, text) => (text ? (o.voice && o.voice[id]) || guess(text) : 0), img: n => { const u = o.images && o.images[n]; if (!u) { problems.push('нет картинки ' + n); return o.blank || ''; } return u; } };
}

async function load(scn, o = {}) {
  await Promise.all(['800 60px Manrope', '700 60px Manrope', '600 60px Manrope', '800 60px Unbounded', '700 60px Unbounded'].flatMap(f => [document.fonts.load(f, 'Aaoʻ'), document.fonts.load(f, 'Ая')]));
  const problems = [], c = context({ ...o, seed: scn.seed, lang: scn.lang }, problems), world = $('world');
  world.innerHTML = ''; $('cap').innerHTML = ''; $('stage').dataset.theme = scn.theme || 'aurora';
  $('ai').textContent = AI[scn.lang] || AI.uz; $('ai').style.top = '132px';
  $('grain').style.backgroundImage = grain(11);
  let t = 0; const scenes = [], cues = [], voices = [], caps = new Captions($('cap'));
  scn.scenes.forEach((s, i) => {
    if (!SCENES[s.type]) throw new Error('нет сцены ' + s.type);
    const x = SCENES[s.type](s, i, c); x.start = t; x.s = s; x.el.style.zIndex = i; if (scn.timer && ['list', 'quiz'].includes(s.type)) x.el.style.top = '130px'; /* под секундомером заголовку нужно место */ world.append(x.el); scenes.push(x);
    for (const [q, name] of x.cues) cues.push({ t: +(t + q).toFixed(3), name });
    for (const k of x.caps) { voices.push({ id: k.id, t: +(t + k.t).toFixed(3), dur: k.dur }); if (!k.hidden) caps.add({ ...k, t: t + k.t }); }
    t += x.dur; x.end = t; if (i < scn.scenes.length - 1) t -= CROSS;
  });
  const old = $('watch'); if (old) old.remove(); // секундомер на весь ролик: «пока идёт ролик, магазин должен ответить»
  if (scn.timer) $('stage').append(css(el('<div id="watch"><b></b></div>'), { top: '176px' }));
  await photos(world);
  scenes.forEach(x => { x.el.style.visibility = 'visible'; x.ready(); });
  const r = rng(c.seed), dust = Array.from({ length: 46 }, () => ({ x: r() * W, y: r() * H, s: 1.2 + r() * 3.4, v: 14 + r() * 40, a: 0.12 + r() * 0.4, k: r() * 6 }));
  const kinds = ['zoom', 'push', 'side', 'push', 'zoom'];
  scenes.forEach((x, i) => { x.via = x.s.via || kinds[(i + (c.seed % 5)) % 5]; });
  S = { scn, scenes, caps, dust, dur: t };
  seek(0);
  return { duration: +t.toFixed(3), cues, voices, problems, scenes: scenes.map(x => ({ type: x.s.type, start: +x.start.toFixed(2), end: +x.end.toFixed(2) })) };
}

function seek(t) {
  const { scenes, caps, dust, dur } = S;
  const bg = $('bg').children, a = t * 0.32;
  bg[0].style.transform = `translate(${(Math.sin(a) * 130).toFixed(1)}px,${(Math.cos(a * 0.8) * 110).toFixed(1)}px)`;
  bg[1].style.transform = `translate(${(Math.cos(a * 0.9) * 150).toFixed(1)}px,${(Math.sin(a * 1.1) * 130).toFixed(1)}px)`;
  bg[2].style.transform = `translate(${(Math.sin(a * 1.2 + 2) * 170).toFixed(1)}px,${(Math.cos(a) * 90).toFixed(1)}px)`;
  const x = $('dust').getContext('2d'); x.clearRect(0, 0, W, H);
  const col = getComputedStyle($('stage')).getPropertyValue('--a');
  x.fillStyle = col;
  for (const d of dust) { const y = ((d.y - t * d.v) % H + H) % H; x.globalAlpha = d.a * (0.6 + 0.4 * Math.sin(t * 2 + d.k)); x.beginPath(); x.arc(d.x + Math.sin(t * 0.6 + d.k) * 22, y, d.s, 0, 6.3); x.fill(); }
  x.globalAlpha = 1;
  let flash = 0;
  scenes.forEach((s, i) => {
    const on = t >= s.start && (t < s.end || i === scenes.length - 1);
    s.el.style.display = on ? '' : 'none';
    if (!on) return;
    s.at(t - s.start);
    const next = scenes[i + 1];
    let tr = '', op = 1;
    if (i) { const p = E.out(pr(t, s.start, 0.3)), k = scenes[i - 1].via; if (p < 1) { tr = k === 'zoom' ? `scale(${lerp(0.82, 1, p).toFixed(4)})` : k === 'side' ? `translateX(${((1 - p) * 420).toFixed(1)}px)` : `translateY(${((1 - p) * 520).toFixed(1)}px)`; op = clamp(pr(t, s.start, 0.1) + 0.15); } flash = Math.max(flash, k === 'zoom' ? 0.34 * (1 - pr(t, s.start, 0.16)) : 0); }
    if (next && t > next.start) { const p = E.in(pr(t, next.start, CROSS)); tr = s.via === 'zoom' ? `scale(${lerp(1, 1.28, p).toFixed(4)})` : s.via === 'side' ? `translateX(${(-p * 620).toFixed(1)}px)` : `translateY(${(-p * 760).toFixed(1)}px)`; op = 1 - p; }
    s.el.style.transform = tr; s.el.style.opacity = op.toFixed(3);
  });
  caps.at(t); if (S.scn.timer) { const left = Math.max(0, dur - t), n = $('watch'); n.firstElementChild.textContent = `0:${String(Math.ceil(left - 0.05)).padStart(2, '0')}`; n.classList.toggle('hot', left < 6); n.style.transform = `translateX(-50%) scale(${(1 + (left < 6 ? 0.12 : 0.05) * Math.exp(-((t - dur) % 1 + 1) * 7)).toFixed(3)})`; }
  $('flash').style.opacity = flash.toFixed(3);
  $('bar').style.transform = `scaleX(${clamp(t / dur).toFixed(4)})`; $('bar').style.display = S.scn.progress === false ? 'none' : '';
}

// Обложка: читается и целиком 9:16, и в сетке профиля, где видна середина 3:4.
async function cover(k, o = {}) {
  const problems = [], c = context(o, problems), world = $('world');
  await load({ scenes: [{ type: 'hook', lines: [' '], say: '' }], theme: k.theme, seed: k.seed, lang: k.lang }, o).catch(() => {});
  if ($('watch')) $('watch').remove(); world.innerHTML = ''; $('cap').innerHTML = ''; $('bar').style.display = 'none'; $('ai').textContent = ''; $('flash').style.opacity = 0;
  const root = css(el('<div class="scene"></div>'), { visibility: 'visible' }); world.append(root);
  let pic = null; if (k.image) { pic = picture(c.img(k.image), 'in', 'bottom'); root.append(pic.node); }
  root.append(css(el(`<div class="kick"><b>${esc(k.kicker || '')}</b></div>`), { top: '520px', display: k.kicker ? 'flex' : 'none' }));
  const snap = !k.image && k.photo; // снимок покупателя на обложке, если героя нет
  if (snap) root.append(css(el(`<div class="snap"><div class="ph"><img src="${esc(c.img(k.photo))}"></div><span>${esc(k.label || '')}</span></div>`), { left: '270px', top: '290px', width: '540px', height: '570px', transform: 'rotate(-4deg)' }));
  const ttl = title(k.lines, { top: pic ? 1000 : snap ? 890 : 640, height: pic || snap ? 430 : 620, size: pic ? 126 : 142, min: 60 }); root.append(ttl.node);
  root.append(css(el('<div class="logo" style="font-size:54px">Get<span class="g">Savdo</span></div>'), { top: k.foot ? '262px' : pic ? '1490px' : '1350px' }));
  if (k.foot) root.append(css(el(`<div class="kick"><b style="background:rgba(9,16,30,.82);color:#eef3fb;border:3px solid var(--a);letter-spacing:0;text-transform:none;font-size:40px">${esc(k.foot)}</b></div>`), { top: pic ? '1475px' : '1340px' }), css(el(`<div>${AI[k.lang] || AI.ru}</div>`), { position: 'absolute', left: 0, right: 0, top: '1622px', textAlign: 'center', font: '500 24px Manrope', color: 'rgba(238,243,251,.62)' })); // карточка для сторис: куда смотреть дальше и пометка про ИИ
  await photos(root); if (pic) { pic.place(); if (k.up) { const im = pic.node.firstElementChild; im.style.marginTop = -im.naturalHeight / 2 - k.up + 'px'; im.style.maskImage = 'linear-gradient(#000 74%,transparent)'; } pic.at(0.4); } // up: поднять картинку, если героя закрывает заголовок
  ttl.place(c, 'обложка'); ttl.at(9);
  const kick = root.querySelector('.kick'); kick.style.top = ttl.top - 112 + 'px';
  return { problems };
}

window.GS = { load, seek, cover };
document.documentElement.dataset.ready = '1';
