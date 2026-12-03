# Executa o monitor DJEN e grava um log por execução.
# Chamado pelo Task Scheduler do Windows uma vez por dia.

$ErrorActionPreference = "Stop"

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoRoot  = Split-Path -Parent $ScriptDir
$LogDir    = Join-Path $RepoRoot "logs"
$Hoje      = Get-Date -Format "yyyy-MM-dd"
$LogFile   = Join-Path $LogDir ("djen-{0}.log" -f $Hoje)

New-Item -ItemType Directory -Force -Path $LogDir | Out-Null

Set-Location $RepoRoot

$py = Get-Command py -ErrorAction SilentlyContinue
if ($py) {
    $Exe  = "py"
    $Args = @("-3", (Join-Path $ScriptDir "monitor_djen.py"))
} else {
    $Exe  = "python"
    $Args = @((Join-Path $ScriptDir "monitor_djen.py"))
}

"[{0}] iniciando" -f (Get-Date -Format "o") | Out-File -FilePath $LogFile -Append -Encoding utf8
& $Exe @Args 2>&1 | Tee-Object -FilePath $LogFile -Append
$ExitCode = $LASTEXITCODE
"[{0}] saiu com codigo {1}" -f (Get-Date -Format "o"), $ExitCode | Out-File -FilePath $LogFile -Append -Encoding utf8

exit $ExitCode
