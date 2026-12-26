const { app, BrowserWindow, ipcMain, nativeTheme, systemPreferences, safeStorage, session, shell, dialog, net, protocol, screen, desktopCapturer } = require('electron');
const fs = require('fs'), path = require('path'), os = require('os');
const { Readable } = require('stream'), { pipeline } = require('stream/promises');
const P = require('./providers'), M = require('./more'), L = require('./local'), W = require('./watch');

const win32 = process.platform === 'win32';
const mica = win32 && +os.release().split('.')[2] >= 22621;
let win, state, secret;
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
// Папка данных прежняя, чтобы плейлисты, ключи и история остались после переименования.
app.setPath('userData', process.argv.find(a => a.startsWith('--user-data-dir='))?.slice(16) || path.join(app.getPath('appData'), 'Ritm'));
if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

const file = n => path.join(app.getPath('userData'), n);
const write = (n, data) => { fs.writeFileSync(file(n + '.tmp'), data); fs.renameSync(file(n + '.tmp'), file(n)); };
function load() {
  try { state = JSON.parse(fs.readFileSync(file('library.json'), 'utf8')); }
  catch { try { fs.copyFileSync(file('library.json'), file('library.broken.json')); } catch {} state = {}; }
  state = { liked: [], playlists: [], history: [], lyrics: {}, sync: {}, found: [], settings: {}, ...state };
  state.settings = { source: 'audius', volume: 0.8, lyrics: true, zoom: 1, off: [], sz: true, szAuto: false, ...state.settings };
  try { secret = JSON.parse(safeStorage.decryptString(fs.readFileSync(file('keys.bin')))); } catch { secret = {}; }
}
const secrets = {
  get: () => secret,
  set: o => { secret = { ...secret, ...o }; if (safeStorage.isEncryptionAvailable()) write('keys.bin', safeStorage.encryptString(JSON.stringify(secret))); }
};
const fetcher = (u, o) => net.fetch(u, o);
let mem = {};
async function cache(key, fn) {
  const day = 864e5; if (mem[key]?.at > Date.now() - day) return mem[key].v;
  const v = await fn(); mem[key] = { at: Date.now(), v };
  mem = Object.fromEntries(Object.entries(mem).filter(([, x]) => x.at > Date.now() - day).slice(-300)); write('cache.json', JSON.stringify(mem)); return v;
}
const browse = u => process.env.RITM_TEST ? fetch(u).catch(() => {}) : shell.openExternal(u);
const prov = {
  youtube: M.youtube(fetcher, secrets, cache, () => app.getLocaleCountryCode() || 'US'),
  spotify: M.spotify(fetcher, secrets, (state, link) => L.login(browse, state, link), () => shell.openExternal('spotify:').catch(() => {})),
  soundcloud: P.soundcloud(fetcher, secrets), audius: P.audius(fetcher, secrets), jamendo: M.jamendo(fetcher, secrets), archive: M.archive(fetcher)
};
const mixed = M.mix(prov);
const ready = () => ({ ...Object.fromEntries(Object.entries(prov).map(([k, p]) => [k, p.ready()])), audiusKey: !!secret.audiusToken, audd: !!secret.auddToken });

const accent = () => { try { const c = systemPreferences.getAccentColor().replace('#', '').slice(0, 6); return /^[0-9a-f]{6}$/i.test(c) ? '#' + c : '#0078d4'; } catch { return '#0078d4'; } };
const look = () => ({ dark: nativeTheme.shouldUseDarkColors, accent: accent(), mica });
let zoom = 1;
const overlay = () => ({ color: '#00000000', symbolColor: nativeTheme.shouldUseDarkColors ? '#ffffff' : '#1a1a1a', height: Math.round(48 * zoom) });
function relook() {
  if (!win || win.isDestroyed()) return;
  if (win32) win.setTitleBarOverlay(overlay());
  if (!mica) win.setBackgroundColor(nativeTheme.shouldUseDarkColors ? '#202020' : '#f3f3f3');
  win.webContents.send('look', look());
}

function handle(name, fn) {
  ipcMain.handle(name, async (e, ...a) => {
    if (!e.senderFrame?.url.startsWith('app://ritm/')) return { error: 'Запрос отклонён' };
    try { return { ok: await fn(...a) }; } catch (err) { return { error: err.message || String(err) }; }
  });
}
const pick = s => { if (!Object.hasOwn(prov, s)) throw new Error('Неизвестный источник'); return prov[s]; };
const U = require('./update')(s => { if (win && !win.isDestroyed()) win.webContents.send('update', s); });
handle('init', () => ({ state, look: look(), keys: ready(), port: L.port(), update: U.state() }));
handle('checkUpdate', () => U.check());
handle('restart', () => U.restart());
handle('save', s => { state = s; write('library.json', JSON.stringify(s)); });
for (const m of ['home', 'genre', 'search']) handle(m, arg => mixed(m, Object.keys(prov).filter(k => !state.settings.off.includes(k)), arg));
for (const m of ['playlist', 'artist']) handle(m, (src, ...arg) => pick(src)[m](...arg));
handle('spotify', (cmd, v) => prov.spotify.control(cmd, v));
handle('stream', t => pick(t.source).stream(t));
handle('lyrics', (t, own) => P.lyrics(fetcher, t, own));
handle('findLyrics', q => P.findLyrics(fetcher, q));
handle('account', require('./account'));
const NAMES = { audius: ['audiusToken'], youtube: ['ytKey'], jamendo: ['jmId'], soundcloud: ['scId', 'scSecret'], spotify: ['spId'], audd: ['auddToken'] };
handle('keys', async ({ source, values }) => {
  if (!Object.hasOwn(NAMES, source)) throw new Error('Неизвестный источник');
  const old = { ...secret }, clean = { soundcloud: { scToken: '', scRefresh: '', scExpires: 0 }, spotify: { spToken: '', spRefresh: '', spExpires: 0 } }[source] || {};
  const next = Object.fromEntries(NAMES[source].map((k, i) => [k, String(values?.[i] || '').trim()]));
  if (!values) { secrets.set({ ...next, ...clean }); return ready(); }
  if (source === 'spotify') { await prov.spotify.connect(next.spId); return ready(); }
  secrets.set({ ...next, ...clean });
  try { await (source === 'soundcloud' ? prov.soundcloud.token() : source === 'audd' ? audd() : prov[source].check()); } catch (e) { secrets.set({ ...next, ...clean, ...Object.fromEntries([...Object.keys(next), ...Object.keys(clean)].map(k => [k, old[k] || ''])) }); throw e; }
  return ready();
});
// Распознавание по звуку: 8 секунд системного звука уходят в сервис AudD. Файл не сохраняется.
async function audd(wav) {
  const f = new FormData(); f.append('api_token', secret.auddToken || ''); if (wav) f.append('file', new Blob([wav], { type: 'audio/wav' }), 'a.wav');
  let r; try { r = await (await net.fetch(process.env.RITM_AUDD || 'https://api.audd.io/', { method: 'POST', body: f, signal: AbortSignal.timeout(25000) })).json(); } catch { throw new Error('Нет связи с сервисом распознавания'); }
  if (r.status === 'success') { const x = Array.isArray(r.result) ? r.result[0] : r.result; return x ? { title: x.title, artist: x.artist, app: 'по звуку' } : null; }
  const c = r.error?.error_code; if (!wav && c === 700) return null;
  throw new Error(c === 900 ? 'Ключ AudD не подходит' : c === 901 || c === 902 ? 'Запросы AudD закончились' : `AudD не смог распознать звук (${c || 'ошибка'})`);
}
let armed = false;
handle('hear', async () => {
  if (!secret.auddToken) throw new Error('Сначала подключите AudD'); if (armed) throw new Error('Уже слушаю'); armed = true; let b;
  try { b = await win.webContents.executeJavaScript('recordPc()', true); } finally { armed = false; }
  return b ? { song: await audd(Buffer.from(b, 'base64')) } : { silent: true };
});
handle('watch', on => { if (on) W.start(m => { if (win && !win.isDestroyed()) win.webContents.send('playing', m); }); else W.stop(); });
let pop = null, popT;
handle('notify', x => {
  pop?.destroy(); clearTimeout(popT); const a = screen.getPrimaryDisplay().workArea, w = 364, h = 152;
  const p = pop = new BrowserWindow({ width: w, height: h, x: a.x + a.width - w - 12, y: a.y + a.height - h - 12, frame: false, resizable: false, maximizable: false, minimizable: false, focusable: false, skipTaskbar: true, alwaysOnTop: true, show: false, backgroundColor: nativeTheme.shouldUseDarkColors ? '#2c2c2c' : '#f9f9f9', webPreferences: { sandbox: true, contextIsolation: true } });
  const close = () => { if (!p.isDestroyed()) p.destroy(); if (pop === p) pop = null; };
  p.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  p.webContents.on('will-navigate', (e, url) => { e.preventDefault(); close(); if (url.startsWith('app://act/open')) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); win.webContents.send('find', `${x.artist} ${x.title}`.trim()); } });
  p.once('ready-to-show', () => { if (!p.isDestroyed()) p.showInactive(); }); popT = setTimeout(close, 7000);
  p.loadURL('app://ritm/popup.html#' + encodeURIComponent(JSON.stringify({ title: String(x.title), artist: String(x.artist), app: String(x.app) })));
});
// Размер интерфейса поверх масштаба Windows.
handle('zoom', z => {
  zoom = Math.min(1.5, Math.max(.7, +z || 1)); win.webContents.setZoomFactor(zoom); if (win32) win.setTitleBarOverlay(overlay());
  const a = screen.getDisplayMatching(win.getBounds()).workAreaSize; win.setMinimumSize(Math.min(a.width, Math.round(960 * zoom)), Math.min(a.height, Math.round(620 * zoom)));
});
handle('open', u => { if (/^https:\/\//.test(u)) return shell.openExternal(u); });
handle('download', async t => {
  if (!t.canDownload) throw new Error('Автор не разрешил скачивание этого трека');
  if (!pick(t.source).download) throw new Error('Этот сервис не разрешает скачивать песни');
  const d = await pick(t.source).download(t);
  const r = await net.fetch(d.url, { headers: d.headers });
  if (!r.ok) throw new Error(r.status === 403 || r.status === 401 ? 'Автор не разрешил скачивание этого трека' : `Не удалось скачать (${r.status})`);
  const type = r.headers.get('content-type') || '';
  const named = /filename\*?=(?:UTF-8'')?"?[^";]*?(\.[a-z0-9]{2,4})"?(?:;|$)/i.exec(r.headers.get('content-disposition') || '')?.[1];
  const ext = named || (/wav/.test(type) ? '.wav' : /flac/.test(type) ? '.flac' : /mp4|aac|m4a/.test(type) ? '.m4a' : '.mp3');
  const name = `${t.artist.name} - ${t.title}`.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').slice(0, 150).replace(/[. ]+$/, '') + ext;
  const s = process.env.RITM_SAVE ? { filePath: path.join(process.env.RITM_SAVE, name) } : await dialog.showSaveDialog(win, { title: 'Скачать песню', defaultPath: path.join(app.getPath('music'), name) });
  if (s.canceled || !s.filePath) { await r.body?.cancel(); return null; }
  const part = s.filePath + '.part';
  try { await pipeline(Readable.fromWeb(r.body), fs.createWriteStream(part)); fs.renameSync(part, s.filePath); }
  catch (e) { fs.rmSync(part, { force: true }); throw new Error('Скачивание прервалось'); }
  return s.filePath;
});

app.whenReady().then(async () => {
  load(); await L.listen();
  try { mem = JSON.parse(fs.readFileSync(file('cache.json'), 'utf8')); } catch {}
  const root = path.join(__dirname, 'ui');
  protocol.handle('app', req => {
    const f = path.join(root, path.normalize(decodeURIComponent(new URL(req.url).pathname)));
    if (!f.startsWith(root + path.sep) || !fs.existsSync(f)) return new Response('', { status: 404 });
    const type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' }[path.extname(f)] || 'text/plain';
    return new Response(fs.readFileSync(f), { headers: { 'Content-Type': type + (type === 'image/png' ? '' : '; charset=utf-8'), 'Cache-Control': 'no-store' } });
  });
  const ses = session.defaultSession;
  await Promise.allSettled([ses.clearCache(), ses.clearCodeCaches({})]);
  ses.setPermissionRequestHandler((w, p, cb) => cb(armed && p === 'display-capture' && w === win?.webContents));
  // Звук компьютера доступен только в момент распознавания.
  ses.setDisplayMediaRequestHandler(async (r, cb) => { try { if (!armed) throw 0; cb({ video: (await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 0, height: 0 } }))[0], audio: 'loopback' }); } catch { cb({}); } });
  // Ключ подставляется только к адресам самих API и не попадает в интерфейс.
  ses.webRequest.onBeforeSendHeaders({ urls: ['https://api.soundcloud.com/*', 'https://api.audius.co/*', 'https://www.youtube.com/embed/*'] }, (d, cb) => {
    const h = d.requestHeaders, host = new URL(d.url).host;
    if (host === 'www.youtube.com') { h.Referer = 'https://com.ritm.player'; return cb({ requestHeaders: h }); }
    const sc = new URL(d.url).host === 'api.soundcloud.com';
    if (!h.Authorization) { if (sc && secret.scToken) h.Authorization = `OAuth ${secret.scToken}`; if (!sc && secret.audiusToken) h.Authorization = `Bearer ${secret.audiusToken}`; }
    cb({ requestHeaders: h });
  });
  // Требование YouTube: настольное приложение называет себя в заголовке Referer.
  // Обработчик у Electron один, поэтому адреса YouTube добавлены в общий список выше.
  // hls.js читает сегменты через XHR, а анализ бита и цвет обложки требуют доступа к звуку и картинкам, поэтому для них разрешаем CORS.
  ses.webRequest.onHeadersReceived((d, cb) => {
    if (d.webContentsId !== win?.webContents.id || !(d.resourceType === 'media' || d.resourceType === 'image' || /(^|\.)(soundcloud\.com|sndcdn\.com|soundcloud\.cloud)$/.test(new URL(d.url).hostname))) return cb({});
    const h = Object.fromEntries(Object.entries(d.responseHeaders || {}).filter(([k]) => !/^access-control-allow-(origin|credentials)$/i.test(k)));
    h['Access-Control-Allow-Origin'] = ['*'];
    cb({ responseHeaders: h });
  });
  win = new BrowserWindow({
    width: 1360, height: 840, minWidth: 960, minHeight: 620, show: false, title: 'spotiFAZ', icon: path.join(__dirname, win32 ? 'icon.ico' : 'ui/icon.png'),
    titleBarStyle: 'hidden', ...(win32 ? { titleBarOverlay: overlay() } : {}),
    ...(mica ? { backgroundMaterial: 'mica' } : { backgroundColor: nativeTheme.shouldUseDarkColors ? '#202020' : '#f3f3f3' }),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, autoplayPolicy: 'no-user-gesture-required', sandbox: true, nodeIntegration: false }
  });
  win.removeMenu();
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\/([a-z0-9-]+\.)*(youtube|google)\.com\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', e => e.preventDefault());
  nativeTheme.on('updated', relook);
  if (win32) systemPreferences.on('accent-color-changed', relook);
  win.on('closed', () => { W.stop(); app.quit(); });
  win.loadURL('app://ritm/index.html');
  U.start();
});
app.on('window-all-closed', () => app.quit());
