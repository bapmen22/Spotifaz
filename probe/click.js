// Нажатия настоящей мышью Windows: CDP-клики проходят мимо проверки окна и такую поломку не видят.
const { chromium } = require('playwright-core'), { spawn, execFileSync } = require('child_process'), path = require('path');
const w = ms => new Promise(r => setTimeout(r, ms));
const click = (x, y) => execFileSync('powershell', ['-NoProfile', '-File', path.join(__dirname, 'click.ps1'), Math.round(x), Math.round(y)]);
(async () => {
  spawn(path.join(process.env.RUNNER_TEMP, 'spotiFAZ.exe'), ['--remote-debugging-port=9335'], { detached: true, stdio: 'ignore' }).unref();
  let p; for (let i = 0; i < 60 && !p; i++) { await w(2000); const b = await chromium.connectOverCDP('http://127.0.0.1:9335').catch(() => null); p = b?.contexts()[0].pages().find(x => x.url().endsWith('index.html')); }
  await p.waitForSelector('.tr[data-key]', { timeout: 60000 });
  await p.evaluate(() => { window.moveTo(0, 0); window.resizeTo(1000, 700); window.__log = []; for (const t of ['mousemove', 'click']) document.addEventListener(t, e => __log.push(t + ':' + (e.target.id || e.target.className?.baseVal || e.target.className || e.target.tagName)), true); });
  await w(6000);
  console.log('window', await p.evaluate(() => JSON.stringify({ screenX, screenY, innerWidth, innerHeight, outerWidth, outerHeight, dpr: devicePixelRatio, screen: [screen.width, screen.height] })));
  console.log('fx', await p.evaluate(() => { const c = document.getElementById('fx'); if (!c) return 'no canvas'; const s = getComputedStyle(c); return JSON.stringify({ pe: s.pointerEvents, region: s.webkitAppRegion, body: getComputedStyle(document.body).webkitAppRegion, z: s.zIndex }); }));
  async function hit(label, selector, text) {
    const r = await p.evaluate(([selector, text]) => { const e = [...document.querySelectorAll(selector)].find(x => !text || x.textContent.trim().startsWith(text)); if (!e) return null; e.scrollIntoView({ block: 'center' }); const b = e.getBoundingClientRect(), x = b.x + Math.min(b.width / 2, 60), y = b.y + b.height / 2, top = document.elementFromPoint(x, y); __log.length = 0; return { x, y, sx: screenX, sy: screenY, inside: e === top || e.contains(top), top: top?.id || top?.className || top?.tagName }; }, [selector, text]);
    if (!r) return console.log(label, 'NOT FOUND');
    await w(400); click(r.sx + r.x, r.sy + r.y); await w(900);
    const log = await p.evaluate(() => __log.slice());
    console.log(label, log.some(x => x.startsWith('click')) ? 'CLICKED' : 'NO CLICK', JSON.stringify({ at: [r.x, r.y], domTop: r.top, inside: r.inside, events: [...new Set(log)].slice(0, 6) }));
  }
  async function round(name) {
    console.log('=== ' + name);
    await hit('nav settings', '.nav', 'Настройки');
    await hit('chip in settings', '.chip', '10 с');
    await hit('switch in settings', 'input.sw');
    await hit('nav home', '.nav', 'Главная');
    await hit('song row', '.tr[data-key]');
    await hit('player button', '#lyBtn');
    await p.evaluate(() => route.name !== 'home' && go({ name: 'home' })); await w(1000);
  }
  await round('with particles');
  await p.evaluate(() => { FX.set([], 'calm'); document.getElementById('fx')?.remove(); });
  await round('canvas removed');
  process.exit(0);
})().catch(e => { console.log('CRASH', e.message); process.exit(1); });
