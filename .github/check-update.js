// Настоящая проверка автообновления на Windows: старая копия exe скачивает свежий релиз и встаёт на его место.
// Два пути: кнопка «Перезапустить» и обычное закрытие. Папка с русскими буквами и пробелом, как бывает у людей.
const { chromium } = require('playwright-core'), { spawn, execSync } = require('child_process'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const w = ms => new Promise(r => setTimeout(r, ms)), sha = f => { try { return crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex').toUpperCase(); } catch { return ''; } };
const dir = path.join(process.env.RUNNER_TEMP, 'Обнова тут'), exe = path.join(dir, 'spotiFAZ.exe');
const kill = () => { try { execSync('taskkill /F /IM spotiFAZ.exe /T', { stdio: 'ignore' }); } catch {} };
async function page(want) {
  for (let i = 0; i < 90; i++) {
    const b = await chromium.connectOverCDP('http://127.0.0.1:9334').catch(() => null), p = b?.contexts()[0].pages().find(x => x.url().endsWith('index.html'));
    if (p) { const v = await p.evaluate(() => typeof upd === 'object' && upd?.version).catch(() => null); if (v && (!want || v === want)) return { p, v }; }
    await b?.close().catch(() => {});
    await w(2000);
  }
  throw Error('window did not appear');
}
function start() {
  kill(); execSync('ping -n 6 127.0.0.1', { stdio: 'ignore' });
  fs.mkdirSync(dir, { recursive: true }); fs.copyFileSync('old/spotiFAZ.exe', exe);
  spawn(exe, ['--remote-debugging-port=9334'], { detached: true, stdio: 'ignore' }).unref();
}
async function replaced() {
  for (let i = 0; i < 180; i++) { if (sha(exe) === process.env.WANT) return console.log('file replaced: same hash as the release'); await w(2000); }
  throw Error('file on disk was not replaced; folder: ' + JSON.stringify(fs.readdirSync(dir)));
}
(async () => {
  // 1. Старая копия сама скачивает, перезапускается и показывает окно.
  start();
  await replaced().catch(async e => { // почему не заменился: что говорит сама старая копия
    const x = await page().catch(() => null); if (x) console.log('updater state', await x.p.evaluate(() => JSON.stringify(upd))); throw e;
  });
  const { p, v } = await page(process.env.VERSION);
  await p.waitForSelector('#dlg[open]', { timeout: 30000 });
  console.log('after restart', v, 'window:', await p.locator('#dlgT').innerText(), '|', await p.locator('#dlgP').innerText());
  await w(800); await p.screenshot({ path: path.join(process.env.OUT, 'update.png') });
  console.log('files', JSON.stringify(fs.readdirSync(dir)));
  // 2. Второй раз подряд ради той же версии не перезапускается (защита от круга): только плашка, замена после закрытия.
  start();
  const old = await page('1.0.0');
  await old.p.waitForSelector('#upd', { timeout: 300000 }).catch(async e => { console.log(await old.p.evaluate(() => JSON.stringify(upd))); throw e; });
  console.log('banner', await old.p.locator('#upd span').innerText());
  await old.p.evaluate(() => window.close()).catch(() => {});
  await replaced();
  console.log('closed without button: replaced too, files', JSON.stringify(fs.readdirSync(dir)));
  kill(); process.exit();
})().catch(e => { console.log('CRASH', e.message); kill(); process.exit(1); });
