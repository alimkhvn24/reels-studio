// Один ролик от сценария до готового файла: голос → сцена → звук → кадры → проверка.
import { mkdirSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { join } from 'node:path';
import { serve, openStage, film, stills, sheet, coverShot } from './render.mjs';
import { voiceover, durations } from './voice.mjs';
import { ear } from './ear.mjs';
import { mix } from './audio.mjs';
import { check } from './check.mjs';

const pick = (list, seed) => list[seed % list.length];
const MOOD = { hook: ['drive', 'bounce', 'phonk'], lock: ['tension', 'phonk'], quiz: ['bounce', 'drive'], split: ['drive', 'phonk'], story: ['tension', 'lofi'], stat: ['tension', 'drive'], duel: ['drive', 'phonk'], calc: ['tension', 'bounce'], crowd: ['tension', 'drive'] };
// Главный поворот ролика: на него ставим сильную долю музыки.
export function turning(cues) { const strong = ['found', 'cash', 'boom', 'slam']; const c = cues.filter(x => x.t > 3 && strong.includes(x.name)); return c.length ? c[0].t : 0; }

// Что на обложке. В схватке магазинов герои нарисованы в нижней половине кадра: такую картинку поднимаем, иначе над заголовком одно небо.
export function faceOf(scenario, seed) {
  const [first] = scenario.scenes, low = new Set(scenario.scenes.filter(x => x.type === 'duel').flatMap(x => [x.image, ...(x.steps || []).map(y => y.image)]).filter(Boolean));
  const face = { theme: scenario.theme, seed, lang: scenario.lang, image: first.image, ...(first.prop && first.prop.photo ? { photo: first.prop.photo, label: first.prop.label } : {}), ...(scenario.cover || { lines: first.lines || [first.say || first.question] }) };
  return low.has(face.image) ? { up: 480, ...face } : face;
}

// needs: 'any' — без голоса ролик не нужен, 'google' — нужен только живой. Нет такого голоса — останавливаемся сразу, кадры не рисуем.
export async function make({ scenario, images = {}, dir, ask, needs, pages = Number(process.env.PAGES) || Math.max(1, Math.min(3, cpus().length >> 1)), quick = false, log = console.log }) {
  mkdirSync(dir, { recursive: true }); const t0 = Date.now(), took = {}; const lap = k => { took[k] = ((Date.now() - t0) / 1000).toFixed(1); };
  const { clips, by, heard } = await voiceover(scenario, join(dir, 'voice'), ask, needs, ear); lap('голос');
  if (needs && by === 'без голоса') throw Object.assign(new Error(needs === 'google' ? 'живого голоса сейчас нет' : 'сегодня нет голоса для этого языка'), { soft: true });
  const web = await serve(dir); let stage;
  try {
    const urls = Object.fromEntries(Object.entries(images).map(([k, v]) => [k, v.startsWith('http') ? v : web.base + v]));
    stage = await openStage({ scenario, voice: durations(clips), images: urls, base: web.base, pages }); lap('сцена');
    const m = stage.meta; if (m.problems.length) return { ok: false, bad: m.problems, meta: m };
    const seed = scenario.seed || 7, song = scenario.music !== 'none', sound = join(dir, 'sound.m4a');
    const mood = scenario.music && scenario.music !== 'none' ? scenario.music : pick(MOOD[scenario.scenes[0].type] || ['drive', 'bounce', 'lofi'], seed);
    mix({ duration: m.duration, cues: m.cues, voices: m.voices, clips, mood, seed, drop: turning(m.cues), out: sound, song }); lap('звук');
    const video = join(dir, 'reel.mp4'), cover = join(dir, 'cover.jpg');
    await film({ tabs: stage.tabs, duration: m.duration, out: video, audio: sound, preset: quick ? 'veryfast' : 'medium', onProgress: p => log(`кадры ${Math.round(p * 100)}%`) }); lap('кадры');
    sheet(await stills(stage.tabs[0], Array.from({ length: 12 }, (_, i) => (i + 0.4) * m.duration / 12)), join(dir, 'sheet.jpg'), 6, 240);
    const face = faceOf(scenario, seed);
    const c = await coverShot(stage.tabs[0], face, urls); writeFileSync(cover, c.jpg);
    const ru = scenario.lang === 'ru', story = join(dir, 'story.jpg'); writeFileSync(story, (await coverShot(stage.tabs[0], { ...face, kicker: ru ? 'Новый ролик' : 'Yangi rolik', foot: ru ? 'Смотрите в профиле' : 'Profilda ko‘ring' }, urls)).jpg); // та же обложка карточкой для сторис
    const q = check(video, { hasVoice: by !== 'без голоса' }); lap('проверка');
    return { ok: q.ok && !c.problems.length, bad: [...q.bad, ...c.problems], info: { ...q.info, voice: by, heard, mood, scenes: m.scenes }, video, cover, story, sound, took };
  } finally { if (stage) await stage.close(); await web.close(); }
}
