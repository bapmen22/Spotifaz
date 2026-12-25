// Запускает готовый exe как обычный пользователь: окно открылось, песни загрузились, музыка идёт, тексты и настройки на месте.
const { chromium } = require('playwright-core'), w = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  let b; for (let i = 0; i < 60 && !b; i++) { b = await chromium.connectOverCDP('http://127.0.0.1:9333').catch(() => null); if (!b) await w(2000); }
  if (!b) throw Error('exe did not start');
  let p; for (let i = 0; i < 30 && !p; i++) { p = b.contexts()[0].pages().find(x => /index\.html|localhost|127\.0\.0\.1/.test(x.url())); if (!p) await w(1000); }
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.waitForSelector('.tr[data-key]', { timeout: 60000 }); console.log('songs', await p.locator('.tr[data-key]').count());
  await p.locator('.tr[data-key] .num').first().click(); await w(12000);
  const a = await p.evaluate(() => ({ t: audio.currentTime, title: npTitle.textContent, paused: audio.paused })); await p.screenshot({ path: process.env.OUT + '/play.png' });
  await p.locator('.nav', { hasText: 'Настройки' }).click(); await w(1500); await p.screenshot({ path: process.env.OUT + '/settings.png' });
  const nav = await p.locator('.nav').allTextContents(), fade = await p.getByText('Плавный переход').count(), about = await p.evaluate(() => document.body.innerText.match(/spotiFAZ \d\S*/)?.[0]);
  console.log(JSON.stringify({ a, nav: nav.slice(0, 7), fade, about, errs }));
  if (!(a.t > 1) || errs.length) process.exitCode = 1; await w(200); process.exit();
})().catch(e => { console.log('CRASH', e.message); process.exit(1); });
