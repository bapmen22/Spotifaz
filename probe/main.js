// Временный опыт: какой помощник переживает выход из Electron и переносит файл.
const { app } = require('electron'), fs = require('fs'), path = require('path'), { spawn, spawnSync } = require('child_process');
app.whenReady().then(() => {
  const dir = process.env.PROBE, sys = path.join(process.env.SystemRoot, 'System32'), ps = path.join(sys, 'WindowsPowerShell', 'v1.0', 'powershell.exe'), cmd = path.join(sys, 'cmd.exe');
  const script = 'Start-Sleep -Seconds 5; Move-Item -LiteralPath $env:FAZ_NEW -Destination $env:FAZ_TARGET -Force';
  const flags = ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command'];
  const env = n => { fs.writeFileSync(path.join(dir, `${n}.new`), 'new'); fs.writeFileSync(path.join(dir, `${n}.exe`), 'old'); return { ...process.env, FAZ_NEW: path.join(dir, `${n}.new`), FAZ_TARGET: path.join(dir, `${n}.exe`), FAZ_SCRIPT: script }; };
  const opt = (n, x) => ({ stdio: 'ignore', windowsHide: true, env: env(n), cwd: dir, ...x });
  const tail = [...flags, 'iex', '$env:FAZ_SCRIPT'];
  spawn(ps, [...flags, script], opt('A_detached', { detached: true })).unref();
  spawnSync(cmd, ['/d', '/c', 'start', '""', '/b', ps, ...tail], opt('B_cmd_start_b', { windowsVerbatimArguments: true }));
  spawn(cmd, ['/d', '/c', 'start', '""', '/min', ps, ...tail], opt('C_cmd_start_min', { detached: true, windowsVerbatimArguments: true })).unref();
  spawn(path.join(sys, 'conhost.exe'), ['--headless', ps, ...flags, script], opt('D_conhost', { detached: true })).unref();
  app.quit();
});
