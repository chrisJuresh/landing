# Has Windows run the sync every hour while the owner is signed in, below normal priority and with no window.
# Again to change it; to stop it: Unregister-ScheduledTask -TaskName "Landing sync"
$root = Split-Path $PSScriptRoot
$action = New-ScheduledTaskAction -Execute "$root\private\venv\Scripts\pythonw.exe" -Argument "-W ignore pipeline\sync.py" -WorkingDirectory $root
$trigger = New-ScheduledTaskTrigger -Once -At (Get-Date).Date.AddMinutes(17) -RepetitionInterval (New-TimeSpan -Hours 1)
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 8) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -Priority 7
$who = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName "Landing sync" -Description "Shows on the landing page what the photos app publishes" -Action $action -Trigger $trigger -Settings $settings -Principal $who -Force | Select-Object TaskName, State
