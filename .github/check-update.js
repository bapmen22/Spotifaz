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
async function old() {
  kill(); await w(5000);
  fs.mkdirSync(dir, { recursive: true }); fs.copyFileSync('old/spotiFAZ.exe', exe);
  spawn(exe, ['--remote-debugging-port=9334'], { detached: true, stdio: 'ignore' }).unref();
  const { p, v } = await page(); console.log('old copy', v);
  await p.waitForSelector('#upd', { timeout: 300000 }).catch(async e => { console.log(await p.evaluate(() => JSON.stringify(upd))); throw e; });
  console.log('banner', await p.locator('#upd span').innerText());
  return p;
}
async function replaced() {
  for (let i = 0; i < 90; i++) { if (sha(exe) === process.env.WANT) return console.log('file replaced: same hash as the release'); await w(2000); }
  throw Error('file on disk was not replaced; folder: ' + JSON.stringify(fs.readdirSync(dir)));
}
(async () => {
  let p = await old();
  await p.screenshot({ path: path.join(process.env.OUT, 'update.png') });
  await p.locator('#upd button').first().click().catch(() => {});
  await replaced();
  console.log('after restart', (await page(process.env.VERSION)).v, 'files', JSON.stringify(fs.readdirSync(dir)));
  p = await old();
  await p.evaluate(() => window.close()).catch(() => {});
  await replaced();
  console.log('closed without button: replaced too, files', JSON.stringify(fs.readdirSync(dir)));
  kill(); process.exit();
})().catch(e => { console.log('CRASH', e.message); kill(); process.exit(1); });
