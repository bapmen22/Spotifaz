// Автообновление: новая версия берётся из релизов GitHub и встаёт на место того exe, который запущен.
const { app, net } = require('electron');
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { spawnSync } = require('child_process');
const { Readable } = require('stream'), { pipeline } = require('stream/promises');
const FEED = 'https://api.github.com/repos/bapmen22/Spotifaz/releases?per_page=40';
const newer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };

module.exports = send => {
  const target = process.env.PORTABLE_EXECUTABLE_FILE; // есть только у готового exe
  let have = app.getVersion(), busy = null, pending = false, state = { version: app.getVersion(), status: target ? 'idle' : 'off' };
  const set = (status, extra) => { state = { ...state, ...extra, status }; send(state); };
  const rest = () => have === app.getVersion() ? 'latest' : 'ready';
  // Что запускали в прошлый раз и ради какой версии уже перезапускались.
  const memoFile = path.join(app.getPath('userData'), 'update.json');
  let memo = {}; try { memo = JSON.parse(fs.readFileSync(memoFile, 'utf8')); } catch {}
  const note = x => { memo = { ...memo, ...x }; try { fs.mkdirSync(path.dirname(memoFile), { recursive: true }); fs.writeFileSync(memoFile, JSON.stringify(memo)); } catch {} };
  if (target) { if (memo.ran && newer(app.getVersion(), memo.ran)) state.updated = app.getVersion(); note({ ran: app.getVersion() }); }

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
    have = x.version; pending = true;
    // Если прошлый перезапуск не помог (например, файл чем-то занят), не перезапускаемся по кругу.
    if (memo.tried === have && Date.now() - memo.at < 6 * 3600000) return set('ready', { next: have });
    note({ tried: have, at: Date.now() });
    set('restarting', { next: have });
    setTimeout(() => { replace(true); app.quit(); }, 2500);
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
    const sys = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32');
    // PowerShell, запущенный напрямую «отдельно», ничего не выполняет (проверено на Windows), поэтому его запускает cmd через start.
    spawnSync(path.join(sys, 'cmd.exe'), ['/d', '/c', 'start', '""', '/b', path.join(sys, 'WindowsPowerShell', 'v1.0', 'powershell.exe'), '-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', 'iex', '$env:FAZ_SCRIPT'], {
      stdio: 'ignore', windowsHide: true, windowsVerbatimArguments: true, cwd: path.dirname(target),
      env: { ...process.env, FAZ_SCRIPT: script, FAZ_NEW: fresh, FAZ_TARGET: target, FAZ_AGAIN: again ? '1' : '', FAZ_ARGS: process.argv.slice(1).join(' ') }
    });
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
