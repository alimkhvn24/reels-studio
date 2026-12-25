// Что произносит диктор: общий список фраз для озвучки (Node) и для сцены (браузер).
// Порядок фраз = порядок в ролике. Ключ: номер сцены, а для шага внутри сцены ещё и номер шага.

export const STEP_KEYS = ['steps', 'items'];

export function lines(scenario) {
  const out = [];
  (scenario.scenes || []).forEach((s, i) => {
    if (s.say) out.push({ id: `${i}`, text: s.say, ru: s.ru || '', style: s.tone || '' });
    for (const k of STEP_KEYS) (s[k] || []).forEach((x, j) => { if (x && x.say) out.push({ id: `${i}.${j}`, text: x.say, ru: x.ru || '', style: x.tone || '' }); });
    if (s.reveal && s.reveal.say) out.push({ id: `${i}.r`, text: s.reveal.say, ru: s.reveal.ru || '', style: s.reveal.tone || '' });
  });
  return out;
}

// Примерная длина фразы, когда голоса нет: около 14 знаков в секунду.
export const guess = text => Math.max(0.9, String(text || '').length / 14 + 0.25);

// Сколько времени нужно, чтобы прочитать сообщение на экране.
export const reading = text => Math.min(3.4, Math.max(0.85, String(text || '').length / 21 + 0.45));

// Слова фразы с временем: длинное слово звучит дольше, после знака препинания пауза.
export function words(text, dur) {
  const list = String(text).trim().split(/\s+/);
  const weight = w => w.replace(/[^\p{L}\p{N}]/gu, '').length + 1.6 + (/[.!?…:]$/.test(w) ? 3.2 : /[,;—-]$/.test(w) ? 1.6 : 0);
  const total = list.reduce((s, w) => s + weight(w), 0) || 1;
  let t = 0;
  return list.map(w => { const d = dur * weight(w) / total; const r = { w, t, d }; t += d; return r; });
}
