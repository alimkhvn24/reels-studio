// Маленький пульт для Chrome без внешних библиотек: запуск, команды, снимки кадров.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PLACES = [process.env.CHROME, '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'];

export async function launch({ width = 1080, height = 1920 } = {}) {
  const bin = PLACES.find(p => p && existsSync(p));
  if (!bin) throw new Error('Chrome не найден, укажите путь в переменной CHROME');
  const dir = mkdtempSync(join(tmpdir(), 'gs-chrome-'));
  const proc = spawn(bin, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, `--window-size=${width},${height}`, '--force-device-scale-factor=1', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-component-update', '--disable-background-networking', '--disable-sync', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-features=CalculateNativeWinOcclusion,Translate', '--force-color-profile=srgb', ...(process.platform === 'linux' ? ['--no-sandbox', '--disable-dev-shm-usage'] : []), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const url = await new Promise((ok, bad) => {
    let s = ''; const timer = setTimeout(() => bad(new Error('Chrome не ответил: ' + s.slice(-300))), 30000);
    proc.stderr.on('data', d => { s += d; const m = /DevTools listening on (ws:\S+)/.exec(s); if (m) { clearTimeout(timer); ok(m[1]); } });
    proc.on('exit', c => { clearTimeout(timer); bad(new Error('Chrome закрылся, код ' + c + ': ' + s.slice(-300))); });
  });
  const ws = new WebSocket(url);
  await new Promise((ok, bad) => { ws.onopen = ok; ws.onerror = () => bad(new Error('нет связи с Chrome')); });
  let n = 0; const wait = new Map();
  ws.onclose = () => { for (const [, bad] of wait.values()) bad(new Error('Chrome закрылся посреди работы')); wait.clear(); };
  ws.onmessage = e => { const m = JSON.parse(e.data); const w = m.id && wait.get(m.id); if (!w) return; wait.delete(m.id); m.error ? w[1](new Error(m.error.message)) : w[0](m.result); };
  const call = (method, params = {}, sessionId) => new Promise((ok, bad) => { const id = ++n, timer = setTimeout(() => { if (wait.delete(id)) bad(new Error('Chrome не ответил на ' + method)); }, 60000); wait.set(id, [r => { clearTimeout(timer); ok(r); }, e => { clearTimeout(timer); bad(e); }]); ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) })); });
  return {
    async page(address) {
      const { targetId } = await call('Target.createTarget', { url: 'about:blank', newWindow: true, width, height }); // своё окно: вкладка за другой вкладкой не рисуется
      const { sessionId } = await call('Target.attachToTarget', { targetId, flatten: true });
      const cmd = (m, p) => call(m, p, sessionId);
      await cmd('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
      await cmd('Page.enable'); await cmd('Emulation.setFocusEmulationEnabled', { enabled: true });
      const run = async expression => { const r = await cmd('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text); return r.result.value; };
      await cmd('Page.navigate', { url: address });
      for (let i = 0; ; i++) { if (await run('document.documentElement.dataset.ready||""').catch(() => '')) break; if (i > 150) throw new Error('сцена не открылась'); await new Promise(r => setTimeout(r, 100)); }
      return { run, shot: async (quality = 92) => Buffer.from((await cmd('Page.captureScreenshot', { format: 'jpeg', quality, optimizeForSpeed: true })).data, 'base64') };
    },
    async close() { try { await Promise.race([call('Browser.close'), new Promise(r => setTimeout(r, 3000))]); } catch {} try { ws.close(); } catch {} await new Promise(r => { if (proc.exitCode !== null) return r(); proc.on('exit', r); setTimeout(() => { proc.kill(); r(); }, 4000); }); try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {} }
  };
}
