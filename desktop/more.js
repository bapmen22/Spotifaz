// YouTube, Spotify, Jamendo и Internet Archive.
const crypto = require('crypto');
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
