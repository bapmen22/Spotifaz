// Что сейчас играет на компьютере: Windows сообщает название песни из Spotify, браузера и других плееров.
const { spawn } = require('child_process'), fs = require('fs'), path = require('path');
const SCRIPT = String.raw`$ErrorActionPreference = 'Stop'
function Send($o) { $j = ConvertTo-Json -InputObject $o -Compress -Depth 4; [Console]::Out.WriteLine([Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($j))); [Console]::Out.Flush() }
try {
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -like 'IAsyncOperation?1' } | Select-Object -First 1
  function Await($op, $type) { $k = $asTask.MakeGenericMethod($type).Invoke($null, @($op)); if ($k.Wait(4000)) { $k.Result } }
  $mgrType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
  $propType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties, Windows.Media.Control, ContentType = WindowsRuntime]
  $mgr = Await ($mgrType::RequestAsync()) $mgrType
  if (-not $mgr) { throw 'no session manager' }
} catch { Send @{ error = [string]$_.Exception.Message }; exit 1 }
while (Get-Process -Id PARENT -ErrorAction SilentlyContinue) {
  $list = New-Object System.Collections.ArrayList; $seen = New-Object System.Collections.ArrayList; $spot = $false
  try { $fresh = Await ($mgrType::RequestAsync()) $mgrType; if ($fresh) { $mgr = $fresh } } catch { }
  $all = @(); try { $all = @($mgr.GetSessions()) } catch { }
  if ($all.Count -eq 0) { try { $c = $mgr.GetCurrentSession(); if ($c) { $all = @($c) } } catch { } }
  foreach ($s in $all) {
    $app = '?'; $st = '?'
    try {
      $app = [string]$s.SourceAppUserModelId; $st = [string]$s.GetPlaybackInfo().PlaybackStatus
      if ($st -eq 'Playing') {
        $len = 0; try { $len = [int]$s.GetTimelineProperties().EndTime.TotalSeconds } catch { }
        $info = Await ($s.TryGetMediaPropertiesAsync()) $propType
        if ($info -and $info.Title) { [void]$list.Add(@{ title = [string]$info.Title; artist = [string]$info.Artist; app = $app; len = $len }); if ($app -like '*spotify*') { $spot = $true } } else { $st = 'NoTitle' }
      }
    } catch { $st = 'Error: ' + [string]$_.Exception.Message }
    [void]$seen.Add(@{ app = $app; status = $st })
  }
  if (-not $spot) {
    $t = Get-Process -Name Spotify -ErrorAction SilentlyContinue | ForEach-Object { $_.MainWindowTitle } | Where-Object { $_ } | Select-Object -First 1
    if ($t) {
      $i = $t.IndexOf(' - ')
      if ($i -gt 0) { [void]$list.Add(@{ title = $t.Substring($i + 3); artist = $t.Substring(0, $i); app = 'Spotify'; len = 0 }) }
      [void]$seen.Add(@{ app = 'Spotify'; status = 'Window: ' + $t })
    }
  }
  Send @{ list = @($list); seen = @($seen) }
  Start-Sleep -Milliseconds 2500
}`;
let child = null, timer = null;
function stop() { clearInterval(timer); timer = null; const c = child; child = null; c?.kill(); }
function start(cb) {
  stop();
  if (process.platform !== 'win32') { if (process.env.RITM_WATCH) timer = setInterval(() => { try { cb(JSON.parse(fs.readFileSync(process.env.RITM_WATCH, 'utf8'))); } catch {} }, 500); return; }
  const ps = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const c = child = spawn(ps, ['-NoProfile', '-NonInteractive', '-Command', SCRIPT.replace('PARENT', process.pid)], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let buf = '', err = '', told = false; c.stdout.setEncoding('utf8');
  c.stdout.on('data', d => { buf += d; const l = buf.split(/\r?\n/); buf = l.pop(); for (const x of l) if (x.trim()) try { const m = JSON.parse(Buffer.from(x.trim(), 'base64').toString('utf8')); if (m.error) told = true; if (child === c) cb(m); } catch {} });
  c.stderr.on('data', d => { err = (err + d).slice(-400); });
  const dead = m => { if (child !== c) return; child = null; if (!told) cb({ error: m }); };
  c.on('error', e => dead(e.message)); c.on('exit', code => dead(err.trim() || `код ${code}`));
}
module.exports = { start, stop };
