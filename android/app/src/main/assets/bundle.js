const MODULES = {}; const process = { env: {} }; const Buffer = { from: s => ({ toString: () => btoa(s) }) };
(module => {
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

MODULES.providers = module.exports;
})({});
(module => {
// YouTube, Spotify, Jamendo и Internet Archive.

const T = (k, d) => process.env[k] || d;
const YT = T('RITM_YT', 'https://www.googleapis.com/youtube/v3'), SP = T('RITM_SP', 'https://api.spotify.com/v1'), SPA = T('RITM_SPA', 'https://accounts.spotify.com');
const JM = T('RITM_JM', 'https://api.jamendo.com/v3.0'), IA = T('RITM_IA', 'https://archive.org');
const qs = o => new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined && v !== ''));
const wait = ms => new Promise(r => setTimeout(r, ms));
async function req(fetch, url, opt = {}) {
  let r; try { r = await fetch(url, { ...opt, signal: AbortSignal.timeout(20000) }); }
  catch (e) { throw new Error(e.name === 'TimeoutError' ? 'Сервер не ответил за 20 секунд' : 'Нет связи с сервером. Проверьте интернет'); }
  const text = await r.text(); let body = null; try { body = text ? JSON.parse(text) : null; } catch {}
  if (!r.ok) { const e = new Error(`Ошибка сервера (${r.status})`); e.status = r.status; e.body = body; throw e; }
  return body;
}

function youtube(fetch, secrets, cache, country) {
  async function call(p, q) {
    try { return await req(fetch, `${YT}/${p}?${qs({ ...q, key: secrets.get().ytKey })}`); }
    catch (e) {
      const why = e.body?.error?.errors?.[0]?.reason || '', msg = e.body?.error?.message || '';
      if (/quota|rateLimit/i.test(why)) e.message = 'Дневной лимит YouTube исчерпан. Он обновится завтра';
      else if (/API key not valid/i.test(msg) || why === 'keyInvalid') e.message = 'Ключ YouTube не подходит';
      else if (why === 'accessNotConfigured') e.message = 'В проекте Google не включён YouTube Data API v3';
      throw e;
    }
  }
  const secs = s => { const m = /P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(s || '') || []; return (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0); };
  async function details(items) {
    const ok = items.filter(v => v.status?.embeddable !== false && v.snippet?.liveBroadcastContent !== 'live');
    const ids = [...new Set(ok.map(v => v.snippet.channelId))].slice(0, 50), pic = {};
    if (ids.length) for (const c of (await call('channels', { part: 'snippet', id: ids.join(','), maxResults: 50 }).catch(() => ({}))).items || []) pic[c.id] = c.snippet.thumbnails?.default?.url;
    return ok.map(v => { const s = v.snippet, th = s.thumbnails || {}; return {
      source: 'youtube', id: v.id, title: s.title, artist: { id: s.channelId, name: s.channelTitle.replace(/ - Topic$/, ''), avatar: pic[s.channelId] || null },
      duration: secs(v.contentDetails?.duration), genre: '', art: (th.medium || th.default)?.url || null, artBig: (th.high || th.medium || th.default)?.url || null, canDownload: false, link: `https://www.youtube.com/watch?v=${v.id}` }; });
  }
  const byIds = async ids => ids.length ? details((await call('videos', { part: 'snippet,contentDetails,status', id: ids.join(','), maxResults: 50 })).items || []) : [];
  const search = q => cache(`yt:${q.toLowerCase()}`, async () => {
    const r = await call('search', { part: 'snippet', type: 'video', q, videoCategoryId: '10', videoEmbeddable: 'true', videoSyndicated: 'true', maxResults: 25 });
    return byIds((r.items || []).map(x => x.id?.videoId).filter(Boolean));
  });
  const chart = regionCode => call('videos', { part: 'snippet,contentDetails,status', chart: 'mostPopular', videoCategoryId: '10', regionCode, maxResults: 30 });
  return {
    ready: () => !!secrets.get().ytKey, check: () => call('videos', { part: 'id', id: 'dQw4w9WgXcQ' }),
    home: () => cache('yt@home', async () => details((await chart(country()).catch(e => { if (e.status === 400 || e.status === 404) return chart('US'); throw e; })).items || [])).then(tracks => ({ tracks, playlists: [] })),
    genre: async g => ({ tracks: await search(`${g} music`), playlists: [] }), search: async q => ({ tracks: await search(q), playlists: [] }), playlist: async () => [],
    artist: id => cache(`yt#${id}`, async () => {
      const up = (await call('channels', { part: 'contentDetails', id })).items?.[0]?.contentDetails?.relatedPlaylists?.uploads; if (!up) return [];
      return byIds(((await call('playlistItems', { part: 'contentDetails', playlistId: up, maxResults: 50 })).items || []).map(x => x.contentDetails.videoId));
    }),
    stream: async t => ({ type: 'youtube', id: t.id })
  };
}

function spotify(fetch, secrets, login, openApp) {
  let pending = null, device = null;
  const form = b => req(fetch, `${SPA}/api/token`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: qs(b).toString() });
  const keep = r => secrets.set({ spToken: r.access_token, spExpires: Date.now() + (r.expires_in || 3600) * 1000 - 60000, ...(r.refresh_token ? { spRefresh: r.refresh_token } : {}) });
  async function token() {
    const s = secrets.get(); if (s.spToken && s.spExpires > Date.now()) return s.spToken; if (!s.spRefresh) throw new Error('Войдите в Spotify в настройках');
    return pending ||= form({ grant_type: 'refresh_token', refresh_token: s.spRefresh, client_id: s.spId }).then(r => { keep(r); return r.access_token; }, e => { if (e.status === 400) { secrets.set({ spRefresh: '', spToken: '' }); e.message = 'Вход в Spotify устарел. Войдите снова в настройках'; } throw e; }).finally(() => { pending = null; });
  }
  async function call(p, q = {}, method = 'GET', body) {
    try { return await req(fetch, `${SP}${p}?${qs(q)}`, { method, headers: { Authorization: `Bearer ${await token()}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }); }
    catch (e) {
      if (e.body?.error?.reason === 'PREMIUM_REQUIRED' || (e.status === 403 && /premium/i.test(e.body?.error?.message || ''))) e.message = 'Spotify разрешает это только с подпиской Premium';
      else if (e.status === 403) e.message = 'Spotify отказал в доступе. Проверьте Premium и список пользователей приложения'; else if (e.status === 404 && p.startsWith('/me/player')) e.message = 'Откройте приложение Spotify и повторите'; else if (e.status === 429) e.message = 'Spotify просит подождать'; throw e;
    }
  }
  const img = (a, big) => a?.length ? (big ? a[0] : a[a.length - 1]).url : null;
  const track = (t, al = t.album) => ({ source: 'spotify', id: t.id, title: t.name, artist: { id: t.artists?.[0]?.id, name: (t.artists || []).map(a => a.name).join(', '), avatar: null }, duration: Math.round(t.duration_ms / 1000), genre: '', art: img(al?.images), artBig: img(al?.images, true), canDownload: false, link: `https://open.spotify.com/track/${t.id}` });
  const coll = (p, album) => ({ source: 'spotify', id: (album ? 'album:' : 'playlist:') + p.id, title: p.name, owner: album ? (p.artists || []).map(a => a.name).join(', ') : p.owner?.display_name || '', album, art: img(p.images, true), count: null, description: p.description || '' });
  const find = async q => { const r = await call('/search', { q, type: 'track,album', limit: 10 }); return { tracks: (r.tracks?.items || []).filter(Boolean).map(t => track(t)), playlists: (r.albums?.items || []).filter(Boolean).slice(0, 6).map(a => coll(a, true)) }; };
  async function target() {
    const list = async () => ((await call('/me/player/devices'))?.devices || []).filter(d => d.id && !d.is_restricted);
    const best = l => l.find(d => d.is_active) || l.find(d => d.type === 'Computer') || l[0]; let d = best(await list());
    if (!d) { await openApp(); for (let i = 0; i < 8 && !d; i++) { await wait(1500); d = best(await list()); } }
    if (!d) throw new Error('Не вижу приложение Spotify. Откройте его, войдите и повторите'); return d.id;
  }
  return {
    ready: () => !!secrets.get().spRefresh,
    async connect(id) {
      const verifier = crypto.randomBytes(48).toString('base64url'), state = crypto.randomBytes(16).toString('hex');
      const { code, redirect } = await login(state, redirect => `${SPA}/authorize?${qs({ client_id: id, response_type: 'code', redirect_uri: redirect, state, scope: 'user-read-playback-state user-modify-playback-state playlist-read-private', code_challenge_method: 'S256', code_challenge: crypto.createHash('sha256').update(verifier).digest('base64url') })}`);
      const r = await form({ grant_type: 'authorization_code', code, redirect_uri: redirect, client_id: id, code_verifier: verifier }); secrets.set({ spId: id }); keep(r);
    },
    home: async () => ({ tracks: [], playlists: ((await call('/me/playlists', { limit: 12 })).items || []).filter(Boolean).map(p => coll(p, false)) }),
    genre: g => find(`genre:"${g.toLowerCase()}"`), search: find, artist: async (id, name) => (await find(`artist:"${name}"`)).tracks,
    async playlist(id) {
      const [kind, x] = id.split(':');
      if (kind === 'album') { const a = await call(`/albums/${x}`); return a.tracks.items.map(t => track(t, a)); }
      return ((await call(`/playlists/${x}/items`, { limit: 50 })).items || []).map(i => i.item || i.track).filter(t => t?.id && t.type !== 'episode').map(t => track(t));
    },
    async stream(t) { device = await target(); await call('/me/player/play', { device_id: device }, 'PUT', { uris: [`spotify:track:${t.id}`] }); return { type: 'spotify' }; },
    async control(cmd, v) {
      if (cmd === 'state') { const s = await call('/me/player'); return s ? { paused: !s.is_playing, t: (s.progress_ms || 0) / 1000 } : null; }
      if (cmd === 'pause') await call('/me/player/pause', {}, 'PUT'); if (cmd === 'resume') await call('/me/player/play', { device_id: device || '' }, 'PUT');
      if (cmd === 'seek') await call('/me/player/seek', { position_ms: Math.round(v * 1000) }, 'PUT'); if (cmd === 'volume') await call('/me/player/volume', { volume_percent: Math.round(v * 100) }, 'PUT');
    }
  };
}

function jamendo(fetch, secrets) {
  const call = async (p, q) => { const r = await req(fetch, `${JM}/${p}/?${qs({ client_id: secrets.get().jmId, format: 'json', limit: 30, ...q })}`); if (r?.headers?.status !== 'success') throw new Error(r?.headers?.code === 5 ? 'Client ID Jamendo не подходит' : 'Jamendo вернул ошибку'); return r.results || []; };
  const list = async q => (await call('tracks', { audioformat: 'mp32', imagesize: 400, ...q })).filter(t => t.audio).map(t => ({ source: 'jamendo', id: String(t.id), title: t.name, artist: { id: String(t.artist_id), name: t.artist_name, avatar: null }, duration: +t.duration || 0, genre: '', art: t.image || t.album_image || null, artBig: t.image || t.album_image || null, url: t.audio, canDownload: !!(t.audiodownload_allowed && t.audiodownload), downloadUrl: t.audiodownload || null, link: t.shareurl || `https://www.jamendo.com/track/${t.id}` }));
  const albums = async q => (await call('albums', { limit: 6, imagesize: 400, ...q }).catch(() => [])).map(a => ({ source: 'jamendo', id: String(a.id), title: a.name, owner: a.artist_name, album: true, art: a.image, count: null, description: '' }));
  const both = async (a, b) => { const [tracks, playlists] = await Promise.all([list(a), albums(b)]); return { tracks, playlists }; };
  return {
    ready: () => !!secrets.get().jmId, check: () => call('tracks', { limit: 1 }),
    home: () => both({ order: 'popularity_week' }, { order: 'popularity_week' }), genre: async g => ({ tracks: await list({ fuzzytags: g.toLowerCase().replace(/[^a-z]/g, ''), order: 'popularity_month' }), playlists: [] }), search: q => both({ search: q }, { namesearch: q }),
    playlist: id => list({ album_id: id, limit: 100 }), artist: id => list({ artist_id: id, limit: 100, order: 'popularity_total' }), stream: async t => ({ type: 'file', url: t.url }),
    download: async t => { if (!/(^|\.)jamendo\.com$/.test(new URL(t.downloadUrl).hostname)) throw new Error('Неверный адрес файла'); return { url: t.downloadUrl, headers: {} }; }
  };
}

function archive(fetch) {
  const one = v => Array.isArray(v) ? v[0] : v;
  const find = async (q, rows = 8) => { const r = await req(fetch, `${IA}/advancedsearch.php?${qs({ q: `${q} AND mediatype:(audio) AND NOT access-restricted-item:(true)`, rows, output: 'json', 'sort[]': 'downloads desc' })}&fl%5B%5D=identifier&fl%5B%5D=title&fl%5B%5D=creator`); return { tracks: [], playlists: (r?.response?.docs || []).map(d => ({ source: 'archive', id: d.identifier, title: one(d.title) || d.identifier, owner: one(d.creator) || '', album: true, art: `${IA}/services/img/${encodeURIComponent(d.identifier)}`, count: null, description: '' })) }; };
  const secs = l => !l ? 0 : /:/.test(l) ? String(l).split(':').reduce((a, x) => a * 60 + +x, 0) : +l || 0;
  const words = q => (q.match(/[\p{L}\p{N}]+/gu) || []).join(' '), safe = q => `title:(${words(q)}) OR creator:(${words(q)})`;
  return {
    ready: () => true, home: () => find('collection:(netlabels)', 6), genre: g => find(`collection:(netlabels) AND subject:(${words(g)})`), search: q => words(q) ? find(`(${safe(q)})`) : { tracks: [], playlists: [] }, artist: async () => [],
    async playlist(id) {
      const m = await req(fetch, `${IA}/metadata/${encodeURIComponent(id)}`), who = one(m.metadata?.creator) || 'Неизвестный', art = `${IA}/services/img/${encodeURIComponent(id)}`, seen = new Set();
      return (m.files || []).filter(f => /mp3/i.test(f.format || '') && /\.mp3$/i.test(f.name) && f.private !== 'true').sort((a, b) => (/VBR/.test(b.format) - /VBR/.test(a.format)) || a.name.localeCompare(b.name, undefined, { numeric: true }))
        .filter(f => { const k = f.original || f.name; return seen.has(k) ? false : seen.add(k); }).map(f => { const url = `${IA}/download/${encodeURIComponent(id)}/${f.name.split('/').map(encodeURIComponent).join('/')}`; return { source: 'archive', id: `${id}/${f.name}`, title: f.title || f.name.replace(/\.mp3$/i, '').replace(/^.*\//, ''), artist: { id: who, name: one(f.artist) || who, avatar: null }, duration: Math.round(secs(f.length)), genre: '', art, artBig: art, url, canDownload: true, link: `https://archive.org/details/${encodeURIComponent(id)}` }; });
    },
    stream: async t => ({ type: 'file', url: t.url }), download: async t => { if (!t.url.startsWith(IA + '/download/')) throw new Error('Неверный адрес файла'); return { url: t.url, headers: {} }; }
  };
}

// Общий поиск: опрашиваем все источники сразу и чередуем результаты.
function mix(prov) {
  return async (method, ids, arg) => {
    const names = { audius: 'Audius', soundcloud: 'SoundCloud', youtube: 'YouTube', spotify: 'Spotify', jamendo: 'Jamendo', archive: 'Internet Archive' };
    const use = ids.filter(i => Object.hasOwn(prov, i) && prov[i].ready()); if (!use.length) throw new Error('Все источники выключены. Включите хотя бы один в настройках');
    const res = await Promise.allSettled(use.map(async i => prov[i][method](arg))), good = res.filter(r => r.status === 'fulfilled').map(r => r.value);
    if (!good.length) throw res[0].reason;
    const weave = k => { const l = good.map(g => g[k]), out = []; for (let i = 0; i < Math.max(0, ...l.map(x => x.length)); i++) for (const x of l) if (x[i]) out.push(x[i]); return out; };
    return { tracks: weave('tracks'), playlists: weave('playlists').slice(0, 24), problems: res.flatMap((r, i) => r.status === 'rejected' ? [`${names[use[i]]}: ${r.reason.message}`] : []) };
  };
}
module.exports = { youtube, spotify, jamendo, archive, mix };

MODULES.more = module.exports;
})({});
