// Замена настольной части: те же источники музыки, но сеть и файлы идут через Android.
(() => {
  let key = '', seq = 0, started; const wait = new Map(), ready = new Promise(r => { started = r; });
  window.__start = (k, look) => { if (!key) { key = k; started(look); } };
  window.__http = (id, status, b64) => { const f = wait.get(id); wait.delete(id); f?.(status, b64); };
  const fetcher = (url, o = {}) => new Promise((ok, no) => {
    const id = ++seq, stop = () => { wait.delete(id); no(Object.assign(new Error('timeout'), { name: 'TimeoutError' })); }; o.signal?.addEventListener('abort', stop, { once: true });
    wait.set(id, (status, b64) => { if (!status) return no(new Error('network')); const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); ok(new Response(status === 204 || status === 304 ? null : u, { status })); });
    Native.http(key, id, JSON.stringify({ url: String(url), method: o.method || 'GET', headers: o.headers || {}, body: o.body ? String(o.body) : '' }));
  });
  const read = (n, d) => { try { return JSON.parse(Native.load(key, n)) || d; } catch { return d; } }, write = (n, v) => { if (!Native.save(key, n, JSON.stringify(v))) throw new Error('Не удалось сохранить данные'); };
  let state, secret = {}, mem = {};
  const secrets = { get: () => secret, set: o => { secret = { ...secret, ...o }; write('keys', secret); } };
  async function cache(k, fn) { const day = 864e5; if (mem[k]?.at > Date.now() - day) return mem[k].v; const v = await fn(); mem[k] = { at: Date.now(), v }; mem = Object.fromEntries(Object.entries(mem).filter(([, x]) => x.at > Date.now() - day).slice(-200)); write('cache', mem); return v; }
  const P = MODULES.providers, M = MODULES.more, prov = {
    youtube: M.youtube(fetcher, secrets, cache, () => (navigator.language.split('-')[1] || 'UA').toUpperCase()), audius: P.audius(fetcher, secrets), jamendo: M.jamendo(fetcher, secrets), archive: M.archive(fetcher)
  }, mixed = M.mix(prov), isReady = () => Object.fromEntries(Object.entries(prov).map(([k, p]) => [k, p.ready()])), pick = s => { if (!Object.hasOwn(prov, s)) throw new Error('Этого источника нет в мобильной версии'); return prov[s]; };
  const NAMES = { youtube: ['ytKey'], jamendo: ['jmId'], audius: ['audiusToken'] }, none = async () => {};
  const api = {
    mobile: true, ytOrigin: 'https://com.spotifaz.player', ytPage: '/player.html',
    async init() {
      const look = await ready; secret = read('keys', {}); mem = read('cache', {}); state = { liked: [], playlists: [], history: [], lyrics: {}, sync: {}, found: [], settings: {}, ...read('library', {}) };
      state.settings = { volume: 1, zoom: 1, off: [], karaoke: true, ...state.settings, volume: 1, lyrics: false, sz: false, szAuto: false }; return { state, look, keys: isReady(), port: 0 };
    },
    async save(s) { state = s; write('library', s); }, async stream(t) { return pick(t.source).stream(t); }, lyrics: async (t, own) => P.lyrics(fetcher, t, own), findLyrics: async q => P.findLyrics(fetcher, q),
    async keys({ source, values }) {
      const old = { ...secret }, next = Object.fromEntries(NAMES[source].map((k, i) => [k, String(values?.[i] || '').trim()])); secrets.set(next);
      if (values) try { await prov[source].check(); } catch (e) { secrets.set(Object.fromEntries(Object.keys(next).map(k => [k, old[k] || '']))); throw e; } return isReady();
    },
    async open(u) { Native.open(key, u); },
    async download(t) {
      const p = pick(t.source); if (!t.canDownload || !p.download) throw new Error('Автор не разрешил скачивание'); const d = await p.download(t), name = `${t.artist.name} - ${t.title}`.replace(/[<>:"/\\|?*%#\x00-\x1f]/g, '_').slice(0, 110).replace(/[. ]+$/, '') + '.mp3';
      const e = Native.download(key, d.url, name, d.headers?.Authorization || ''); if (e) throw new Error('Не удалось скачать: ' + e); return `Загрузки/spotiFAZ/${name}`;
    },
    now: none, post: m => Native.send?.(key, JSON.stringify(m)), boot: () => Native.boot?.(key), account: async () => ({ name: '', mail: '' }), watch: none, notify: none, hear: none, zoom: none, spotify: none, on_playing() {}, on_find() {}, onLook(f) { window.__look = f; }
  };
  for (const m of ['home', 'genre', 'search']) api[m] = async a => mixed(m, Object.keys(prov).filter(k => !state.settings.off.includes(k)), a);
  for (const m of ['playlist', 'artist']) api[m] = async (s, ...a) => pick(s)[m](...a);
  window.ritm = api;
  // В WebView этих объектов может не быть, кнопками в шторке управляет Android.
  if (!('mediaSession' in navigator)) Object.defineProperty(navigator, 'mediaSession', { value: { setActionHandler() {} } }); if (!window.MediaMetadata) window.MediaMetadata = class {};
  document.documentElement.classList.add('mobile');
})();
