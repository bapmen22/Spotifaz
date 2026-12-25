// Звук играет системный плеер Android: он работает при погашенном экране и из виджета. Для страницы он выглядит как обычный audio.
(() => {
  const api = window.ritm, post = api.post, key = t => t.source + t.id;
  const link = t => t.source === 'audius' ? `https://api.audius.co/v1/tracks/${encodeURIComponent(t.id)}/stream?app_name=spotiFAZ` : t.url || null;
  let mixing = false, src = '', fresh = false, moving = false, t0 = 0, at = 0, expect = null, expectAt = 0, lastBeat = -1e9;
  const a = api.audio = {
    paused: true, error: null, duration: NaN, volume: 1, get currentSrc() { return src; }, getAttribute: () => src || null, removeAttribute() { src = ''; t0 = 0; moving = false; }, set src(v) { src = v; fresh = true; }, get src() { return src; },
    get currentTime() { return moving ? Math.min(a.duration || 1e9, t0 + (performance.now() - at) / 1000) : t0; }, set currentTime(v) { t0 = v; at = performance.now(); post({ cmd: 'seek', t: v }); },
    async play() { const first = fresh; fresh = false; a.paused = false; post(first ? { cmd: 'play', index: qi } : { cmd: 'resume' }); a.onplay?.(); },
    pause() { if (a.paused) return; t0 = a.currentTime; moving = false; a.paused = true; post({ cmd: 'pause' }); a.onpause?.(); }
  };
  api.version = '1.2 для Android'; api.fade = v => post({ cmd: 'fade', v }); api.pin = wide => post({ cmd: 'pin', wide }); api.beatAlive = () => performance.now() - lastBeat < 4000;
  api.setQueue = (list, i, one) => {
    if (list[i]?.source !== 'youtube') { expect = key(list[i]); expectAt = Date.now(); }
    post({ cmd: 'queue', index: i, repeat: !!one, queue: list.map(t => ({ key: key(t), title: t.title, artist: t.artist.name, art: t.artBig || t.art, url: link(t), duration: t.duration || 0, raw: JSON.stringify(t) })) });
    if (list[i]?.source === 'youtube') post({ cmd: 'stop' });
  };
  api.started = () => { try { const b = JSON.parse(api.boot()); queue = b.queue.map(x => JSON.parse(x)); qi = -1; if (queue[b.index]) adopt(b.index); } catch { queue = []; } post({ cmd: 'sync' }); };
  window.__audio = m => {
    if (m.ev === 'beat') { pulse = 1; lastBeat = performance.now(); return; } if (m.ev === 'seeked') return a.onseeked?.();
    if (m.ev === 'need') return start(m.index); if (m.ev === 'error') { if (E === 'audio') failed('источник не отдал звук'); return; }
    if (m.ev === 'queue') { queue = m.queue.map(x => JSON.parse(x)); qi = -1; expect = null; return; }
    // Пока системный плеер не дошёл до выбранной песни, его старые сообщения не слушаем.
    if (expect && m.key !== expect && Date.now() - expectAt < 4000) return; if (m.key === expect) expect = null;
    if (E === 'youtube' && !m.playing || !queue[m.index] || key(queue[m.index]) !== m.key) return; if (m.index !== qi) { moving = false; mixMs = (m.mix || 0) * 1000; } if (mixing && !m.mix) settle(); mixing = m.mix > 0; adopt(m.index); if (m.loaded && !src) src = 'android';
    const was = !a.paused, go = !moving && m.moving; a.paused = !m.playing; moving = m.moving; t0 = m.t; at = performance.now(); a.duration = m.d || NaN;
    if (m.playing && (go || !was)) a.onplaying?.(); else if (!m.playing && was) a.onpause?.(); a.ontimeupdate?.();
  };
})();
