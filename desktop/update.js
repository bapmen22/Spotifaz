// Автообновление: новая версия берётся из релизов GitHub и встаёт на место того exe, который запущен.
const { app, net } = require('electron');
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { spawn } = require('child_process');
const { Readable } = require('stream'), { pipeline } = require('stream/promises');
const FEED = 'https://api.github.com/repos/bapmen22/Spotifaz/releases?per_page=40';
const newer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };

module.exports = send => {
  const target = process.env.PORTABLE_EXECUTABLE_FILE; // есть только у готового exe
  let have = app.getVersion(), busy = null, pending = false, state = { version: app.getVersion(), status: target ? 'idle' : 'off' };
  const set = (status, extra) => { state = { ...state, ...extra, status }; send(state); };
  const rest = () => have === app.getVersion() ? 'latest' : 'ready';

  const fresh = `${target}.new`;
  const drop = () => { try { fs.rmSync(fresh, { force: true }); } catch {} };
  function matches(x) {
    try { return fs.statSync(fresh).size === x.size && (!x.digest || x.digest === `sha256:${crypto.createHash('sha256').update(fs.readFileSync(fresh)).digest('hex')}`); } catch { return false; }
  }

  async function latest() {
    const r = await net.fetch(FEED, { headers: { accept: 'application/vnd.github+json' }, cache: 'no-store', signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw Error(`HTTP ${r.status}`);
    let best = null;
    for (const rel of await r.json()) {
      const m = /^win-(\d+\.\d+\.\d+)-(\d+)$/.exec(rel.tag_name);
      const a = m && !rel.draft && !rel.prerelease && rel.assets.find(a => a.name === 'spotiFAZ.exe' && a.state === 'uploaded');
      if (a && (!best || newer(m[1], best.version) || (m[1] === best.version && +m[2] > best.build))) best = { version: m[1], build: +m[2], url: a.browser_download_url, size: a.size, digest: a.digest };
    }
    return best;
  }

  async function run() {
    set('checking');
    const x = await latest();
    if (!x || !newer(x.version, have)) { if (!pending) drop(); return set(rest()); }
    // Уже скачано раньше, но заменить не успели.
    if (!matches(x)) {
      set('downloading', { next: x.version });
      try {
        const r = await net.fetch(x.url, { signal: AbortSignal.timeout(30 * 60000) });
        if (!r.ok) throw Error(`HTTP ${r.status}`);
        await pipeline(Readable.fromWeb(r.body), fs.createWriteStream(fresh));
        if (!matches(x)) throw Error('файл скачался не полностью');
      } catch (e) { drop(); throw e; }
    }
    have = x.version; pending = true; set('ready', { next: have });
  }

  const check = () => {
    if (!target) return Promise.resolve(state);
    busy ||= run().catch(e => set(have === app.getVersion() ? 'error' : 'ready', { error: e.message })).finally(() => { busy = null; });
    return busy.then(() => state);
  };

  // Пока программа открыта, Windows держит её exe занятым. Заменяет его маленький помощник, когда программа уже закрылась.
  function replace(again) {
    if (!pending) return; pending = false;
    const script = 'for ($i = 0; $i -lt 240; $i++) { try { Move-Item -LiteralPath $env:FAZ_NEW -Destination $env:FAZ_TARGET -Force -ErrorAction Stop; break } catch { Start-Sleep -Milliseconds 500 } } ' +
      'if ($env:FAZ_AGAIN) { if ($env:FAZ_ARGS) { Start-Process -FilePath $env:FAZ_TARGET -ArgumentList $env:FAZ_ARGS } else { Start-Process -FilePath $env:FAZ_TARGET } }';
    spawn(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'), ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', script], {
      detached: true, stdio: 'ignore', windowsHide: true, cwd: path.dirname(target),
      env: { ...process.env, FAZ_NEW: fresh, FAZ_TARGET: target, FAZ_AGAIN: again ? '1' : '', FAZ_ARGS: process.argv.slice(1).join(' ') }
    }).unref();
  }
  app.on('will-quit', () => replace(false));

  return {
    check, state: () => state,
    start() {
      if (!target) return;
      // Нет интернета: пробуем снова через 10 минут, иначе раз в 3 часа.
      const tick = async () => { await check(); setTimeout(tick, state.status === 'error' ? 10 * 60000 : 3 * 3600000); };
      setTimeout(tick, 4000);
    },
    restart() {
      if (!pending) return;
      replace(true); app.quit();
    }
  };
};
