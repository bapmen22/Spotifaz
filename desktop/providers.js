// Источники музыки. Каждый возвращает треки и плейлисты в одном формате.
const AUDIUS = process.env.RITM_AUDIUS || 'https://api.audius.co/v1';
const SC = 'https://api.soundcloud.com';
const LRC = process.env.RITM_LRC || 'https://lrclib.net/api';
const UA = 'Ritm/1.0.0 (desktop music player)';

async function json(fetch, url, opt = {}) {
  const ctl = AbortSignal.timeout(20000);
  let r;
  try { r = await fetch(url, { ...opt, signal: ctl }); }
  catch (e) { throw new Error(e.name === 'TimeoutError' ? 'Сервер не ответил за 20 секунд' : 'Нет связи с сервером. Проверьте интернет'); }
  if (!r.ok) { const e = new Error(({ 401: 'Сервер отклонил ключ доступа', 403: 'Доступ запрещён', 404: 'Не найдено', 429: 'Слишком много запросов, подождите немного' })[r.status] || `Ошибка сервера (${r.status})`); e.status = r.status; throw e; }
  return r.json();
}
const qs = o => new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined && v !== ''));

function audius(fetch, secrets) {
  const call = async (p, q = {}) => {
    const t = secrets.get().audiusToken;
    return (await json(fetch, `${AUDIUS}${p}?${qs({ ...q, app_name: 'Ritm' })}`, { headers: t ? { Authorization: `Bearer ${t}` } : {} })).data || [];
  };
  const pic = (a, s) => (a && (a[s] || a['480x480'] || a['150x150'])) || null;
  const user = u => ({ id: u?.id, name: u?.name || 'Неизвестный', avatar: pic(u?.profile_picture, '150x150') });
  const track = t => ({
    source: 'audius', id: t.id, title: t.title, artist: user(t.user), duration: t.duration || 0, genre: t.genre || '',
    art: pic(t.artwork, '150x150'), artBig: pic(t.artwork, '480x480'),
    canDownload: !!(t.is_downloadable || t.downloadable) && t.access?.download !== false,
    link: t.permalink ? `https://audius.co${t.permalink}` : null
  });
  const ok = t => t && t.id && !t.is_delete && t.is_streamable !== false && t.access?.stream !== false;
  const list = async p => (await p).filter(ok).map(track);
  const coll = p => ({ source: 'audius', id: p.id, title: p.playlist_name, owner: p.user?.name || '', album: !!p.is_album, art: pic(p.artwork, '480x480'), count: p.track_count ?? null, description: p.description || '' });
  return {
    ready: () => true, check: () => call('/tracks/trending', { limit: 1 }),
    home: async () => {
      const [tracks, playlists] = await Promise.all([list(call('/tracks/trending', { time: 'week' })), call('/playlists/trending', { time: 'week' }).catch(() => [])]);
      return { tracks, playlists: playlists.slice(0, 12).map(coll) };
    },
    genre: async g => ({ tracks: await list(call('/tracks/trending', { genre: g, time: 'month' })), playlists: [] }),
    search: async q => {
      const [tracks, playlists] = await Promise.all([list(call('/tracks/search', { query: q })), call('/playlists/search', { query: q }).catch(() => [])]);
      return { tracks, playlists: playlists.slice(0, 12).map(coll) };
    },
    playlist: id => list(call(`/playlists/${encodeURIComponent(id)}/tracks`)),
    artist: id => list(call(`/users/${encodeURIComponent(id)}/tracks`, { limit: 100 })),
    stream: async t => ({ type: 'file', url: `${AUDIUS}/tracks/${encodeURIComponent(t.id)}/stream?app_name=Ritm` }),
    download: async t => ({ url: `${AUDIUS}/tracks/${encodeURIComponent(t.id)}/download?app_name=Ritm`, headers: secrets.get().audiusToken ? { Authorization: `Bearer ${secrets.get().audiusToken}` } : {} })
  };
}

function soundcloud(fetch, secrets) {
  let pending = null;
  async function requestToken() {
    const s = secrets.get();
    if (!s.scId || !s.scSecret) throw new Error('Для SoundCloud нужны Client ID и Client Secret. Добавьте их в настройках');
    const post = (body, extra = {}) => json(fetch, 'https://secure.soundcloud.com/oauth/token', {
      method: 'POST', body: qs(body).toString(),
      headers: { accept: 'application/json; charset=utf-8', 'Content-Type': 'application/x-www-form-urlencoded', ...extra }
    });
    let r = null;
    if (s.scRefresh) r = await post({ grant_type: 'refresh_token', client_id: s.scId, client_secret: s.scSecret, refresh_token: s.scRefresh }).catch(() => null);
    if (!r) r = await post({ grant_type: 'client_credentials' }, { Authorization: 'Basic ' + Buffer.from(`${s.scId}:${s.scSecret}`).toString('base64') });
    secrets.set({ scToken: r.access_token, scRefresh: r.refresh_token || '', scExpires: Date.now() + (r.expires_in || 3600) * 1000 - 60000 });
    return r.access_token;
  }
  async function token() {
    const s = secrets.get();
    if (s.scToken && s.scExpires > Date.now()) return s.scToken;
    return pending ||= requestToken().finally(() => { pending = null; });
  }
  async function call(p, q = {}) {
    const go = async () => json(fetch, `${SC}${p}?${qs(q)}`, { headers: { accept: 'application/json; charset=utf-8', Authorization: `OAuth ${await token()}` } });
    try { return await go(); }
    catch (e) { if (e.status !== 401) throw e; secrets.set({ scExpires: 0 }); return go(); }
  }
  const big = u => u ? u.replace('-large.', '-t500x500.') : null;
  const track = t => ({
    source: 'soundcloud', id: t.urn || `soundcloud:tracks:${t.id}`, title: t.title,
    artist: { id: t.user?.urn || `soundcloud:users:${t.user?.id}`, name: t.user?.username || 'Неизвестный', avatar: t.user?.avatar_url || null },
    duration: Math.round((t.duration || 0) / 1000), genre: t.genre || '', art: t.artwork_url || t.user?.avatar_url || null, artBig: big(t.artwork_url || t.user?.avatar_url),
    canDownload: !!(t.downloadable && t.download_url), downloadUrl: t.download_url || null, link: t.permalink_url || null
  });
  const items = r => Array.isArray(r) ? r : r.collection || [];
  const list = async p => items(await p).filter(t => t && t.title && (!t.access || t.access === 'playable')).map(track);
  const coll = p => ({ source: 'soundcloud', id: p.urn || `soundcloud:playlists:${p.id}`, title: p.title, owner: p.user?.username || '', album: /album|ep/.test(p.playlist_type || p.type || ''), art: big(p.artwork_url), count: p.track_count ?? null, description: p.description || '' });
  const both = async (tq, pq) => {
    const [tracks, pl] = await Promise.all([list(call('/tracks', { ...tq, access: 'playable', limit: 50, linked_partitioning: 'true' })), call('/playlists', { q: pq, show_tracks: 'false', limit: 12, linked_partitioning: 'true' }).catch(() => [])]);
    return { tracks, playlists: items(pl).map(coll) };
  };
  return {
    token, ready: () => !!(secrets.get().scId && secrets.get().scSecret),
    home: () => both({ genres: 'pop,electronic,hip hop' }, 'top hits'),
    genre: g => both({ genres: g.toLowerCase() }, g),
    search: q => both({ q }, q),
    playlist: id => list(call(`/playlists/${id}/tracks`, { access: 'playable', linked_partitioning: 'true' })),
    artist: id => list(call(`/users/${id}/tracks`, { access: 'playable', limit: 100, linked_partitioning: 'true' })),
    stream: async t => {
      const s = await call(`/tracks/${t.id}/streams`);
      const hls = s.hls_aac_160_url || s.hls_mp3_128_url;
      if (hls) return { type: 'hls', url: hls };
      if (s.http_mp3_128_url) return { type: 'file', url: s.http_mp3_128_url };
      throw new Error('Автор закрыл этот трек для прослушивания в сторонних приложениях');
    },
    download: async t => {
      if (!t.downloadUrl || new URL(t.downloadUrl).host !== 'api.soundcloud.com') throw new Error('Автор не разрешил скачивание');
      return { url: t.downloadUrl, headers: { Authorization: `OAuth ${await token()}` } };
    }
  };
}

// «Artist - Title (Official Video)» → { artist, title }
function cleanName(t) {
  let title = t.title.replace(/[\[(][^\])]*(official|video|audio|lyric|premiere|free|prod|клип|премьера)[^\])]*[\])]/gi, '').trim();
  let artist = t.artist.name;
  const m = title.match(/^(.+?)\s+[-–—]\s+(.+)$/);
  if (m) { artist = m[1]; title = m[2]; }
  return { artist: artist.trim(), title: title.trim() };
}
function parseLrc(s) {
  const out = [];
  for (const line of s.split(/\r?\n/)) {
    const times = [...line.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)];
    const text = line.replace(/\[[^\]]*\]/g, '').trim();
    for (const m of times) out.push({ t: +m[1] * 60 + +m[2], text });
  }
  return out.sort((a, b) => a.t - b.t);
}
const norm = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const nofeat = s => s.replace(/[\[(]?\b(feat|ft|featuring|при уч)\b\.?.*$/i, '').replace(/\s*[|/].*$/, '').replace(/[«»"“”]/g, '').trim();
const like = (a, b) => { a = norm(a); b = norm(b); return !!a && !!b && (a === b || (Math.min(a.length, b.length) > 2 && (` ${a} `.includes(` ${b} `) || ` ${b} `.includes(` ${a} `)))); };
function fromText(text) {
  const lines = parseLrc(text); if (lines.length) return { kind: 'synced', lines };
  return { kind: 'plain', lines: text.split(/\r?\n/).map(text => ({ text })) };
}
const ask = (fetch, q) => json(fetch, `${LRC}/search?${qs(q)}`, { headers: { 'User-Agent': UA } }).catch(e => { if (e.status === 404 || e.status === 400) return []; throw e; }).then(r => Array.isArray(r) ? r : []);
async function lyrics(fetch, t, own) {
  if (own) return fromText(own);
  const c = cleanName(t), artist = nofeat(c.artist), title = nofeat(c.title) || c.title, up = nofeat(t.artist.name);
  // Название бывает «Артист - Песня», «Песня - Артист» или без артиста, поэтому пробуем по очереди.
  const tries = [{ track_name: title, artist_name: artist }, { q: `${artist} ${title}` }];
  if (norm(up) !== norm(artist)) tries.push({ track_name: title, artist_name: up }, { track_name: artist, artist_name: title });
  tries.push({ track_name: title });
  let best = null, top = 0; const gap = x => Math.abs((x.duration || 0) - t.duration);
  for (const q of tries) {
    for (const x of await ask(fetch, q)) {
      const who = [artist, up].some(a => like(x.artistName, a)), name = like(x.trackName, title), swap = like(x.trackName, artist) && like(x.artistName, title);
      if (!(name && who) && !swap && !(norm(x.trackName) === norm(title) && norm(title).length > 5 && gap(x) <= 1)) continue;
      const near = gap(x) <= 4, v = (x.syncedLyrics && near ? 100 : x.syncedLyrics ? 65 : x.plainLyrics ? 50 : x.instrumental && near ? 20 : 0) - Math.min(gap(x), 15);
      if (v > top) { top = v; best = x; }
    }
    if (top > 90) break;
  }
  if (!best) return { kind: 'none', guess: `${artist} ${title}` };
  if (best.syncedLyrics && gap(best) <= 4) return fromText(best.syncedLyrics);
  // Метки есть, но от версии другой длины: отдаём с пометкой, сдвиг подстраивается в плеере.
  if (best.syncedLyrics) { const r = fromText(best.syncedLyrics); return r.kind === 'synced' ? { ...r, loose: true } : r; }
  if (best.plainLyrics) return { kind: 'plain', lines: (best.plainLyrics || parseLrc(best.syncedLyrics).map(l => l.text).join('\n')).split(/\r?\n/).map(text => ({ text })) };
  return { kind: 'instrumental' };
}
const findLyrics = async (fetch, q) => (await ask(fetch, { q })).filter(x => x.syncedLyrics || x.plainLyrics).slice(0, 10).map(x => ({ artist: x.artistName, title: x.trackName, duration: x.duration, synced: !!x.syncedLyrics, text: x.syncedLyrics || x.plainLyrics }));
module.exports = { audius, soundcloud, lyrics, findLyrics, parseLrc, cleanName };
