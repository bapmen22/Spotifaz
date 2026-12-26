// Автообновление: новая версия берётся из релизов GitHub и встаёт на место того exe, который запущен.
const { app, net } = require('electron');
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { spawn } = require('child_process');
const { Readable } = require('stream'), { pipeline } = require('stream/promises');
const FEED = 'https://api.github.com/repos/bapmen22/Spotifaz/releases?per_page=40';
const newer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };

module.exports = send => {
  const target = process.env.PORTABLE_EXECUTABLE_FILE; // есть только у готового exe
  let have = app.getVersion(), busy = null, state = { version: app.getVersion(), status: target ? 'idle' : 'off' };
  const set = (status, extra) => { state = { ...state, ...extra, status }; send(state); };
  const rest = () => have === app.getVersion() ? 'latest' : 'ready';

  async function latest() {
    const r = await net.fetch(FEED, { headers: { accept: 'application/vnd.github+json' }, cache: 'no-store', signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw Error(`HTTP ${r.status}`);
    let best = null;
    for (const rel of await r.json()) {
      const m = /^win-(\d+\.\d+\.\d+)-\d+$/.exec(rel.tag_name);
      const a = m && !rel.draft && !rel.prerelease && rel.assets.find(a => a.name === 'spotiFAZ.exe' && a.state === 'uploaded');
      if (a && (!best || newer(m[1], best.version))) best = { version: m[1], url: a.browser_download_url, size: a.size, digest: a.digest };
    }
    return best;
  }

  async function run() {
    set('checking');
    const x = await latest();
    if (!x || !newer(x.version, have)) return set(rest());
    set('downloading', { next: x.version });
    const fresh = `${target}.new`;
    try {
      const r = await net.fetch(x.url, { signal: AbortSignal.timeout(30 * 60000) });
      if (!r.ok) throw Error(`HTTP ${r.status}`);
      const hash = crypto.createHash('sha256');
      await pipeline(Readable.fromWeb(r.body), async function* (src) { for await (const c of src) { hash.update(c); yield c; } }, fs.createWriteStream(fresh));
      if (fs.statSync(fresh).size !== x.size || (x.digest && x.digest !== `sha256:${hash.digest('hex')}`)) throw Error('файл скачался не полностью');
      // Запущенный exe Windows не даёт перезаписать, но даёт переименовать.
      const old = `${target}.old-${Date.now()}`;
      fs.renameSync(target, old);
      try { fs.renameSync(fresh, target); } catch (e) { fs.renameSync(old, target); throw e; }
    } finally { try { fs.rmSync(fresh, { force: true }); } catch {} }
    have = x.version; set('ready', { next: have });
  }

  const check = () => {
    if (!target) return Promise.resolve(state);
    busy ||= run().catch(e => set(have === app.getVersion() ? 'error' : 'ready', { error: e.message })).finally(() => { busy = null; });
    return busy.then(() => state);
  };

  function sweep() {
    const dir = path.dirname(target), name = path.basename(target);
    try { for (const f of fs.readdirSync(dir)) if (f === `${name}.new` || f.startsWith(`${name}.old-`)) try { fs.rmSync(path.join(dir, f)); } catch {} } catch {}
  }

  return {
    check, state: () => state,
    start() {
      if (!target) return;
      sweep();
      // Нет интернета: пробуем снова через 10 минут, иначе раз в 3 часа.
      const tick = async () => { await check(); setTimeout(tick, state.status === 'error' ? 10 * 60000 : 3 * 3600000); };
      setTimeout(tick, 4000);
    },
    restart() {
      if (have === app.getVersion()) return;
      app.releaseSingleInstanceLock();
      spawn(target, process.argv.slice(1), { detached: true, stdio: 'ignore', cwd: path.dirname(target) }).unref();
      app.quit();
    }
  };
};
