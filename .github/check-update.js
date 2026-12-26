// Настоящая проверка автообновления: старая копия exe сама скачивает свежий релиз, встаёт на его место и перезапускается.
const { chromium } = require('playwright-core'), { spawn } = require('child_process'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const w = ms => new Promise(r => setTimeout(r, ms)), exe = process.env.EXE, sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex').toUpperCase();
async function page() {
  for (let i = 0; i < 90; i++) {
    const b = await chromium.connectOverCDP('http://127.0.0.1:9334').catch(() => null), p = b?.contexts()[0].pages().find(x => x.url().endsWith('index.html'));
    if (p) return { b, p };
    await w(2000);
  }
  throw Error('window did not appear');
}
(async () => {
  spawn(exe, ['--remote-debugging-port=9334'], { detached: true, stdio: 'ignore' }).unref();
  let { p } = await page();
  console.log('old copy', await p.evaluate(() => upd.version));
  await p.waitForSelector('#upd', { timeout: 300000 }).catch(async e => { console.log(await p.evaluate(() => JSON.stringify(upd))); throw e; });
  console.log('banner', await p.locator('#upd span').innerText());
  if (sha(exe) !== process.env.WANT) throw Error('file on disk is not the released one');
  console.log('file replaced: same hash as the release');
  await p.screenshot({ path: path.join(process.env.OUT, 'update.png') });
  await p.locator('#upd button').first().click().catch(() => {});
  await w(8000);
  ({ p } = await page());
  await p.waitForFunction(() => typeof upd === 'object' && upd, null, { timeout: 60000 });
  const now = await p.evaluate(() => upd.version);
  console.log('after restart', now, 'files', JSON.stringify(fs.readdirSync(path.dirname(exe))));
  if (now !== process.env.VERSION) throw Error('restarted copy has the wrong version');
  process.exit();
})().catch(e => { console.log('CRASH', e.message); process.exit(1); });
