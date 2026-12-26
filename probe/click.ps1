param([int]$x,[int]$y)
Add-Type @"
using System; using System.Runtime.InteropServices;
public class M { [DllImport("user32.dll")] public static extern bool SetProcessDPIAware(); [DllImport("user32.dll")] public static extern bool SetCursorPos(int x,int y); [DllImport("user32.dll")] public static extern void mouse_event(uint f,int x,int y,uint d,IntPtr e); }
"@
[void][M]::SetProcessDPIAware()
[void][M]::SetCursorPos($x-3,$y); Start-Sleep -Milliseconds 80; [void][M]::SetCursorPos($x,$y); Start-Sleep -Milliseconds 150
[M]::mouse_event(2,0,0,0,[IntPtr]::Zero); Start-Sleep -Milliseconds 70; [M]::mouse_event(4,0,0,0,[IntPtr]::Zero)
