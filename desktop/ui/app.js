const $ = id => document.getElementById(id), api = window.ritm; let audio = api.audio || $('audio');
const I = {
  home: '<path d="M3 9.5 10 3l7 6.5V17h-4.5v-5h-5v5H3z"/>', heart: '<path d="M10 16.5C4 12.5 2.5 9.8 2.5 7.3A3.8 3.8 0 0 1 10 5.6a3.8 3.8 0 0 1 7.5 1.7c0 2.5-1.500 5.200-7.500 9.200z"/>',
  heartF: '<path class="f" d="M10 16.500C4 12.500 2.500 9.800 2.500 7.300A3.800 3.800 0 0 1 10 5.600a3.800 3.800 0 0 1 7.500 1.700c0 2.500-1.500 5.200-7.500 9.200z"/>',
  list: '<path d="M3 5h14M3 10h8M3 15h8"/><path class="f" d="m14 10 4 2.500-4 2.500z"/>', note: '<path d="M7.500 15V4.500L16 3v10.500"/><circle cx="5.500" cy="15" r="2"/><circle cx="14" cy="13.500" r="2"/>',
  gear: '<path d="M3 6h7M14 6h3M3 14h3M10 14h7"/><circle cx="12" cy="6" r="2"/><circle cx="8" cy="14" r="2"/>', plus: '<path d="M10 4v12M4 10h12"/>', x: '<path d="m5 5 10 10M15 5 5 15"/>',
  play: '<path class="f" d="M6 3.500 16 10 6 16.500z"/>', pause: '<path class="f" d="M5.500 4h2.500v12H5.500zM12 4h2.500v12H12z"/>', prev: '<path class="f" d="M16 4v12l-9-6z"/><path d="M4.500 4v12"/>', next: '<path class="f" d="M4 4v12l9-6z"/><path d="M15.500 4v12"/>',
  repeat: '<path d="M4 9V7.500A2.500 2.500 0 0 1 6.500 5H16M13.500 2.500 16 5l-2.500 2.500M16 11v1.500a2.500 2.500 0 0 1-2.500 2.500H4M6.500 17.500 4 15l2.500-2.500"/>', down: '<path d="M10 3v10M5.500 9 10 13.500 14.500 9M4 17h12"/>',
  text: '<path stroke-width="1.900" d="M4 6V4h12v2M10 4v12.500M7.500 16.500h5"/>', vol: '<path class="f" d="M3 8v4h3l4 3.500v-11L6 8z"/><path d="M13 7.500a3.500 3.500 0 0 1 0 5M15.500 5a7 7 0 0 1 0 10"/>', mute: '<path class="f" d="M3 8v4h3l4 3.500v-11L6 8z"/><path d="m13.500 8 4 4M17.500 8l-4 4"/>',
  mic: '<rect x="7" y="2.500" width="6" height="9.500" rx="3"/><path d="M4.500 9.500a5.500 5.500 0 0 0 11 0M10 15v2.500M7 17.500h6"/>',
  chev: '<path d="m8 5 5 5-5 5"/>', back: '<path d="M16.500 10h-13M9 4.500 3.500 10 9 15.500"/>', find: '<circle cx="8.500" cy="8.500" r="5"/><path d="m12.500 12.500 4.500 4.500"/>',
  more: '<circle class="f" cx="4.500" cy="10" r=".8"/><circle class="f" cx="10" cy="10" r=".8"/><circle class="f" cx="15.500" cy="10" r=".8"/>', user: '<circle cx="10" cy="7" r="3.500"/><path d="M3.500 17c.8-3.500 3.400-5 6.500-5s5.700 1.500 6.500 5"/>'
};
const svg = n => { const t = document.createElement('template'); t.innerHTML = `<svg viewBox="0 0 20 20" aria-hidden="true">${I[n]}</svg>`; return t.content.firstChild; };
function el(tag, cls, text, on) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (on) e.onclick = on; if (tag === 'button') e.type = 'button'; return e; }
/* ---------- движение ---------- */
const calm = matchMedia('(prefers-reduced-motion:reduce)'), EASE = 'cubic-bezier(.2,.8,.2,1)';
const move = (e, from, ms = 260) => { if (e && !calm.matches) e.animate([from, {}], { duration: ms, easing: EASE }); };
const rise = (e, y = 14, ms) => move(e, { opacity: 0, transform: `translateY(${y}px)` }, ms), pop = (e, k = .6) => move(e, { opacity: .3, transform: `scale(${k})` }, 220);
// Обложка сменяется без мигания: новая проявляется поверх старой. При плавном переходе она проявляется столько же, сколько нарастает звук.
let mixMs = 0; const settle = () => ['bPic', 'cvPic', 'cvBack'].forEach(n => $(n).getAnimations({ subtree: true }).forEach(a => { if (a.id === 'mix') a.finish(); }));
function cover(node, url) {
  const id = node.cid = (node.cid || 0) + 1; if (!url || !node.querySelector('img')) { pic(node, url); return; }
  const ms = mixMs, i = new Image(); i.alt = ''; i.draggable = false; i.onerror = () => { if (id === node.cid) node.replaceChildren(svg('note')); };
  i.onload = () => { if (id !== node.cid) return; const old = [...node.children]; node.append(i); const done = () => old.forEach(x => x.remove()); if (calm.matches) return done(); const slow = ms > 1000, a = i.animate([{ opacity: 0 }, {}], { duration: slow ? ms : 500, easing: slow ? 'linear' : 'ease' }); a.id = 'mix'; a.onfinish = done; }; i.src = url;
}
function pic(node, url, icon = 'note') {
  const id = node.cid = (node.cid || 0) + 1;
  node.replaceChildren(svg(icon));
  if (url) { const i = new Image(); i.alt = ''; i.draggable = false; i.onload = () => { if (id !== node.cid) return; node.replaceChildren(i); move(i, { opacity: 0 }, 220); }; i.src = url; }
  return node;
}
const fmt = s => { s = Math.max(0, Math.floor(s || 0)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };
const long = s => { const m = Math.round(s / 60), h = Math.floor(m / 60); return h ? `${h} ч ${m % 60} мин` : `${m} мин`; };
const songs = n => { const a = n % 10, b = n % 100; return `${n} ${a === 1 && b !== 11 ? 'песня' : a > 1 && a < 5 && (b < 12 || b > 14) ? 'песни' : 'песен'}`; };
const SRC = { youtube: 'YouTube', spotify: 'Spotify', soundcloud: 'SoundCloud', audius: 'Audius', jamendo: 'Jamendo', archive: 'Internet Archive' };
Object.assign(I, {
  youtube: '<rect x="2.500" y="3.500" width="15" height="10.500" rx="2"/><path class="f" d="m8.500 6.500 4 2.250-4 2.250z"/><path d="M7 17h6"/>', spotify: '<path d="M3 12v-1.500a7 7 0 0 1 14 0V12"/><rect x="3" y="11.500" width="3.500" height="5.500" rx="1.500"/><rect x="13.500" y="11.500" width="3.500" height="5.500" rx="1.500"/>',
  soundcloud: '<path d="M6 15.500a3.500 3.500 0 0 1-.3-7A4.800 4.800 0 0 1 15 9.300a3.200 3.200 0 0 1-.5 6.200z"/>', audius: '<path d="M4 8v4M8 4.500v11M12 7v6M16 5.500v9"/>', jamendo: '<circle cx="10" cy="10" r="7.200"/><circle cx="10" cy="10" r="2.200"/>', archive: '<path d="M3 4h14v3.500H3zM4.200 7.500V16h11.600V7.500M8 11h4"/>'
});
function badge(s) { const b = el('span', 'src'); b.append(svg(s)); b.title = SRC[s]; b.setAttribute('role', 'img'); b.setAttribute('aria-label', SRC[s]); return b; }
function named(cls, s, text) { const n = el('span', cls + ' named'); n.append(badge(s), el('span', '', text)); return n; }
const GENRES = [['Pop', 'Поп'], ['Hip-Hop/Rap', 'Хип-хоп и рэп', 'Hip Hop'], ['Electronic', 'Электроника'], ['House', 'Хаус'], ['Techno', 'Техно'], ['Drum & Bass', 'Драм-н-бейс'], ['Rock', 'Рок'], ['Metal', 'Метал'], ['Alternative', 'Альтернатива'], ['R&B/Soul', 'R&B и соул', 'R&B'], ['Lo-Fi', 'Лоу-фай', 'Lofi'], ['Ambient', 'Эмбиент'], ['Jazz', 'Джаз'], ['Classical', 'Классика'], ['Soundtrack', 'Саундтреки']];

let S, keys, route = { name: 'home' }, viewId = 0, queue = [], qi = -1, track = null, playId = 0, hls = null, repeat = false, ly = null, lyNow = -1, lyScroll = 0, seeking = false, fails = 0, port = 0, filter = '';
const same = (a, b) => !!a && !!b && a.id === b.id && a.source === b.source;
const isLiked = t => S.liked.some(x => same(x, t));
let saveT; const save = () => { clearTimeout(saveT); saveT = setTimeout(() => api.save(S).catch(e => toast(e.message)), 250); };
let toastT; function toast(m) { $('toast').textContent = m; $('toast').hidden = false; clearTimeout(toastT); toastT = setTimeout(() => $('toast').hidden = true, 4500); }

function applyLook(l) {
  const r = document.documentElement; r.classList.toggle('dark', l.dark); r.classList.toggle('mica', l.mica);
  let [R, G, B] = [1, 3, 5].map(i => parseInt(l.accent.slice(i, i + 2), 16));
  const mix = (c, to, k) => Math.round(c + (to - c) * k);
  if (l.exact) { /* цвет уже подобран под тему */ } else if (l.dark) [R, G, B] = [R, G, B].map(c => mix(c, 255, .35)); else [R, G, B] = [R, G, B].map(c => mix(c, 0, .12));
  r.style.setProperty('--accent', `rgb(${R},${G},${B})`);
  r.style.setProperty('--onAccent', R * .299 + G * .587 + B * .114 > 140 ? '#000' : '#fff');
}

/* ---------- навигация ---------- */
function navItem(icon, label, r, art) {
  const b = el('button', 'nav', null, () => go(r)); b.append(art !== undefined ? pic(el('span', 'pic'), art, 'list') : svg(icon), el('span', '', label)); b.title = label;
  if (route.name === r.name && route.id === r.id) { b.classList.add('on'); b.setAttribute('aria-current', 'page'); } return b;
}
// Объёмные цветные значки меню: [градиенты], рисунок. Градиент: имя, верхний цвет, нижний цвет.
const COLOR = {
  home: [[['w', '#f4f6f8', '#b4bcc6'], ['r', '#ffb057', '#e2571e'], ['d', '#4a9fe8', '#1260b4']], '<path fill="url(#w)" d="M5 10.500 12 4.500l7 6V20a1.500 1.500 0 0 1-1.500 1.500h-11A1.500 1.500 0 0 1 5 20z"/><path fill="url(#d)" d="M9.700 21.500V15a1 1 0 0 1 1-1h2.600a1 1 0 0 1 1 1v6.500z"/><path fill="url(#r)" d="M10.900 2.700a1.700 1.700 0 0 1 2.200 0l9 7.800a1.350 1.350 0 0 1-1.750 2.050L12 5.400l-8.350 7.150A1.350 1.350 0 0 1 1.900 10.500z"/>'],
  heart: [[['a', '#ff8a9a', '#e0245e'], ['b', '#ff5f7e', '#b3124a']], '<path fill="url(#b)" d="M12 21.300c-.4 0-.8-.15-1.100-.45L3.600 13.500A5.700 5.700 0 0 1 11.700 5.500l.3.300.3-.3a5.700 5.700 0 0 1 8.100 8l-7.300 7.350c-.3.300-.7.450-1.100.45z"/><path fill="url(#a)" d="M12 5.800l.3-.3a5.700 5.700 0 0 1 8.100 8l-3.100 3.100L8.200 9.600z"/>'],
  clock: [[['a', '#5cc8f5', '#0a63b8'], ['f', '#ffffff', '#d5e3ef'], ['g', '#3fd0c0', '#0b8a8f']], '<circle fill="url(#a)" cx="13" cy="11" r="9"/><path fill="url(#g)" d="M13 2a9 9 0 0 1 9 9h-9z"/><circle fill="url(#f)" cx="9.500" cy="14.500" r="7.500"/><path fill="none" stroke="#3b4a5a" stroke-width="1.600" d="M9.500 10.200v4.600h3.400"/>'],
  disc: [[['a', '#5b6472', '#23272f'], ['c', '#c79bff', '#6d35d9'], ['n', '#ff9ad0', '#c42b86']], '<circle fill="url(#a)" cx="10.500" cy="13" r="9"/><circle fill="none" stroke="#fff" stroke-opacity=".22" stroke-width=".8" cx="10.500" cy="13" r="6.400"/><circle fill="url(#c)" cx="10.500" cy="13" r="3.900"/><circle fill="#fff" cx="10.500" cy="13" r="1.100"/><path fill="url(#n)" d="M16.200 2.900 21.600 1.600a.8.800 0 0 1 1 .8v2.500a.8.800 0 0 1-.6.800L18 6.700V14a2.900 2.500 0 1 1-1.800-2.300z"/>'],
  wave: [[['a', '#3fd9b8', '#0a7c86'], ['b', '#ffffff', '#cfeeee']], '<circle fill="url(#a)" cx="12" cy="12" r="10"/><g fill="url(#b)"><rect x="5.800" y="10" width="2" height="4" rx="1"/><rect x="9" y="7" width="2" height="10" rx="1"/><rect x="12.200" y="9" width="2" height="6" rx="1"/><rect x="15.400" y="6.500" width="2" height="11" rx="1"/></g>'],
  cog: [[['a', '#aab4c0', '#59636f'], ['c', '#6cc3f7', '#0f62b5']], (() => { let p = ''; for (let i = 0; i < 8; i++) p += `<rect fill="url(#a)" x="9.700" y="1.500" width="4.600" height="6" rx="1.400" transform="rotate(${i * 45} 12 12)"/>`; return p; })() + '<circle fill="url(#a)" cx="12" cy="12" r="7.900"/><circle fill="#fff" cx="12" cy="12" r="4.300"/><circle fill="url(#c)" cx="12" cy="12" r="3.200"/>']
};
function colorIcon(n) {
  const [g, d] = COLOR[n], id = k => `ci-${n}-${k}`, t = document.createElement('template');
  t.innerHTML = `<svg class="ci" viewBox="0 0 24 24" aria-hidden="true"><defs>${g.map(([k, x, y]) => `<linearGradient id="${id(k)}" gradientUnits="userSpaceOnUse" x1="7" y1="2" x2="15" y2="22"><stop stop-color="${x}"/><stop offset="1" stop-color="${y}"/></linearGradient>`).join('')}</defs>${d.replace(/url\(#(\w)\)/g, (m, k) => `url(#${id(k)})`)}</svg>`;
  return t.content.firstChild;
}
const uniq = l => { const seen = new Set(); return l.filter(t => !seen.has(t.source + t.id) && seen.add(t.source + t.id)); };
function drawNav() {
  $('navMain').replaceChildren(...[['home', 'Главная', 'home'], ['clock', 'История', 'history'], ['disc', 'Стили музыки', 'genres'], ...(api.mobile ? [] : [['wave', 'Что играет', 'shazam']]), ['cog', 'Настройки', 'settings']].map(([i, l, n]) => { const b = navItem('note', l, { name: n }); b.firstChild.replaceWith(colorIcon(i)); if (n === 'genres' && route.name === 'genre') b.classList.add('on'); return b; }));
  drawRecent();
  const liked = navItem('note', 'Любимые песни', { name: 'liked' }); liked.firstChild.replaceWith(colorIcon('heart'));
  $('navPl').replaceChildren(liked, ...S.playlists.map(p => { const b = navItem('', p.name, { name: 'mine', id: p.id }, p.tracks[0]?.art || null); b.oncontextmenu = e => { e.preventDefault(); plMenu(p, e.clientX, e.clientY); }; return b; }), ...(S.playlists.length ? [] : [el('div', 'empty', 'Нажмите +, чтобы создать свой плейлист')]));
}
function drawRecent() {
  const l = uniq(S.history).slice(0, 5); $('allHist').hidden = !l.length;
  $('navHist').replaceChildren(...(l.length ? l.map((t, i) => { const b = el('button', 'nav two', null, () => same(t, track) ? toggle() : playFrom(l, i)), n = el('span'); n.append(el('b', '', t.title), el('small', '', t.artist.name)); b.append(pic(el('span', 'pic'), t.art), n); b.title = `Играть: ${t.title}`; b.oncontextmenu = e => { e.preventDefault(); trackMenu(t, e.clientX, e.clientY); }; return b; }) : [el('div', 'empty', 'Здесь появятся песни, которые вы слушали')]));
}
let logged = 0; function logPlay() { if (!track || logged === playId) return; logged = playId; if (same(S.history[0], track)) S.history[0].at = Date.now(); else S.history.unshift({ ...track, at: Date.now() }); S.history.length = Math.min(S.history.length, 500); save(); drawRecent(); }
let past = [];
function go(r, back) { if (!back && !(r.name === route.name && r.id === route.id)) { past.push(route); past = past.slice(-50); } route = r; filter = ''; if (r.name !== 'search') $('search').value = ''; $('back').disabled = !past.length; drawNav(); enter = back ? -1 : 1; draw(); }
// Новая страница въезжает снизу, при возврате сверху. Перерисовка той же страницы не дёргается.
let enter = 0; const put = (...n) => { $('view').replaceChildren(...n); if (enter) { rise($('view'), 16 * enter, 300); enter = 0; } };
function message(title, text, btn, on) { const m = el('div', 'msg'); m.append(el('b', '', title), text); if (btn) { m.append(document.createElement('br')); m.append(el('button', 'btn', btn, on)); } return m; }

async function draw() {
  const id = ++viewId, r = route; $('view').scrollTop = 0;
  const load = async (title, fn, show) => {
    put(...(title ? [el('h1', '', title)] : []), el('div', 'msg', 'Загрузка…'));
    try { const d = await fn(); if (id === viewId) { enter = 1; show(d); } }
    catch (e) { if (id === viewId) put(...(title ? [el('h1', '', title)] : []), message('Не получилось загрузить', e.message, /Client ID|ключ/.test(e.message) ? 'Открыть настройки' : 'Повторить', () => /Client ID|ключ/.test(e.message) ? go({ name: 'settings' }) : draw())); }
  };
  const feed = (title, find) => d => {
    const out = [el('h1', '', title)], n = s => [...d.tracks, ...d.playlists].filter(x => x.source === s).length, again = () => { feed(title, find)(d); $('view').querySelectorAll('.tr,.cards').forEach((x, i) => i < 14 && rise(x, 10, 220)); };
    // В поиске видны все включённые источники, даже пустые, и выбор помнится для следующих запросов.
    const has = Object.keys(SRC).filter(s => find ? keys[s] && !S.settings.off.includes(s) || n(s) : n(s)); if (find) filter = S.settings.findIn || ''; if (!has.includes(filter)) filter = '';
    const by = find && !filter && has.filter(n).length > 1 && !!S.settings.findBy;
    if (has.length > 1) {
      const f = el('div', 'chips');
      for (const s of ['', ...has]) { const b = el('button', 'chip' + (s === filter ? ' on' : '') + (s && !n(s) ? ' none' : ''), null, () => { filter = s; if (find) { S.settings.findIn = s; save(); } again(); }); if (s) b.append(svg(s)); b.append(s ? SRC[s] : 'Все'); if (find && s) b.append(el('small', '', n(s))); b.setAttribute('aria-pressed', s === filter); f.append(b); }
      out.push(f);
      if (find && !filter && has.filter(n).length > 1) { const w = el('div', 'sortBy'); w.append(el('span', '', 'Порядок:')); for (const [v, l] of [[false, 'Вперемешку'], [true, 'По источникам']]) { const b = el('button', 'link' + (v === by ? ' on' : ''), l, () => { S.settings.findBy = v; save(); again(); }); b.setAttribute('aria-pressed', v === by); w.append(b); } out.push(w); }
    }
    for (const p of d.problems || []) out.push(el('p', 'note', p));
    const only = s => ({ tracks: d.tracks.filter(t => t.source === s), playlists: d.playlists.filter(t => t.source === s) });
    const part = x => {
      if (x.tracks.length && api.mobile) out.push(el('h3', '', 'Песни'), ...table(x.tracks.slice(0, 40)));
      if (x.playlists.length) { const c = el('div', 'cards'); c.append(...x.playlists.map(card)); out.push(el('h3', '', 'Альбомы и плейлисты'), c); }
      if (x.tracks.length && !api.mobile) out.push(el('h3', '', 'Песни'), ...table(x.tracks));
    };
    if (by) for (const s of has.filter(n)) { const h = el('h2', 'srcHead'); h.append(svg(s), SRC[s]); out.push(h); part(only(s)); } else part(filter ? only(filter) : d);
    if (filter && !n(filter)) out.push(message(`В ${SRC[filter]} ничего не нашлось`, 'Попробуйте другой запрос или посмотрите во всех источниках.', 'Показать все', () => { filter = ''; if (find) { S.settings.findIn = ''; save(); } again(); }));
    else if (!d.playlists.length && !d.tracks.length) out.push(message('Ничего не нашлось', 'Попробуйте другой запрос или подключите ещё источники в настройках.', 'Открыть настройки', () => go({ name: 'settings' })));
    put(...out);
  };
  if (r.name === 'home') return load('Сейчас слушают', () => api.home(), feed('Сейчас слушают'));
  if (r.name === 'genre') { const g = GENRES.find(x => x[0] === r.id); return load(g[1], () => api.genre(g[0]), feed(g[1])); }
  if (r.name === 'search') return load(`Поиск: ${r.id}`, () => api.search(r.id), feed(`Поиск: ${r.id}`, true));
  if (r.name === 'liked') return album({ kind: 'Плейлист', title: 'Любимые песни', tracks: S.liked, icon: 'heartF', empty: 'Нажмите на сердечко у песни, и она появится здесь.' });
  if (r.name === 'history') return history();
  if (r.name === 'shazam') return shazam();
  if (r.name === 'genres') { const g = el('div', 'gens'); g.append(...GENRES.map((x, i) => { const b = el('button', 'gen', null, () => go({ name: 'genre', id: x[0] })), k = el('span', 'gi'); k.style.background = `hsl(${i * 47 % 360} 55% 48%)`; k.append(svg('note')); b.append(k, el('b', '', x[1]), svg('chev')); return b; })); return put(el('h1', '', 'Стили музыки'), g); }
  if (r.name === 'mine') { const p = S.playlists.find(x => x.id === r.id); return p ? album({ kind: 'Плейлист', title: p.name, tracks: p.tracks, art: p.tracks[0]?.artBig, mine: p, empty: 'Найдите песню и выберите «Добавить в плейлист» в её меню.' }) : go({ name: 'home' }); }
  if (r.name === 'coll') return load('', () => api.playlist(r.coll.source, r.coll.id), t => album({ kind: r.coll.album ? 'Альбом' : 'Плейлист', title: r.coll.title, owner: r.coll.owner, about: r.coll.description, art: r.coll.art, tracks: t, coll: r.coll, empty: 'В этом плейлисте нет доступных песен.' }));
  if (r.name === 'artist') return load('', () => api.artist(r.source, r.id, r.artist.name), t => album({ kind: 'Исполнитель', title: r.artist.name, art: r.artist.avatar, round: true, tracks: t, empty: 'У исполнителя нет доступных песен.' }));
  if (r.name === 'settings') return settings();
}
function history() {
  const out = [el('h1', '', 'История')]; if (!S.history.length) return put(...out, message('Вы ещё ничего не слушали', 'Включите любую песню, и она появится здесь.'));
  const all = uniq(S.history), day = d => { const n = new Date(), y = new Date(n - 864e5); return d.toDateString() === n.toDateString() ? 'Сегодня' : d.toDateString() === y.toDateString() ? 'Вчера' : d.toLocaleDateString('ru', { day: 'numeric', month: 'long', year: d.getFullYear() === n.getFullYear() ? undefined : 'numeric' }); };
  out.push(el('button', 'btn', 'Очистить историю', async () => { if (await ask('Очистить историю?', 'Список прослушанных песен будет удалён. Плейлисты и любимые останутся.', null, 'Очистить')) { S.history = []; save(); drawNav(); draw(); } }));
  let last = ''; all.forEach((t, i) => { const d = day(new Date(t.at)); if (d !== last) { last = d; out.push(el('h3', '', d)); } out.push(row(t, i, all)); }); put(...out);
}
function card(c) {
  const b = el('button', 'card', null, () => go({ name: 'coll', id: c.source + c.id, coll: c }));
  b.append(pic(el('div', 'pic'), c.art, 'list'), named('cardT', c.source, c.title), el('small', '', `${c.album ? 'Альбом' : 'Плейлист'} · ${c.owner}`)); b.title = c.title; return b;
}

/* ---------- страница альбома ---------- */
function tone(url, node) {
  node.forEach(n => n.style.setProperty('--tone', 'var(--accent)')); if (!url) return;
  const i = new Image(); i.crossOrigin = 'anonymous';
  i.onload = () => { try { const c = document.createElement('canvas'); c.width = c.height = 12; const x = c.getContext('2d'); x.drawImage(i, 0, 0, 12, 12); const d = x.getImageData(0, 0, 12, 12).data; let a = [0, 0, 0], w = 0; for (let k = 0; k < d.length; k += 4) { const s = Math.max(d[k], d[k + 1], d[k + 2]) - Math.min(d[k], d[k + 1], d[k + 2]) + 6; w += s; for (let j = 0; j < 3; j++) a[j] += d[k + j] * s; } node.forEach(n => n.style.setProperty('--tone', `rgb(${a.map(v => Math.round(v / w))})`)); } catch {} };
  i.src = url;
}
function album(a) {
  const hero = el('div', 'hero'), info = el('div'), acts = el('div', 'acts');
  const total = a.tracks.reduce((s, t) => s + t.duration, 0);
  info.append(el('span', '', a.kind), el('h1', '', a.title)); if (a.about) info.append(el('p', '', a.about));
  info.append(el('p', '', [a.owner, songs(a.tracks.length), a.tracks.length && long(total)].filter(Boolean).join(' · ')));
  hero.append(pic(el('div', 'pic' + (a.round ? ' round' : '')), a.art, a.icon || (a.round ? 'user' : 'list')), info);
  const pb = el('button', 'bigPlay', null, () => a.tracks.some(t => same(t, track)) ? toggle() : playFrom(a.tracks, 0)); pb.disabled = !a.tracks.length; pb.id = 'albumPlay'; pb.dataset.in = JSON.stringify(a.tracks.map(t => t.source + t.id)); acts.append(pb);
  if (a.coll) acts.append(el('button', 'btn', 'Сохранить себе', () => { S.playlists.unshift({ id: crypto.randomUUID(), name: a.coll.title, tracks: a.tracks.slice() }); save(); drawNav(); toast('Плейлист сохранён'); }));
  if (a.mine) { const m = el('button', 'icon', null, e => { const r = e.currentTarget.getBoundingClientRect(); plMenu(a.mine, r.left, r.bottom + 4); }); m.append(svg('more')); m.title = 'Действия с плейлистом'; m.setAttribute('aria-label', m.title); acts.append(m); }
  tone(a.art, [hero, acts]);
  put(hero, acts, ...(a.tracks.length ? table(a.tracks, a.mine) : [message('Здесь пока пусто', a.empty)])); syncPlay();
}
function table(list, mine) {
  const h = el('div', 'tr th'); h.append(el('span', '', '№'), el('span'), el('span', '', 'Название'), el('span', 'tg', 'Стиль'), el('span'), el('span', 'td', 'Время'), el('span')); h.firstChild.style.textAlign = 'center';
  return [h, ...list.map((t, i) => row(t, i, list, mine))];
}
function row(t, i, list, mine) {
  const r = el('div', 'tr'); r.dataset.key = t.source + t.id; if (same(t, track)) r.classList.add('on');
  const play = () => same(t, track) ? toggle() : playFrom(list, i);
  const n = el('button', 'num', null, play); n.append(el('i', '', i + 1), svg('play')); n.setAttribute('aria-label', `Играть: ${t.title}`);
  const names = el('div'); names.style.minWidth = 0; names.append(named('tt', t.source, t.title), el('button', 'ta', t.artist.name, () => openArtist(t)));
  const like = el('button', 'icon', null, () => toggleLike(t)); like.dataset.like = r.dataset.key; paintLike(like, t);
  const more = el('button', 'icon', null, e => { const b = e.currentTarget.getBoundingClientRect(); trackMenu(t, b.right - 210, b.bottom, mine); }); more.append(svg('more')); more.title = 'Ещё'; more.setAttribute('aria-label', 'Ещё');
  r.append(n, pic(el('span', 'pic'), t.art), names, el('span', 'tg', t.genre), like, el('span', 'td', fmt(t.duration)), more);
  if (api.mobile) r.onclick = e => { if (!e.target.closest('button')) play(); };
  r.ondblclick = e => { if (!e.target.closest('button')) playFrom(list, i); }; r.oncontextmenu = e => { e.preventDefault(); trackMenu(t, e.clientX, e.clientY, mine); };
  return r;
}
const openArtist = t => t.source === 'archive' ? go({ name: 'search', id: t.artist.name }) : go({ name: 'artist', id: t.artist.id, source: t.source, artist: t.artist });

/* ---------- меню и плейлисты ---------- */
function menu(x, y, items) {
  const m = $('menu'); m.replaceChildren(...items.map(i => { if (!i) return el('hr'); const b = el('button', '', i[0], () => { m.hidden = true; i[1](); }); b.setAttribute('role', 'menuitem'); return b; }));
  m.hidden = false; const r = m.getBoundingClientRect(); m.style.left = Math.max(8, Math.min(x, innerWidth - r.width - 8)) + 'px'; m.style.top = Math.max(8, Math.min(y, innerHeight - r.height - 8)) + 'px'; m.querySelector('button').focus();
}
function trackMenu(t, x, y, mine) {
  const add = p => { if (p.tracks.some(z => same(z, t))) return toast('Эта песня уже есть в плейлисте'); p.tracks.push(t); save(); drawNav(); toast(`Добавлено в «${p.name}»`); };
  menu(x, y, [
    ['Играть следующей', () => { if (!track) return playFrom([t], 0); queue.splice(qi + 1, 0, t); api.setQueue?.(queue, qi, repeat); $('next').disabled = false; toast('Песня сыграет следующей'); }], null,
    ['Добавить в плейлист…', () => menu(x, y, [['Новый плейлист', async () => { const p = await createPl(false); if (p) add(p); }], ...(S.playlists.length ? [null] : []), ...S.playlists.map(p => [p.name, () => add(p)])])],
    ...(mine ? [['Убрать из плейлиста', () => { mine.tracks = mine.tracks.filter(z => !same(z, t)); save(); drawNav(); draw(); }]] : []),
    null, ['Открыть исполнителя', () => openArtist(t)], ...(t.link ? [[`Открыть в ${SRC[t.source]}`, () => api.open(t.link)]] : []), ...(t.canDownload ? [['Скачать', () => download(t)]] : [])
  ]);
}
function plMenu(p, x, y) {
  menu(x, y, [['Переименовать', async () => { const n = await ask('Переименовать плейлист', '', p.name, 'Сохранить'); if (n) { p.name = n; save(); drawNav(); if (route.id === p.id) draw(); } }],
  ['Удалить', async () => { if (await ask('Удалить плейлист?', `«${p.name}» исчезнет без возможности восстановления.`, null, 'Удалить')) { S.playlists = S.playlists.filter(z => z !== p); save(); if (route.id === p.id) go({ name: 'home' }); else drawNav(); } }]]);
}
function ask(title, text, value, ok) {
  return new Promise(res => {
    const d = $('dlg'), i = $('dlgI'); $('dlgT').textContent = title; $('dlgP').textContent = text; $('dlgP').hidden = !text; i.hidden = value === null; i.value = value || ''; $('dlgOk').textContent = ok; d.returnValue = '';
    $('dlgNo').onclick = () => d.close('no'); d.onclose = () => res(d.returnValue === 'ok' ? (value === null ? true : i.value.trim() || null) : null); d.showModal(); if (value !== null) i.select();
  });
}
async function createPl(open = true) { const n = await ask('Новый плейлист', '', 'Мой плейлист', 'Создать'); if (!n) return null; const p = { id: crypto.randomUUID(), name: n, tracks: [] }; S.playlists.push(p); save(); open ? go({ name: 'mine', id: p.id }) : drawNav(); return p; }
function paintLike(b, t) { const on = isLiked(t); b.replaceChildren(svg(on ? 'heartF' : 'heart')); b.classList.toggle('on', on); b.title = on ? 'Убрать из любимых' : 'Добавить в любимые'; b.setAttribute('aria-label', b.title); }
function toggleLike(t) {
  if (!t) return; if (isLiked(t)) S.liked = S.liked.filter(x => !same(x, t)); else S.liked.unshift(t); save(); setTimeout(() => { if (same(t, track)) pop($('like').firstChild, .4); });
  document.querySelectorAll('[data-like]').forEach(b => { if (b.dataset.like === t.source + t.id) paintLike(b, t); }); if (same(t, track)) paintLike($('like'), t); if (route.name === 'liked') draw();
}

/* ---------- плеер ---------- */
/* Звук проходит через анализатор: он ловит удары баса, под них растёт обложка. */
let V = .8, muted = false, ctx = null, gain = null, an = null, buf = null, base = 0, hit = 0, pulse = 0, beatAt = 0, low = null;
if (!api.mobile) audio.crossOrigin = 'anonymous';
function graph() {
  if (api.mobile) return; // на телефоне Web Audio засыпает вместе с экраном
  if (!ctx) { ctx = new AudioContext(); low = ctx.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 140; an = ctx.createAnalyser(); an.fftSize = 1024; buf = new Float32Array(1024); gain = ctx.createGain(); gain.gain.value = muted ? 0 : V; low.connect(an); gain.connect(ctx.destination); }
  if (!audio.node) { const s = ctx.createMediaElementSource(audio); audio.node = s; audio.fade = ctx.createGain(); s.connect(audio.fade); audio.fade.connect(gain); s.connect(low); }
  if (ctx.state !== 'running') ctx.resume();
}
function beat(ms) {
  const dt = Math.min(100, ms - beatAt); beatAt = ms; pulse *= Math.exp(-dt / 170); let k = 0;
  if (track && !paused() && !calm.matches) {
    if (E === 'audio' && an) { an.getFloatTimeDomainData(buf); let e = 0; for (const x of buf) e += x * x; e = Math.sqrt(e / buf.length); if (e > .012 && e > base * 1.25 && ms - hit > 230) { hit = ms; pulse = 1; } moodBeat(dt, hit === ms); base += (e - base) * Math.min(1, dt / 450); k = pulse; }
    else if (E === 'audio' && api.beatAlive?.()) k = pulse;
    else if (E !== 'audio' || api.mobile) k = .3 + .3 * Math.sin(now() * Math.PI);
  }
  const c = (1 + k * .12).toFixed(4); if (c !== beat.c) { beat.c = c; $('cvPic').style.transform = `scale(${c})`; $('cvBack').style.opacity = .55 + k * .45; $('bPic').style.transform = `scale(${(1 + k * .07).toFixed(4)})`; }
}

/* Плавный переход: следующая песня грузится заранее, вступает за fade секунд до конца и нарастает, пока текущая затихает.
   Два звуковых элемента меняются местами. На iPhone то же самое делает системный плеер. */
const HAND = ['onplay', 'onpause', 'onplaying', 'ontimeupdate', 'onseeked', 'onended', 'onerror'];
let spare = null, pre = null, tail = null;
const fadeLen = () => S.settings.fade ?? 15;
function stopEl(e, h) { e.pause(); h?.destroy(); if (e.getAttribute('src')) { e.removeAttribute('src'); e.load(); } }
function level(e, v) { if (e.fade) { e.fade.gain.cancelScheduledValues(0); e.fade.gain.value = v; } }
function cutMix() {
  if (tail) { clearTimeout(tail.end); stopEl(tail.el, tail.hls); tail = null; } if (pre) { const p = pre; pre = null; stopEl(p.el, p.hls); } level(audio, 1); settle();
}
async function preload(t) {
  spare ||= Object.assign(new Audio(), { crossOrigin: 'anonymous', preload: 'auto' }); const p = pre = { t, el: spare, hls: null, bad: false };
  p.el.onerror = () => { if (p.el.getAttribute('src')) p.bad = true; };
  try {
    const s = await api.stream(t); if (pre !== p) return;
    if (s.type === 'hls') { p.hls = new Hls({ maxBufferLength: 60 }); p.hls.on(Hls.Events.ERROR, (e, d) => { if (!d.fatal) return; if (pre === p) p.bad = true; else if (hls === p.hls) failed('Поток прервался'); }); p.hls.loadSource(s.url); p.hls.attachMedia(p.el); }
    else if (['youtube', 'spotify'].includes(s.type)) p.bad = true; else p.el.src = s.url;
  } catch { p.bad = true; }
}
function watchEnd() {
  if (api.mobile || E !== 'audio' || tail || repeat || switching || broken || audio.paused || !fadeLen()) return;
  const t = queue[qi + 1], total = audio.duration; if (!t || ['youtube', 'spotify'].includes(t.source) || !Number.isFinite(total) || total < 20) return;
  const len = Math.min(fadeLen(), total / 3, t.duration ? t.duration / 3 : 1e9), left = total - audio.currentTime; if (left < 1.5 || left > len + 12) return;
  if (pre && !same(pre.t, t)) cutMix(); if (!pre) preload(t); if (left > len || pre.bad || pre.el.readyState < 3) return;
  const p = pre, old = audio; pre = null; spare = old; tail = { el: old, hls }; const mine = tail;
  for (const h of HAND) { p.el[h] = old[h]; old[h] = null; } old.onended = () => { if (tail === mine) cutMix(); };
  audio = p.el; hls = p.hls; graph(); level(audio, 0); old.node.disconnect(low);
  try { audio.node.disconnect(low); } catch {} audio.node.connect(low);
  audio.addEventListener('playing', () => {
    if (tail !== mine) return; const d = Math.max(.6, Math.min(old.duration - old.currentTime || len, len)), n = 64, at = ctx.currentTime, curve = f => Float32Array.from({ length: n }, (_, i) => f(i / (n - 1) * Math.PI / 2));
    audio.fade.gain.setValueCurveAtTime(curve(Math.sin), at, d); old.fade.gain.setValueCurveAtTime(curve(Math.cos), at, d); mine.end = setTimeout(() => { if (tail === mine) cutMix(); }, d * 1000 + 150);
  }, { once: true });
  mixMs = Math.min(left, len) * 1000; adopt(qi + 1); switching = true; audio.play().catch(e => { if (e.name !== 'AbortError') failed(e.message); });
}

/* Три способа воспроизведения: обычный звук, видимый плеер YouTube и приложение Spotify. */
let E = 'audio', ext = { paused: true, t: 0, d: 0, at: 0 }, yt = null, ytReady = false, ytQueue = [], spAt = 0, ended = 0, broken = false;
const paused = () => E === 'audio' ? audio.paused : ext.paused;
const now = () => E === 'audio' ? audio.currentTime : ext.paused ? ext.t : Math.min(ext.d || 1e9, ext.t + (performance.now() - ext.at) / 1000);
const report = o => { const was = ext.paused; Object.assign(ext, o, { at: performance.now() }); if (ext.paused !== was) syncPlay(); };
const ytHost = () => api.ytOrigin || 'http://' + '127.0.0.1:' + port;
function ytSend(m) { if (api.ytSend) return api.ytSend(m, $('video'), onYt); if (!yt) { yt = el('iframe'); yt.title = 'Плеер YouTube'; yt.allow = 'autoplay; encrypted-media; fullscreen'; yt.src = ytHost() + (api.ytPage || '/player'); yt.onload = () => { ytReady = true; ytQueue.splice(0).forEach(ytSend); }; $('video').append(yt); } ytReady ? yt.contentWindow.postMessage(m, ytHost()) : ytQueue.push(m); }
const YTERR = { 100: 'видео удалено или скрыто', 101: 'владелец запретил показ вне YouTube', 150: 'владелец запретил показ вне YouTube', 153: 'YouTube не опознал приложение (ошибка 153)', net: 'нет связи с YouTube' };
addEventListener('message', e => { if (yt && e.source === yt.contentWindow && e.origin === ytHost()) onYt(e.data); });
function onYt(m) {
  if (E !== 'youtube') return; if (m.id !== track?.id && m.code !== 'net') return;
  if (m.ev === 'time') { if (m.s === 1) { fails = 0; logPlay(); if (switching) { switching = false; syncPlay(); } } report({ t: m.t, d: m.d, paused: m.s !== 1 && m.s !== 3 }); } else if (m.ev === 'end') { report({ paused: true }); onEnded(); } else if (m.ev === 'error') failed(YTERR[m.code] || `ошибка YouTube ${m.code}`);
}
const sp = (cmd, v) => { spAt = Date.now(); return api.spotify(cmd, v).catch(e => toast(e.message)); };
setInterval(async () => {
  if (E !== 'spotify' || broken || document.hidden && ext.paused) return; const id = playId, at = Date.now(); if (at - spAt < 2000) return;
  let s; try { s = await api.spotify('state'); } catch { return; } if (!s || id !== playId || E !== 'spotify' || spAt > at) return;
  if (s.paused && !ext.paused && now() > ext.d - 4) { report({ paused: true }); return finish(); } report(s);
}, 3000);
function finish() { if (ended !== playId) { ended = playId; onEnded(); } }
function resume() { switching = false; if (E === 'audio') graph(); if (E === 'audio') return audio.play().catch(e => failed(e.message)); report({ t: now(), paused: false }); E === 'youtube' ? ytSend({ cmd: 'play' }) : sp('resume'); }
function halt() { switching = false; cutMix(); if (E === 'audio') return audio.pause(); report({ t: now(), paused: true }); E === 'youtube' ? ytSend({ cmd: 'pause' }) : sp('pause'); }
function seekTo(v) { cutMix(); if (E === 'audio') { audio.currentTime = v; return; } report({ t: v }); E === 'youtube' ? ytSend({ cmd: 'seek', v }) : sp('seek', v); tick(); }
function playFrom(list, i) { queue = list.slice(); fails = 0; start(i); }
async function start(i) {
  if (i < 0 || i >= queue.length) return;
  if (E === 'youtube') ytSend({ cmd: 'stop' }); if (E === 'spotify' && !ext.paused && queue[i].source !== 'spotify') sp('pause');
  qi = i; track = queue[i]; const t = track, id = ++playId; broken = false; switching = true; E = ['youtube', 'spotify'].includes(t.source) ? t.source : 'audio'; ext = { paused: true, t: 0, d: t.duration, at: 0 };
  cutMix(); audio.pause(); hls?.destroy(); hls = null; audio.removeAttribute('src'); setTime(0, t.duration); showTrack(); loadLyrics(t);
  api.setQueue?.(queue, qi, repeat);
  try {
    const s = await api.stream(t); if (id !== playId) return;
    if (s.type === 'youtube') { ytSend({ cmd: 'vol', v: muted ? 0 : V * 100 }); ytSend({ cmd: 'load', id: s.id }); return; }
    if (s.type === 'spotify') { switching = false; spAt = Date.now(); fails = 0; report({ t: 0, paused: false }); logPlay(); return; }
    if (s.type === 'hls') {
      if (!Hls.isSupported()) throw new Error('Формат этой песни не поддерживается');
      hls = new Hls({ maxBufferLength: 60 }); hls.on(Hls.Events.ERROR, (e, d) => { if (d.fatal && id === playId) failed('Поток прервался'); }); hls.loadSource(s.url); hls.attachMedia(audio);
    } else audio.src = s.url;
    graph(); await audio.play();
  } catch (e) { if (id === playId && e.name !== 'AbortError') failed(e.message); }
}
// iPhone сам переключает песни при погашенном экране, страница только догоняет.
function adopt(i) { if (!queue[i] || i === qi && E === 'audio') return; if (E === 'youtube') ytSend({ cmd: 'stop' }); qi = i; track = queue[i]; playId++; broken = switching = false; fails = 0; E = 'audio'; setTime(0, track.duration); showTrack(); loadLyrics(track); }
function failed(m) {
  switching = false;
  if (!track) return; cutMix(); const t = track; playId++; broken = true; ext.paused = true; toast(`«${t.title}» не играет: ${/no supported source|failed to load/i.test(m) ? 'источник не отдал звук' : m}`);
  if (++fails < 3 && qi < queue.length - 1) { const id = playId; setTimeout(() => { if (id === playId) start(qi + 1); }, 1500); } syncPlay();
}
function toggle() { if (!track) return; if (broken || E === 'audio' && (!audio.currentSrc && !hls || audio.error)) return start(qi); paused() ? resume() : halt(); }
function prev() { if (now() > 3 || qi <= 0) seekTo(0); else start(qi - 1); }
function next() { if (qi < queue.length - 1) start(qi + 1); }
function showTrack() {
  const t = track; for (const n of ['bPic', 'cvPic', 'cvBack']) cover($(n), t.artBig || t.art); if (showTrack.k !== t.source + t.id) { showTrack.k = t.source + t.id; for (const n of ['npTitle', 'npArtist', 'bTitle', 'bArtist']) rise($(n), mixMs ? 16 : 10, mixMs ? 1600 : 340); } $('bTitle').textContent = t.title; $('bSrc').replaceChildren(badge(t.source)); $('npSrc').replaceChildren(badge(t.source)); $('npTitle').textContent = $('npTitle').title = t.title; $('npArtist').textContent = t.artist.name; $('bArtist').textContent = t.artist.name;
  $('artist').hidden = false; $('artistName').textContent = t.artist.name; pic($('artistPic'), t.artist.avatar, 'user'); $('artist').title = `Открыть: ${t.artist.name}`;
  $('srcLink').hidden = !t.link; $('srcLink').textContent = `Открыть в ${SRC[t.source]}`; paintLike($('like'), t);
  for (const b of ['like', 'play', 'prev', 'seek', 'download']) $(b).disabled = false; $('next').disabled = qi >= queue.length - 1;
  $('download').classList.toggle('off', !t.canDownload); $('download').title = t.canDownload ? 'Скачать песню' : noDown(t);
  document.querySelectorAll('.tr[data-key]').forEach(r => r.classList.toggle('on', r.dataset.key === t.source + t.id)); document.title = `${t.title} · ${t.artist.name}`; showLyrics(); syncPlay(); mixMs = 0;
  navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: t.artist.name, artwork: t.artBig ? [{ src: t.artBig }] : [] });
}
let switching = false;
function syncPlay() {
  if (track) api.now?.(track.title, track.artist.name, switching || !paused(), now(), length());
  const on = !!track && !paused(); const b = $('play'); if (b.on !== on) { b.on = on; b.replaceChildren(svg(on ? 'pause' : 'play')); pop(b.firstChild); } b.title = on ? 'Пауза' : 'Играть'; b.setAttribute('aria-label', b.title);
  const a = $('albumPlay'); if (a) { const here = on && JSON.parse(a.dataset.in).includes(track.source + track.id); a.replaceChildren(svg(here ? 'pause' : 'play')); a.title = here ? 'Пауза' : 'Играть'; a.setAttribute('aria-label', a.title); }
}
const noDown = t => ['youtube', 'spotify'].includes(t.source) ? `${SRC[t.source]} не разрешает скачивать песни` : 'Автор не разрешил скачивать эту песню';
const length = () => E !== 'audio' ? ext.d || track?.duration || 0 : Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : track?.duration || 0;
const fill = r => r.style.setProperty('--p', (r.value - r.min) / (r.max - r.min) * 100 + '%');
function setTime(c, d) { $('cur').textContent = fmt(c); $('dur').textContent = fmt(d); $('seek').value = d ? c / d * 1000 : 0; $('seek').setAttribute('aria-valuetext', fmt(c)); fill($('seek')); }
let busy = false; async function download(t) {
  if (!t) return; if (!t.canDownload) return toast(noDown(t)); if (busy) return toast('Дождитесь окончания текущей загрузки');
  busy = true; toast('Скачиваю песню…'); try { const f = await api.download(t); if (f) toast(api.ios ? 'Сохранено: «Файлы» → На iPhone → spotiFAZ' : api.mobile ? `Скачивается в ${f}` : `Сохранено: ${f}`); else $('toast').hidden = true; } catch (e) { toast(e.message); } busy = false;
}

/* ---------- текст песни ---------- */
function showLyrics() { const v = track?.source === 'youtube', on = S.settings.lyrics, open = !!track && (on || v); /* при закрытии содержимое остаётся, пока панель уезжает */ if (open) { $('video').hidden = !v; $('cover').hidden = v; $('lyBody').hidden = $('lyClose').hidden = !on; $('kara').hidden = !on || !lyData; $('lyTools').hidden = !on || !$('lyTools').childElementCount; $('lyTitle').textContent = on ? 'Сейчас играет' : 'Видео'; } $('lyrics').hidden = !open; $('banner').hidden = api.mobile ? !!track && on : !$('lyrics').hidden; document.body.classList.toggle('full', !!track && on); $('lyBtn').classList.toggle('on', on); $('lyBtn').title = on ? 'Скрыть текст песни' : 'Показать текст песни'; $('lyBtn').setAttribute('aria-pressed', on); if (!$('lyrics').hidden) { lyNow = -2; tick(); } }
const lyKey = t => t.source + t.id;
let lyData = null, lyEls = [], lyOff = 0, lyLen = 0;
/* Текст без меток: раскладываем строки по песне по их длине. Клик по строке закрепляет её время, остальные подстраиваются. */
function guessTimes(lines, d, pins) {
  const w = lines.map(l => l.text ? l.text.length + 8 : 6), n = lines.length, p = [...pins].sort((a, b) => a[0] - b[0]);
  if (!p.length || p[0][0] > 0) p.unshift([0, Math.min(12, d * .06, p.length ? p[0][1] * .5 : 1e9)]); if (p.at(-1)[1] < d * .95) p.push([n, d * .95]); else p.push([n, p.at(-1)[1] + 5]);
  const out = []; for (let k = 0; k < p.length - 1; k++) { const [i, x] = p[k], [j, y] = p[k + 1]; let sum = 0; for (let q = i; q < j; q++) sum += w[q]; let c = 0; for (let q = i; q < j; q++) { out[q] = { text: lines[q].text, t: x + (y - x) * c / sum }; c += w[q]; } } return out;
}
/* Караоке: под словом, которое поётся сейчас, едет цветная плашка. Все цвета и координаты задаются напрямую. */
let bar = null, bx = null, barAt = 0;
function words(e, text) { e.setAttribute('aria-label', text); e.words = []; let n = 0; text.split(/(\s+)/).forEach(w => { if (!w.trim()) return e.append(w); const s = el('span', 'w', w); s.setAttribute('aria-hidden', 'true'); n += w.length; e.words.push({ s, end: n }); e.append(s); }); e.total = n; }
function paint(e, k) { if (!e?.words || e.k === k) return; e.k = k; e.words.forEach(({ s }, i) => { s.style.color = k < 0 ? '' : i === k ? 'var(--onAccent)' : i < k ? 'var(--accent)' : 'var(--text)'; }); }
function moveBar(ms) {
  const dt = Math.min(100, ms - barAt); barAt = ms; if (!bar) return; const e = lyEls[lyNow];
  if (!e?.words?.length || !(e.k >= 0) || !bar.isConnected) { bar.style.opacity = 0; bx = null; return; }
  const b = $('lyBody'), o = b.getBoundingClientRect(), r = e.words[e.k].s.getBoundingClientRect(), to = [r.left - o.left - 6, r.top - o.top + b.scrollTop - 1, r.width + 12, r.height + 2], f = calm.matches || !bx ? 1 : 1 - Math.exp(-dt / 65);
  bx = bx ? bx.map((v, i) => v + (to[i] - v) * f) : to; bar.style.opacity = 1; bar.style.transform = `translate(${bx[0].toFixed(1)}px,${bx[1].toFixed(1)}px)`; bar.style.width = bx[2].toFixed(1) + 'px'; bar.style.height = bx[3].toFixed(1) + 'px';
}
function syncOf() { return S.sync[lyKey(lyData.t)] ||= {}; }
function retime() { lyLen = length(); ly = lyData.kind === 'synced' ? lyData.lines : guessTimes(lyData.lines, lyLen || lyData.t.duration || 200, S.sync[lyKey(lyData.t)]?.pins || []); lyOff = lyData.kind === 'synced' ? S.sync[lyKey(lyData.t)]?.off || 0 : 0; }
function pin(i) {
  const s = syncOf(), t = now(); if (lyData.kind === 'synced') s.off = Math.round((t - lyData.lines[i].t) * 10) / 10; else s.pins = [...(s.pins || []).filter(([j, x]) => j !== i && (j < i ? x < t - .3 : x > t + .3)), [i, t]];
  save(); retime(); lyScroll = 0; lyNow = -2; tick(); drawTools(true); toast('Строка подстроена под песню');
}
function shift(v) { const s = syncOf(); if (lyData.kind === 'synced') s.off = Math.round(((s.off || 0) + v) * 10) / 10; else { retime(); const i = Math.max(0, lyNow); s.pins = s.pins?.length ? s.pins.map(([j, x]) => [j, Math.max(0, x + v)]) : [[i, Math.max(0, ly[i].t + v)]]; } save(); retime(); lyScroll = 0; lyNow = -2; tick(); drawTools(true); }
/* Кнопки сдвига стоят над текстом и не прокручиваются вместе с ним. */
function drawTools(show) {
  const f = $('lyTools'); f.replaceChildren(); f.hidden = !show; if (!show) return;
  f.append(el('button', 'btn', 'Позже', () => shift(.5)), el('button', 'btn', 'Раньше', () => shift(-.5)));
  if (S.sync[lyKey(lyData.t)]) f.append(el('button', 'link', 'Сбросить', () => { delete S.sync[lyKey(lyData.t)]; save(); drawLyrics(); }));
}
function drawLyrics() {
  if (!lyData) return; const on = S.settings.karaoke, b = $('lyBody'), timed = lyData.kind === 'synced', soft = !timed || lyData.loose; ly = null; lyNow = -1; lyEls = []; b.classList.toggle('kar', on);
  $('kara').hidden = false; $('kara').classList.toggle('on', on); $('kara').setAttribute('aria-pressed', on);
  const other = el('button', 'link', 'Не тот текст? Найти другой', () => lyFind(lyData.t, lyData.guess));
  if (!timed && !on) { drawTools(false); b.replaceChildren(el('p', 'note', 'У этого текста нет меток времени. Нажмите «Караоке», и он пойдёт за песней.'), ...lyData.lines.map(l => el('div', 'ln plain', l.text)), other); return; }
  retime(); lyEls = ly.map((l, i) => { const e = el('button', 'ln', null, () => { if (soft) return pin(i); seekTo(l.t + lyOff); lyScroll = 0; }); if (on) words(e, l.text || '♪'); else e.append(el('span', '', l.text || '♪')); return e; });
  const top = []; if (soft) top.push(el('p', 'note', timed ? 'Метки от другой версии песни. Если текст спешит или отстаёт, нажмите на строку, которая поётся сейчас.' : 'Время строк примерное. Нажмите на строку, которая поётся сейчас, и текст подстроится.'));
  drawTools(on || soft);
  bar = null; bx = null; if (on) { bar = el('div', 'bar'); bar.style.cssText = 'position:absolute;left:0;top:0;z-index:0;border-radius:7px;background:var(--accent);opacity:0;pointer-events:none'; top.push(bar); }
  b.replaceChildren(...top, ...lyEls, other); move(b, { opacity: 0 }, 350); lyScroll = 0; lyNow = -2; tick();
}
async function loadLyrics(t) {
  moodFor(t);
  const id = playId; ly = null; lyData = null; lyEls = []; drawTools(false); $('kara').hidden = true; $('lyBody').classList.remove('kar'); lyNow = -1; $('lyBody').replaceChildren(el('p', 'note', 'Ищу текст…')); $('lyBody').scrollTop = 0;
  let r; try { r = await api.lyrics(t, S.lyrics[lyKey(t)]); } catch (e) { r = { kind: 'error', text: e.message }; }
  if (id !== playId && !same(t, track)) return; moodFor(t, { text: (r.lines || []).map(l => l.text).join(' ') }); const b = $('lyBody'), guess = r.guess || `${t.artist.name} ${t.title}`;
  if ((r.kind === 'synced' || r.kind === 'plain') && r.lines.some(l => l.text)) { lyData = { ...r, t, guess }; drawLyrics(); }
  else if (r.kind === 'error') b.replaceChildren(el('p', 'note', `Не удалось загрузить текст. ${r.text}`), el('button', 'btn', 'Повторить', () => loadLyrics(t)));
  else lyFind(t, guess, r.kind === 'instrumental' ? 'Это инструментальная композиция, слов нет.' : 'Автоматически текст не нашёлся. Попробуйте другое название или вставьте свой текст.');
}
function lyFind(t, guess, note) {
  ly = null; lyData = null; drawTools(false); $('kara').hidden = true; $('lyBody').classList.remove('kar'); const b = $('lyBody'), f = el('form', 'lyForm'), i = el('input'), go = el('button', 'btn primary', 'Найти'), res = el('div'); i.type = 'text'; i.value = guess; i.setAttribute('aria-label', 'Исполнитель и название'); go.type = 'submit'; f.append(i, go);
  const use = text => { S.lyrics[lyKey(t)] = text; save(); if (same(t, track)) loadLyrics(t); };
  f.onsubmit = async e => { e.preventDefault(); const q = i.value.trim(); if (!q) return; res.replaceChildren(el('p', 'note', 'Ищу…'));
    try { const l = await api.findLyrics(q); res.replaceChildren(...(l.length ? l.map(x => { const c = el('button', 'lyHit', null, () => use(x.text)); c.append(el('b', '', x.title), el('small', '', `${x.artist} · ${fmt(x.duration)} · ${x.synced ? 'идёт в такт' : 'без времени'}`)); return c; }) : [el('p', 'note', 'Ничего не нашлось.')])); } catch (x) { res.replaceChildren(el('p', 'note', x.message)); } };
  const own = el('button', 'link', 'Вставить свой текст', () => { const a = el('textarea'); a.rows = 9; a.placeholder = 'Обычный текст или формат LRC: [00:12.50] строка'; a.setAttribute('aria-label', 'Текст песни'); own.replaceWith(a, el('button', 'btn', 'Сохранить текст', () => a.value.trim() && use(a.value))); a.focus(); });
  const out = [el('p', 'note', note || 'Введите исполнителя и название.'), f, res, own]; if (S.lyrics[lyKey(t)]) out.push(el('button', 'link', 'Вернуть автоматический поиск', () => { delete S.lyrics[lyKey(t)]; save(); loadLyrics(t); })); b.replaceChildren(...out); b.scrollTop = 0;
}
function tick() {
  if (!ly || $('lyrics').hidden || $('lyBody').hidden) return; if (lyData.kind !== 'synced' && Math.abs(length() - lyLen) > 2) { retime(); lyNow = -2; }
  const c = now() + .15 - lyOff; let lo = 0, hi = ly.length; while (lo < hi) { const m = lo + hi >> 1; ly[m].t <= c ? lo = m + 1 : hi = m; } const n = lo - 1, b = $('lyBody');
  if (n >= 0 && S.settings.karaoke) { const gap = (ly[n + 1]?.t ?? ly[n].t + 6) - ly[n].t, sing = Math.max(.4, Math.min(gap * .95, Math.max(1.4, ly[n].text.length * .13))); const e = lyEls[n]; if (e.words) { const x = (c - ly[n].t) / sing * e.total, k = e.words.findIndex(w => x < w.end); paint(e, k < 0 ? e.words.length - 1 : k); } }
  if (n === lyNow) return; lyNow = n; lyEls.forEach((e, i) => { if (i !== n) paint(e, -1); e.classList.toggle('now', i === n); e.classList.toggle('past', i < n); }); if (n < 0) return;
  if (Date.now() > lyScroll) b.scrollTo({ top: lyEls[n].offsetTop - b.clientHeight * .35, behavior: calm.matches ? 'auto' : 'smooth' });
}
let uiAt = 0; (function loop(ms) { beat(ms); moveBar(ms); if (track && !paused()) { tick(); if (E !== 'audio' && ms - uiAt > 250) { uiAt = ms; if (!seeking) setTime(now(), length()); if (E === 'spotify' && ext.d && now() >= ext.d - .3) { report({ t: ext.d, paused: true }); finish(); } } } requestAnimationFrame(loop); })(0);

/* ---------- настройки ---------- */
const CONNECT = {
  youtube: { about: 'Почти вся известная музыка. Бесплатно, с окошком видео.', fields: ['Ключ API'], url: 'https://console.cloud.google.com/apis/library/youtube.googleapis.com', steps: ['Откройте страницу по ссылке и войдите в Google', 'Создайте проект и нажмите «Включить» (Enable) у YouTube Data API v3', 'Откройте «Учётные данные» → «Создать» → «Ключ API»', 'Скопируйте ключ и вставьте сюда'] },
  spotify: { about: 'Нужны подписка Premium и установленное приложение Spotify: звук идёт через него.', fields: ['Client ID'], url: 'https://developer.spotify.com/dashboard', steps: ['Откройте страницу по ссылке и создайте приложение, отметьте Web API', 'В Redirect URI впишите http://127.0.0.1:43879/callback', 'Скопируйте Client ID, вставьте сюда и войдите в открывшемся браузере'] },
  soundcloud: { about: 'Большой каталог. Ключ выдают подписчикам Artist Pro.', fields: ['Client ID', 'Client Secret'], url: 'https://developers.soundcloud.com/docs/api/register-app', steps: ['Создайте приложение по ссылке', 'Скопируйте Client ID и Client Secret'] },
  jamendo: { about: 'Независимые артисты, многие песни можно скачать. Ключ бесплатный.', fields: ['Client ID'], url: 'https://devportal.jamendo.com/', steps: ['Зарегистрируйтесь по ссылке и создайте приложение', 'Скопируйте Client ID'] },
  audius: { about: 'Открытый каталог независимых артистов. Работает сразу.' }, archive: { about: 'Концерты, сетевые лейблы и старые записи. Работает сразу.' }
};
function setZoom(z) { document.documentElement.style.setProperty('--cap', 146 / z + 'px'); return api.zoom(z).catch(e => toast(e.message)); }
function sizeRow() {
  const s = el('div', 'set'), l = el('div'), c = el('div', 'chips sizes'); l.append('Размер кнопок и текста', el('small', '', '100% это размер, заданный в Windows. Здесь его можно изменить только для spotiFAZ.'));
  for (const z of [.8, .9, 1, 1.1, 1.25, 1.4]) { const on = Math.abs((S.settings.zoom || 1) - z) < .01, b = el('button', 'chip' + (on ? ' on' : ''), Math.round(z * 100) + '%', async () => { S.settings.zoom = z; save(); await setZoom(z); settings(); }); b.setAttribute('aria-pressed', on); c.append(b); }
  s.append(l, c); return s;
}
function pinRow() {
  const s = el('div', 'set'), l = el('div'), c = el('div', 'chips sizes'); l.append('Добавить на главный экран', el('small', '', 'Обложка, пауза и полоса времени. На большом ещё четыре недавние песни.'));
  c.append(el('button', 'chip', 'Большой', () => api.pin(true)), el('button', 'chip', 'Маленький', () => api.pin(false))); s.append(l, c); return s;
}
function fadeRow() {
  const s = el('div', 'set'), l = el('div'), c = el('div', 'chips sizes'); l.append('Плавный переход между песнями', el('small', '', 'Следующая песня вступает до конца текущей и постепенно становится громче. Видео YouTube и Spotify переключаются как обычно.'));
  for (const v of [0, 5, 10, 15]) { const on = fadeLen() === v, b = el('button', 'chip' + (on ? ' on' : ''), v ? `${v} с` : 'Выкл', () => { S.settings.fade = v; save(); if (!v) cutMix(); api.fade?.(v); settings(); }); b.setAttribute('aria-pressed', on); c.append(b); }
  s.append(l, c); return s;
}
/* фото на фоне: сам снимок лежит в IndexedDB, в настройках только режим и размытие */
let wallUrl = '';
async function wallIO(mode, fn) {
  const db = await new Promise((ok, no) => { const r = indexedDB.open('faz', 1); r.onupgradeneeded = () => r.result.createObjectStore('wall'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  try { return await new Promise((ok, no) => { const t = db.transaction('wall', mode), q = fn(t.objectStore('wall')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); }); } finally { db.close(); }
}
async function shrink(file) {
  const img = await createImageBitmap(file), k = Math.min(1, 2560 / Math.max(img.width, img.height));
  const c = new OffscreenCanvas(Math.round(img.width * k), Math.round(img.height * k)); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); img.close();
  return c.convertToBlob({ type: 'image/jpeg', quality: .9 });
}
function setWall(blob) { if (wallUrl) URL.revokeObjectURL(wallUrl); wallUrl = blob ? URL.createObjectURL(blob) : ''; paintWall(); }
function paintWall() {
  const mode = wallUrl ? S.settings.wallMode || 'main' : '', r = document.documentElement.classList; let w = $('wall');
  r.toggle('wall-main', mode === 'main'); r.toggle('wall-glass', mode === 'glass');
  if (!mode) return w?.remove();
  if (!w) { w = el('div'); w.id = 'wall'; w.setAttribute('aria-hidden', 'true'); w.append(el('div')); }
  const host = mode === 'main' ? $('main') : document.body; if (w.parentNode !== host) host.prepend(w);
  w.style.setProperty('--blur', (S.settings.wallBlur || 0) + 'px'); w.firstChild.style.backgroundImage = `url("${wallUrl}")`;
}
function wallRows() {
  const row = (title, note, ctl) => { const s = el('div', 'set'), l = el('div'); l.append(title, el('small', '', note)); s.append(l, ctl); return s; };
  const file = el('input'); file.type = 'file'; file.accept = 'image/*'; file.hidden = true; file.id = 'wallFile';
  file.onchange = async () => { const f = file.files[0]; if (!f) return; try { const b = await shrink(f); await wallIO('readwrite', s => s.put(b, 'photo')); setWall(b); settings(); } catch { toast('Не получилось открыть эту картинку'); } };
  const acts = el('div', 'fields'); acts.append(file, el('button', 'btn primary', wallUrl ? 'Другое фото' : 'Выбрать фото', () => file.click()));
  if (wallUrl) acts.append(el('button', 'btn', 'Убрать', async () => { await wallIO('readwrite', s => s.delete('photo')); setWall(null); settings(); }));
  const rows = [row('Фото на фоне', 'Любая картинка с этого компьютера.', acts)];
  if (!wallUrl) return rows;
  const modes = el('div', 'chips sizes');
  for (const [v, l] of [['main', 'Только главная панель'], ['glass', 'Стеклянные панели']]) { const on = (S.settings.wallMode || 'main') === v, b = el('button', 'chip' + (on ? ' on' : ''), l, () => { S.settings.wallMode = v; save(); paintWall(); settings(); }); b.setAttribute('aria-pressed', on); modes.append(b); }
  const box = el('div', 'blurBox'), i = el('input'), n = el('span'); i.type = 'range'; i.min = 0; i.max = 40; i.value = S.settings.wallBlur || 0; i.setAttribute('aria-label', 'Размытие фото');
  const show = () => { i.style.setProperty('--p', i.value / 40 * 100 + '%'); n.textContent = +i.value ? Math.round(i.value / 40 * 100) + '%' : 'Нет'; };
  i.oninput = () => { S.settings.wallBlur = +i.value; save(); show(); paintWall(); }; show(); box.append(i, n);
  rows.push(row('Где видно фото', 'Только за списком музыки или за всеми панелями, как за стеклом.', modes), row('Размытие', 'Насколько сильно размыть фото.', box));
  return rows;
}
/* частицы: по умолчанию зимой идёт снег */
const FXNAMES = [['snow', 'Снег'], ['ash', 'Пепел'], ['leaves', 'Листья'], ['rain', 'Дождь']];
const winter = () => [11, 0, 1].includes(new Date().getMonth());
const fxOn = () => S.settings.fxOn ?? winter(), fxTypes = () => S.settings.fxTypes?.length ? S.settings.fxTypes : ['snow'];
let moodNow = null, moodData = null, moodT = 0;
function paintFx() {
  if (!window.FX) return; const auto = fxOn() && S.settings.fxAuto, m = auto && moodNow;
  FX.set(!fxOn() ? [] : m ? [m.type] : fxTypes(), m ? m.mode : S.settings.fxMode || 'calm');
  const b = $('moodBtn'); if (!b) return; b.classList.toggle('on', !!auto); b.setAttribute('aria-pressed', !!auto);
  b.title = !auto ? 'Частицы под настроение песни' : m ? `Настроение: ${m.label}. Нажмите, чтобы выключить подбор` : 'Подбор по настроению включён';
}
/* Настроение уточняется по мере того, как появляются текст и темп. */
function moodFor(t, more = {}) {
  if (!window.FX || !t) return;
  if (!moodData || !same(moodData.t, t)) { moodData = { t, hits: 0, since: 0, played: 0 }; clearTimeout(moodT); moodT = setTimeout(() => decide(true), 14000); }
  Object.assign(moodData, more); decide('fast' in more);
}
function decide(final) {
  if (!moodData || !S) return; const { t, text, fast } = moodData, m = FX.mood({ title: t.title, genre: t.genre, text, fast, winter: winter() });
  if (!m.sure && !final) return; // пока не за что зацепиться, оставляем прежнее
  const changed = moodNow?.type !== m.type || moodNow?.mood !== m.mood; moodNow = m; paintFx();
  if (changed && fxOn() && S.settings.fxAuto) toast(`Настроение: ${m.label}. ${FXNAMES.find(x => x[0] === m.type)[1]} ${m.mode === 'wind' ? 'с ветром' : 'без ветра'}`);
}
/* темп: сколько ударов баса за первые 12 секунд звучания */
function moodBeat(dt, isHit) {
  const d = moodData; if (!d || d.fast != null || !track || !same(d.t, track)) return;
  d.played += dt; if (isHit) d.hits++; if (d.played > 12000) moodFor(d.t, { fast: d.hits / (d.played / 1000) > 2.05 });
}
function fxRows() {
  if (!window.FX || api.mobile) return [];
  const row = (title, note, ctl) => { const s = el('div', 'set'), l = el('div'); l.append(title, el('small', '', note)); s.append(l, ctl); return s; };
  const sw = (label, on, set) => { const i = el('input', 'sw'); i.type = 'checkbox'; i.checked = on; i.setAttribute('role', 'switch'); i.setAttribute('aria-label', label); i.onchange = () => { set(i.checked); save(); paintFx(); settings(); }; return i; };
  const rows = [el('h3', '', 'Частицы'), row('Частицы на экране', 'Зимой по умолчанию идёт снег. Клавиша F8 включает и выключает.', sw('Частицы на экране', fxOn(), v => S.settings.fxOn = v))];
  if (!fxOn()) return rows;
  const chips = (items, isOn, pickIt) => { const c = el('div', 'chips sizes'); for (const [v, l] of items) { const on = isOn(v), b = el('button', 'chip' + (on ? ' on' : ''), l, () => { pickIt(v); save(); paintFx(); settings(); }); b.setAttribute('aria-pressed', on); c.append(b); } return c; };
  rows.push(row('Что падает', S.settings.fxAuto ? 'Сейчас выбирает настроение песни.' : 'Можно выбрать сразу несколько.', chips(FXNAMES, v => fxTypes().includes(v), v => { const now = fxTypes(), next = now.includes(v) ? now.filter(x => x !== v) : [...now, v]; if (next.length) S.settings.fxTypes = next; S.settings.fxAuto = false; })),
    row('Как падает', 'Спокойно кружится или быстро несётся по ветру.', chips([['calm', 'Спокойно'], ['wind', 'С ветром']], v => (S.settings.fxMode || 'calm') === v, v => { S.settings.fxMode = v; S.settings.fxAuto = false; })),
    row('Под настроение песни', 'Угадывает по названию, тексту, жанру и темпу, поэтому иногда ошибается.', sw('Под настроение песни', !!S.settings.fxAuto, v => S.settings.fxAuto = v)));
  return rows;
}
function settings() {
  const top = $('view').scrollTop, out = [el('h1', '', 'Настройки'), el('h3', '', 'Звук'), fadeRow(), ...(api.pin ? [el('h3', '', 'Виджет'), pinRow()] : []), ...(api.mobile ? [] : [el('h3', '', 'Оформление'), ...wallRows(), sizeRow()]), ...fxRows(), el('h3', '', 'Источники музыки')];
  for (const [s, c] of Object.entries(CONNECT)) {
    if (!(s in keys)) continue;
    const box = el('div', 'set'), info = el('div'), on = keys[s]; info.append(named('srcName', s, SRC[s]), el('small', '', c.about)); box.append(info);
    if (on) {
      const acts = el('div', 'fields'), i = el('input', 'sw'); i.type = 'checkbox'; i.checked = !S.settings.off.includes(s); i.setAttribute('role', 'switch'); i.setAttribute('aria-label', `Искать в ${SRC[s]}`);
      i.onchange = () => { S.settings.off = S.settings.off.filter(x => x !== s); if (!i.checked) S.settings.off.push(s); api.save(S).catch(e => toast(e.message)); };
      if (c.fields) acts.append(el('button', 'btn', 'Отключить', async () => { try { keys = await api.keys({ source: s }); settings(); } catch (e) { toast(e.message); } })); acts.append(i); box.append(acts);
    } else {
      const d = el('details'), l = el('ol'); d.append(el('summary', '', 'Как подключить')); l.append(...c.steps.map(x => el('li', '', x))); d.append(l, el('button', 'link', 'Открыть страницу', () => api.open(c.url))); info.append(d);
      const f = el('form', 'fields'), ins = c.fields.map(n => { const i = el('input'); i.type = /Secret|Ключ/.test(n) ? 'password' : 'text'; i.placeholder = n; i.setAttribute('aria-label', `${SRC[s]}: ${n}`); return i; }), b = el('button', 'btn primary', 'Подключить'); b.type = 'submit';
      f.onsubmit = async e => { e.preventDefault(); const values = ins.map(i => i.value.trim()); if (values.some(v => !v)) return toast('Заполните все поля'); b.disabled = true; b.textContent = s === 'spotify' ? 'Жду вход в браузере…' : 'Проверяю…';
        try { keys = await api.keys({ source: s, values }); toast(`${SRC[s]} подключён`); if (route.name === 'settings') settings(); } catch (x) { toast(x.message); b.disabled = false; b.textContent = 'Подключить'; } };
      f.append(...ins, b); box.append(f);
    }
    out.push(box);
  }
  const line = (t, d) => { const s = el('div', 'set'), l = el('div'); l.append(t, el('small', '', d)); s.append(l); return s; };
  put(...out, el('h3', '', 'О приложении'), line('Тема и цвет', api.mobile ? 'Светлая или тёмная, как в телефоне. Кнопки зелёные, как логотип.' : 'Берутся из Windows и меняются вместе с ней.'), aboutRow()); $('view').scrollTop = top;
}

/* ---------- что играет на компьютере ---------- */
let szList = [], szErr = '', szSaw = '', szBusy = false, szAt = 0;
const appName = id => { const s = String(id).toLowerCase(); for (const [k, n] of [['spotify', 'Spotify'], ['msedge', 'Edge'], ['chrome', 'Chrome'], ['firefox', 'Firefox'], ['308046b0af4a39cb', 'Firefox'], ['opera', 'Opera'], ['brave', 'Brave'], ['yandex', 'Яндекс'], ['telegram', 'Telegram'], ['vlc', 'VLC'], ['zune', 'Медиаплеер'], ['itunes', 'iTunes'], ['applemusic', 'Apple Music'], ['discord', 'Discord']]) if (s.includes(k)) return n; return String(id).split(/[\\/!]/).pop().replace(/\.exe$/i, '').slice(0, 24) || 'Компьютер'; };
const songKey = x => (x.artist + '|' + x.title).toLowerCase();
function gotSong(x) {
  const old = S.found.find(f => songKey(f) === songKey(x)), quiet = old && Date.now() - old.at < 6e5; S.found = S.found.filter(f => f !== old); S.found.unshift({ ...x, at: Date.now() }); S.found.length = Math.min(S.found.length, 200); save();
  if (!quiet) api.notify(x).catch(() => {});
}
let szSeen = new Set();
api.on_playing(m => {
  szErr = m.error || ''; const sawNow = (m.seen || []).filter(x => !/ritm|spotifaz/i.test(x.app)).map(x => `${appName(x.app)}: ${({ Playing: 'играет', Paused: 'пауза', Stopped: 'остановлено', NoTitle: 'играет без названия' })[x.status] || x.status}`).join(', '), saw = sawNow !== szSaw; szSaw = sawNow; const l = (m.list || []).filter(x => !/ritm|spotifaz/i.test(x.app)).map(x => ({ title: x.title, artist: x.artist.replace(/ - Topic$/, ''), app: appName(x.app), len: x.len || 0 })), sig = JSON.stringify(l), was = JSON.stringify(szList); szList = l;
  // Без исполнителя это обычно видео или звонок, а не песня.
  // В браузере длинный ролик почти наверняка не песня.
  const songs = l.filter(x => x.artist && !(x.len > 600 && /Chrome|Edge|Firefox|Opera|Brave|Яндекс/.test(x.app))); for (const x of songs) if (!szSeen.has(songKey(x))) gotSong(x); szSeen = new Set(songs.map(songKey));
  if (route.name === 'shazam' && (sig !== was || saw || m.error) && !document.activeElement?.matches('#view input[type=password]')) shazam();
});
api.on_find(q => go({ name: 'search', id: q }));
/* автообновление (только в exe для Windows) */
let upd = null, updShown = '';
const updText = () => ({ checking: 'Проверяю, есть ли новая версия…', downloading: `Скачиваю версию ${upd.next}…`, ready: `Версия ${upd.next} скачана. Она встанет на место старой, когда вы закроете программу.`, restarting: `Версия ${upd.next} скачана, перезапускаюсь…`, latest: 'У вас последняя версия. Новые ставятся сами.', error: 'Не получилось проверить обновления. Попробую позже.', idle: 'Новые версии ставятся сами.', off: 'Эта копия не обновляется сама.' })[upd.status];
function onUpdate(u) {
  upd = u; const small = $('updNote'); if (small) small.textContent = updText();
  const b = $('updGo'); if (b) b.textContent = u.status === 'ready' ? 'Перезапустить' : 'Проверить обновления';
  if (u.status === 'restarting') toast(`Скачана версия ${u.next}. Перезапускаюсь…`);
  if (u.status !== 'ready' || updShown === u.next) return; updShown = u.next;
  const bar = el('div'), t = el('span', '', `Скачана новая версия ${u.next}`); bar.id = 'upd'; bar.setAttribute('role', 'status'); $('upd')?.remove();
  bar.append(t, el('button', 'btn primary', 'Перезапустить', () => api.restart()), el('button', 'btn', 'Позже', () => bar.remove())); document.body.append(bar);
}
async function hello(v) {
  $('dlgNo').hidden = true;
  await ask('Программа обновилась', `spotiFAZ обновился до версии ${v}. Приятного пользования!`, null, 'Спасибо');
  $('dlgNo').hidden = false;
}
function aboutRow() {
  const note = api.mobile ? 'Ключи хранятся в закрытой папке приложения на телефоне.' : 'Ключи хранятся на этом компьютере в зашифрованном виде.';
  const s = el('div', 'set'), l = el('div'); l.append(`spotiFAZ ${api.mobile ? api.version : upd?.version || ''}`, el('small', '', note + ' Тексты песен: LRCLIB. Права на музыку принадлежат её авторам.')); s.append(l);
  if (upd && upd.status !== 'off') { const n = el('small', '', updText()); n.id = 'updNote'; l.append(n); const b = el('button', 'btn', upd.status === 'ready' ? 'Перезапустить' : 'Проверить обновления', () => upd.status === 'ready' ? api.restart() : api.checkUpdate().then(onUpdate).catch(e => toast(e.message))); b.id = 'updGo'; s.append(b); }
  return s;
}
api.on_update?.(onUpdate);
async function recordPc() {
  const st = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
  try {
    const a = st.getAudioTracks(); if (!a.length) throw new Error('Windows не отдала звук компьютера'); const rec = new MediaRecorder(new MediaStream(a)), parts = []; rec.ondataavailable = e => parts.push(e.data);
    const done = new Promise(r => { rec.onstop = r; }); rec.start(); await new Promise(r => setTimeout(r, 8000)); rec.stop(); await done;
    const c = new OfflineAudioContext(1, 1, 22050), src = await c.decodeAudioData(await new Blob(parts).arrayBuffer()), o = new OfflineAudioContext(1, src.length, 22050), n = o.createBufferSource(); n.buffer = src; n.connect(o.destination); n.start();
    const d = (await o.startRendering()).getChannelData(0); let e = 0; for (const v of d) e += v * v; if (Math.sqrt(e / d.length) < .003) return null;
    const b = new DataView(new ArrayBuffer(44 + d.length * 2)), w = (p, s) => [...s].forEach((x, i) => b.setUint8(p + i, x.charCodeAt(0)));
    w(0, 'RIFF'); b.setUint32(4, 36 + d.length * 2, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, 22050, true); b.setUint32(28, 44100, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); w(36, 'data'); b.setUint32(40, d.length * 2, true); d.forEach((v, i) => b.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 32767, true));
    const u = new Uint8Array(b.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s);
  } finally { st.getTracks().forEach(t => t.stop()); }
}
async function hear(auto) {
  if (szBusy) return; if (track && !paused()) return auto || toast(`Сейчас играет сам spotiFAZ: «${track.title}»`); szBusy = true; szAt = Date.now(); if (route.name === 'shazam') shazam();
  try { const r = await api.hear(); if (r.song) { gotSong(r.song); if (!auto) toast(`${r.song.artist} — ${r.song.title}`.replace(' — ', ': ')); } else if (!auto) toast(r.silent ? 'На компьютере сейчас тихо' : 'Не узнал эту песню. Попробуйте на припеве'); }
  catch (e) { if (auto) { S.settings.szAuto = false; save(); } toast(e.message.replace(/^.*NotAllowedError.*$/, 'Windows не дала доступ к звуку')); }
  szBusy = false; if (route.name === 'shazam') shazam();
}
setInterval(() => { if (S?.settings.sz && S.settings.szAuto && keys.audd && !szList.length && !(track && !paused()) && Date.now() - szAt > 12e4) hear(true); }, 10000);
function shazam() {
  const top = $('view').scrollTop, line = (t, d, ...c) => { const s = el('div', 'set'), l = el('div'); l.append(t, el('small', '', d)); s.append(l, ...c); return s; };
  const sw = (k, label, fn) => { const i = el('input', 'sw'); i.type = 'checkbox'; i.checked = S.settings[k]; i.setAttribute('role', 'switch'); i.setAttribute('aria-label', label); i.onchange = () => { S.settings[k] = i.checked; save(); fn?.(i.checked); }; return i; };
  const find = x => el('button', 'btn', 'Найти в spotiFAZ', () => go({ name: 'search', id: `${x.artist} ${x.title}`.trim() }));
  const now = szList.length ? szList.map(x => line(x.title, [x.artist, x.app].filter(Boolean).join(' · '), find(x))) : [line(S.settings.sz ? 'Сейчас ничего не играет' : 'Слежение выключено', szErr ? `Windows не отвечает: ${szErr}` : szSaw ? `Windows видит: ${szSaw}` : 'Включите песню в Spotify, браузере или другом плеере.')];
  const hb = el('button', 'btn primary', szBusy ? 'Слушаю 8 секунд…' : 'Распознать по звуку', () => hear(false)); hb.disabled = szBusy;
  const snd = []; if (keys.audd) snd.push(line('Узнать песню из игры, видео или стрима', '8 секунд звука компьютера отправятся в сервис AudD.', el('button', 'btn', 'Отключить', async () => { try { keys = await api.keys({ source: 'audd' }); S.settings.szAuto = false; save(); shazam(); } catch (e) { toast(e.message); } }), hb), line('Слушать автоматически', 'Раз в 2 минуты, если названия от Windows нет. Расходует запросы AudD и отправляет всё, что слышно, включая звонки.', sw('szAuto', 'Слушать автоматически')));
  else { const b = line('Распознавать по звуку', 'Для игр, видео и стримов, где Windows не знает названия. Нужен ключ сервиса AudD, сначала дают 300 бесплатных запросов.'), f = el('form', 'fields'), i = el('input'), g = el('button', 'btn primary', 'Подключить'); i.type = 'password'; i.placeholder = 'Ключ AudD'; i.setAttribute('aria-label', 'Ключ AudD'); g.type = 'submit';
    f.onsubmit = async e => { e.preventDefault(); if (!i.value.trim()) return toast('Вставьте ключ'); g.disabled = true; try { keys = await api.keys({ source: 'audd', values: [i.value.trim()] }); i.blur(); toast('AudD подключён'); shazam(); } catch (x) { toast(x.message); g.disabled = false; } }; f.append(i, g); b.firstChild.append(el('button', 'link', 'Получить ключ', () => api.open('https://dashboard.audd.io/'))); b.append(f); snd.push(b); }
  const old = S.found.slice(0, 50).map(x => line(x.title, [x.artist, x.app, new Date(x.at).toLocaleString('ru', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })].filter(Boolean).join(' · '), find(x)));
  put(el('h1', '', 'Что играет'), el('h3', '', 'Сейчас на компьютере'), ...now, line('Следить и присылать уведомления', 'Работает, пока spotiFAZ открыт или свёрнут.', sw('sz', 'Следить и присылать уведомления', on => { api.watch(on).catch(e => toast(e.message)); szList = []; szSeen = new Set(); szErr = ''; setTimeout(() => { if (route.name === 'shazam') shazam(); }, 250); })), el('h3', '', 'По звуку'), ...snd, ...(old.length ? [el('h3', '', 'Найденные песни'), ...old] : [])); $('view').scrollTop = top;
}

/* ---------- события ---------- */
for (const [id, i] of Object.entries({ newPl: 'plus', back: 'back', sIcon: 'find', lyClose: 'x', like: 'heart', lyBtn: 'text', repeat: 'repeat', prev: 'prev', play: 'play', next: 'next', download: 'down', mute: 'vol' })) $(id).append(svg(i));
pic($('bPic')); for (const b of ['like', 'play', 'prev', 'next', 'download']) $(b).disabled = true;
$('play').onclick = toggle; $('prev').onclick = prev; $('next').onclick = next; $('like').onclick = () => toggleLike(track); $('download').onclick = () => download(track); $('newPl').onclick = () => createPl();
$('repeat').onclick = () => { repeat = !repeat; api.setQueue?.(queue, qi, repeat); $('repeat').classList.toggle('on', repeat); $('repeat').setAttribute('aria-pressed', repeat); $('repeat').title = repeat ? 'Повтор включён' : 'Повторять песню'; };
$('back').onclick = () => { if (past.length) go(past.pop(), true); }; $('kara').append(svg('mic'), 'Караоке'); $('kara').onclick = () => { S.settings.karaoke = !S.settings.karaoke; save(); drawLyrics(); }; $('allHist').onclick = () => go({ name: 'history' }); $('account').onclick = () => go({ name: 'settings' });
$('artist').onclick = $('npArtist').onclick = () => openArtist(track); $('srcLink').onclick = () => api.open(track.link);
$('lyBtn').onclick = $('lyClose').onclick = () => { if (!track) toast('Включите песню, и здесь появится её текст'); S.settings.lyrics = !S.settings.lyrics; save(); showLyrics(); }; $('lyBody').onwheel = () => { lyScroll = Date.now() + 4000; };
$('searchForm').onsubmit = e => { e.preventDefault(); const q = $('search').value.trim(); if (q) go({ name: 'search', id: q }); };
let sT; $('search').oninput = () => { clearTimeout(sT); const q = $('search').value.trim(); if (keys.youtube && !S.settings.off.includes('youtube')) return; if (q.length > 1) sT = setTimeout(() => { if ($('search').value.trim() === q && !(route.name === 'search' && route.id === q)) go({ name: 'search', id: q }); }, 600); };
$('seek').oninput = () => { seeking = true; const c = $('seek').value / 1000 * length(); $('cur').textContent = fmt(c); fill($('seek')); }; $('seek').onchange = () => { seekTo($('seek').value / 1000 * length()); setTime(now(), length()); seeking = false; lyScroll = 0; };
const vol = v => { V = v; muted = false; S.settings.volume = v; $('vol').value = v * 100; fill($('vol')); paintMute(); extVol(); }; let vT; const extVol = () => { const v = muted ? 0 : V; if (E === 'youtube') ytSend({ cmd: 'vol', v: v * 100 }); if (E === 'spotify') { clearTimeout(vT); vT = setTimeout(() => sp('volume', v), 300); } }; const paintMute = () => { const m = muted || !V; if (gain) gain.gain.value = muted ? 0 : V; else if (api.mobile) audio.volume = V; $('mute').replaceChildren(svg(m ? 'mute' : 'vol')); $('mute').title = m ? 'Включить звук' : 'Выключить звук'; };
$('vol').oninput = () => { vol($('vol').value / 100); save(); }; $('mute').onclick = () => { muted = !muted; paintMute(); extVol(); };
audio.onplay = audio.onpause = syncPlay; audio.onplaying = () => { fails = 0; switching = false; logPlay(); syncPlay(); }; audio.ontimeupdate = () => { if (E === 'audio' && !seeking && track) setTime(audio.currentTime, length()); watchEnd(); }; audio.onseeked = () => { tick(); if (api.mobile) syncPlay(); };
audio.onended = () => onEnded(); function onEnded() { if (repeat) { if (E === 'spotify') return start(qi); seekTo(0); resume(); } else if (qi < queue.length - 1) next(); else syncPlay(); } audio.onerror = () => { if (track && audio.getAttribute('src')) failed('источник не отдал звук'); };
document.addEventListener('pointerdown', e => { if (!e.target.closest('#menu')) $('menu').hidden = true; });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') $('menu').hidden = true;
  if (!$('menu').hidden && /Arrow(Up|Down)/.test(e.key)) { e.preventDefault(); const b = [...$('menu').querySelectorAll('button')], i = b.indexOf(document.activeElement); b[(i + (e.key === 'ArrowDown' ? 1 : -1) + b.length) % b.length].focus(); return; }
  if (e.ctrlKey && e.code === 'KeyF') { e.preventDefault(); $('search').select(); }
  if (e.code === 'Space' && !e.target.closest('input,button,dialog')) { e.preventDefault(); toggle(); }
});
for (const [a, f] of Object.entries({ play: toggle, pause: toggle, previoustrack: prev, nexttrack: next })) navigator.mediaSession.setActionHandler(a, f);
function showAccount(a) { $('accName').textContent = a?.name || ''; $('accMail').textContent = a?.mail || 'Настройки'; pic($('accPic'), a?.avatar, 'user'); }
if (!window.FX || api.mobile) $('moodBtn')?.remove(); else $('moodBtn').onclick = () => {
  const on = !(fxOn() && S.settings.fxAuto); S.settings.fxAuto = on; if (on) S.settings.fxOn = true; save(); paintFx(); if (route.name === 'settings') settings();
  toast(!on ? 'Подбор по настроению выключен' : moodNow && track ? `Настроение: ${moodNow.label}. ${FXNAMES.find(x => x[0] === moodNow.type)[1]}` : 'Включите песню, и частицы подберутся под неё');
};
document.addEventListener('keydown', e => { // выключатель частиц, который работает без мыши
  if (e.key !== 'F8' || !window.FX || api.mobile) return; S.settings.fxOn = !fxOn(); save(); paintFx(); if (route.name === 'settings') settings(); toast(fxOn() ? 'Частицы включены' : 'Частицы выключены');
});
api.onLook(applyLook);
api.init().then(d => { S = d.state; keys = d.keys; port = d.port; applyLook(d.look); if (d.update) { onUpdate(d.update); if (d.update.updated) hello(d.update.updated); } vol(S.settings.volume); showAccount(S.account); setZoom(S.settings.zoom || 1); if (S.settings.sz) api.watch(true).catch(() => {}); if (!api.mobile) wallIO('readonly', s => s.get('photo')).then(b => { if (b) { setWall(b); if (route.name === 'settings') settings(); } }).catch(() => {}); go({ name: 'home' }); if (!api.mobile) paintFx(); api.fade?.(fadeLen()); api.started?.(); api.account().then(a => { S.account = a; showAccount(a); save(); }); });
