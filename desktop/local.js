// Локальная страница только на 127.0.0.1: плеер YouTube и возврат после входа в Spotify.
const http = require('http');
const PLAYER = `<!doctype html><html lang="ru"><meta charset="utf-8"><title>YouTube</title><style>html,body,#p{margin:0;width:100%;height:100%;background:#000;overflow:hidden;border:0}</style><div id="p"></div><script>
let p, id = null, ok = false, want = null, vol = 80;
const tell = m => parent.postMessage({ ...m, id }, 'app://ritm');
function onYouTubeIframeAPIReady() { p = new YT.Player('p', { width: '100%', height: '100%', playerVars: { playsinline: 1, rel: 0, origin: location.origin }, events: {
  onReady() { ok = true; p.setVolume(vol); if (want) go(want); }, onStateChange(e) { if (e.data === 0) tell({ ev: 'end' }); else beat(); }, onError(e) { tell({ ev: 'error', code: e.data }); } } }); }
function go(v) { want = null; id = v; p.loadVideoById(v); }
function beat() { if (ok && id) { const s = p.getPlayerState(); if (s !== 0) tell({ ev: 'time', t: p.getCurrentTime() || 0, d: p.getDuration() || 0, s }); } }
setInterval(beat, 250);
addEventListener('message', e => { if (e.source !== parent || e.origin !== 'app://ritm') return; const m = e.data;
  if (m.cmd === 'load') { id = m.id; ok ? go(m.id) : want = m.id; } if (m.cmd === 'vol') { vol = m.v; if (ok) p.setVolume(vol); } if (!ok) { if (m.cmd === 'stop') { want = null; id = null; } return; }
  if (m.cmd === 'play') p.playVideo(); if (m.cmd === 'pause') p.pauseVideo(); if (m.cmd === 'seek') p.seekTo(m.v, true); if (m.cmd === 'stop') { id = null; p.stopVideo(); } });
</script><script src="https://www.youtube.com/iframe_api" onerror="tell({ev:'error',code:'net'})"></script></html>`;
let port = 0, waiting = null;
function listen() {
  const srv = http.createServer((q, r) => {
    if (q.headers.host !== `127.0.0.1:${port}`) return r.writeHead(403).end();
    const u = new URL(q.url, `http://127.0.0.1:${port}`); r.setHeader('Content-Type', 'text/html; charset=utf-8'); r.setHeader('Cache-Control', 'no-store');
    if (u.pathname === '/player') return r.end(PLAYER);
    if (u.pathname === '/callback' && waiting && u.searchParams.get('state') === waiting.state) {
      const w = waiting, code = u.searchParams.get('code'); waiting = null; r.end('<meta charset="utf-8"><body style="font:18px Segoe UI,sans-serif;padding:60px">' + (code ? 'Spotify подключён. Вернитесь в spotiFAZ.' : 'Вход отменён. Вернитесь в spotiFAZ.'));
      return code ? w.done(code) : w.fail(new Error('Вход в Spotify отменён'));
    }
    r.writeHead(404).end();
  });
  return new Promise(res => { srv.once('error', () => srv.listen(0, '127.0.0.1')); srv.on('listening', () => { port = srv.address().port; res(port); }); srv.listen(43879, '127.0.0.1'); });
}
async function login(open, state, link) {
  waiting?.fail(new Error('Начат новый вход')); const redirect = `http://127.0.0.1:${port}/callback`; let timer;
  try { const code = await new Promise((done, fail) => { waiting = { state, done, fail }; timer = setTimeout(() => { waiting = null; fail(new Error('Вход не завершён за 3 минуты')); }, 180000); open(link(redirect)); }); return { code, redirect }; }
  finally { clearTimeout(timer); }
}
module.exports = { listen, login, port: () => port };
