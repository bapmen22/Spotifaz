// Имя, почта и аватар текущего пользователя Windows. Данные никуда не отправляются.
const { execFile } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const SCRIPT = `$ErrorActionPreference = 'SilentlyContinue'
$sid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
$name = (Get-CimInstance Win32_UserAccount -Filter ('LocalAccount=True AND SID=''' + $sid + '''')).FullName
$mail = (Get-ChildItem 'HKCU:\\Software\\Microsoft\\IdentityCRL\\UserExtendedProperties' | Select-Object -First 1).PSChildName
$k = Get-ItemProperty ('HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\AccountPicture\\Users\\' + $sid)
$pic = @($k.Image240, $k.Image192, $k.Image448, $k.Image96) | Where-Object { $_ } | Select-Object -First 1
$j = @{ name = [string]$name; mail = [string]$mail; pic = [string]$pic } | ConvertTo-Json -Compress
[Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($j))`;
module.exports = () => new Promise(res => {
  const base = { name: os.userInfo().username, mail: '', avatar: null };
  if (process.platform !== 'win32') return res(base);
  const ps = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  execFile(ps, ['-NoProfile', '-NonInteractive', '-Command', SCRIPT], { windowsHide: true, timeout: 20000 }, (e, out) => {
    try {
      const d = JSON.parse(Buffer.from(String(out).trim(), 'base64').toString('utf8')); if (d.name) base.name = d.name; if (/@/.test(d.mail)) base.mail = d.mail;
      const m = /\.(png|jpe?g|bmp)$/i.exec(d.pic); if (m && fs.statSync(d.pic).size < 4e6) base.avatar = `data:image/${m[1].toLowerCase().replace('jpg', 'jpeg')};base64,${fs.readFileSync(d.pic).toString('base64')}`;
    } catch {}
    res(base);
  });
});
