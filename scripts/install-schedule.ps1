# Registra uma tarefa agendada no Windows Task Scheduler que roda o monitor DJEN
# todo dia às 07:00 (hora local). Execute uma única vez, em um PowerShell normal
# (não precisa ser admin — a tarefa é criada no escopo do seu usuário).
#
# Uso:
#   cd <pasta-do-repo>
#   powershell -ExecutionPolicy Bypass -File scripts\install-schedule.ps1
#
# Para alterar o horário, edite $Horario abaixo (HH:mm, 24h).
# Para remover a tarefa: Unregister-ScheduledTask -TaskName "DJEN Monitor" -Confirm:$false

$ErrorActionPreference = "Stop"

$Horario   = "07:00"
$TaskName  = "DJEN Monitor"
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoRoot  = (Resolve-Path (Join-Path $ScriptDir "..")).Path
$RunScript = Join-Path $ScriptDir "run-djen.ps1"

if (-not (Test-Path $RunScript)) {
    throw "Nao encontrei $RunScript. Rode este instalador de dentro da pasta do repo."
}

# Checa Python disponivel
$py = Get-Command py -ErrorAction SilentlyContinue
if (-not $py) { $py = Get-Command python -ErrorAction SilentlyContinue }
if (-not $py) {
    throw "Python 3.10+ nao encontrado no PATH. Instale em https://www.python.org/downloads/ e marque 'Add Python to PATH'."
}

$Action = New-ScheduledTaskAction `
    -Execute "powershell.exe" `
    -Argument ('-NoProfile -ExecutionPolicy Bypass -File "{0}"' -f $RunScript) `
    -WorkingDirectory $RepoRoot

$Trigger = New-ScheduledTaskTrigger -Daily -At $Horario

$Settings = New-ScheduledTaskSettingsSet `
    -StartWhenAvailable `
    -AllowStartIfOnBatteries `
    -DontStopIfGoingOnBatteries `
    -RunOnlyIfNetworkAvailable `
    -ExecutionTimeLimit (New-TimeSpan -Minutes 15)

$Principal = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive -RunLevel Limited

if (Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue) {
    Write-Host ("Tarefa '{0}' ja existe. Atualizando..." -f $TaskName)
    Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
}

Register-ScheduledTask `
    -TaskName $TaskName `
    -Description "Monitora DJEN (CNJ) para as OABs em config/oabs.json" `
    -Action $Action `
    -Trigger $Trigger `
    -Settings $Settings `
    -Principal $Principal | Out-Null

Write-Host ""
Write-Host ("Tarefa '{0}' registrada. Rodara diariamente as {1}." -f $TaskName, $Horario)
Write-Host ("Repo:       {0}" -f $RepoRoot)
Write-Host ("Logs:       {0}\logs" -f $RepoRoot)
Write-Host ("Resultados: {0}\publicacoes" -f $RepoRoot)
Write-Host ""
Write-Host "Para testar agora:"
Write-Host ("  Start-ScheduledTask -TaskName '{0}'" -f $TaskName)
Write-Host "Para desinstalar:"
Write-Host ("  Unregister-ScheduledTask -TaskName '{0}' -Confirm:" + '$false' -f $TaskName)
