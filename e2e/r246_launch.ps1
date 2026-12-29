# R246 — launch full gates (tsc -> vitest -> build) detached (terminal cuts at 30s; no polling)
$root = 'D:\A PROJECT\Bite Me Baby'
$script = "$root\e2e\r246_gates.cmd"
# cmd /c ต้องครอบ path ที่มีช่องว่างด้วย quote คู่ (''...'') ไม่งั้น Start-Process จะตัดที่ช่องว่าง
$arg = '/c ""' + $script + '""'
Start-Process -FilePath 'cmd.exe' -ArgumentList $arg -WorkingDirectory $root -WindowStyle Hidden
Write-Output ('LAUNCHED_R246_GATES ' + $script)
