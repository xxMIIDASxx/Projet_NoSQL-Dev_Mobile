# =====================================================================
#  Sultan Tea - Demarrage en un clic (Redis + API backend + frontend web)
#  Usage :  clic droit > Executer avec PowerShell   ou   start-sultan-tea.bat
#  - Demarre Redis (copie portable tools\redis-win) s'il n'ecoute pas deja.
#  - Demarre l'API Node.js (backend\src\server.js) si le port 4000 est libre.
#  - Demarre le frontend Expo web (port 8081) s'il n'ecoute pas deja.
#  - Verifie les services et affiche les adresses a ouvrir.
#  - Affiche l adresse API pour le telephone et la met a jour dans cette
#    fenetre des que le reseau du PC change (Wi-Fi, Ethernet, hotspot).
#  - A la fermeture (croix, Entree, Ctrl+C) arrete TOUS les services du projet :
#    Redis, API backend et frontend web. Ceux deja actifs sont redemarres par
#    le lanceur pour etre rattaches a sa fenetre.
# =====================================================================
param([switch]$NoWatch)
$ErrorActionPreference = 'SilentlyContinue'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$apkDefaultApiUrl = 'http://192.168.137.1:4000/api'   # URL EXPO_PUBLIC_API_URL integree dans dist\SultanTea.apk
$redisDir = Join-Path $root 'tools\redis-win'
$backendDir = Join-Path $root 'backend'
$logDir = Join-Path $root 'logs'
New-Item -ItemType Directory -Force -Path $logDir | Out-Null

Add-Type @'
using System;
using System.Runtime.InteropServices;

public static class SultanTeaProcessJob
{
  [StructLayout(LayoutKind.Sequential)]
  private struct BasicLimitInformation
  {
    public long PerProcessUserTimeLimit;
    public long PerJobUserTimeLimit;
    public uint LimitFlags;
    public UIntPtr MinimumWorkingSetSize;
    public UIntPtr MaximumWorkingSetSize;
    public uint ActiveProcessLimit;
    public UIntPtr Affinity;
    public uint PriorityClass;
    public uint SchedulingClass;
  }

  [StructLayout(LayoutKind.Sequential)]
  private struct IoCounters
  {
    public ulong ReadOperationCount;
    public ulong WriteOperationCount;
    public ulong OtherOperationCount;
    public ulong ReadTransferCount;
    public ulong WriteTransferCount;
    public ulong OtherTransferCount;
  }

  [StructLayout(LayoutKind.Sequential)]
  private struct ExtendedLimitInformation
  {
    public BasicLimitInformation BasicLimitInformation;
    public IoCounters IoInfo;
    public UIntPtr ProcessMemoryLimit;
    public UIntPtr JobMemoryLimit;
    public UIntPtr PeakProcessMemoryUsed;
    public UIntPtr PeakJobMemoryUsed;
  }

  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
  private static extern IntPtr CreateJobObject(IntPtr attributes, string name);

  [DllImport("kernel32.dll", SetLastError = true)]
  private static extern bool SetInformationJobObject(
    IntPtr job, int informationClass, ref ExtendedLimitInformation information, uint length);

  [DllImport("kernel32.dll", SetLastError = true)]
  private static extern IntPtr OpenProcess(uint access, bool inheritHandle, uint processId);

  [DllImport("kernel32.dll", SetLastError = true)]
  private static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);

  [DllImport("kernel32.dll")]
  private static extern bool CloseHandle(IntPtr handle);

  private static IntPtr job;

  public static void Initialize()
  {
    job = CreateJobObject(IntPtr.Zero, null);
    if (job == IntPtr.Zero)
      throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error());

    var information = new ExtendedLimitInformation();
    information.BasicLimitInformation.LimitFlags = 0x2000; // KILL_ON_JOB_CLOSE
    if (!SetInformationJobObject(job, 9, ref information, (uint)Marshal.SizeOf(typeof(ExtendedLimitInformation))))
      throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error());
  }

  public static void AddProcess(int processId)
  {
    IntPtr process = OpenProcess(0x0101, false, (uint)processId);
    if (process == IntPtr.Zero)
      throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error());
    try
    {
      if (!AssignProcessToJobObject(job, process))
        throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error());
    }
    finally
    {
      CloseHandle(process);
    }
  }

}
'@
[SultanTeaProcessJob]::Initialize()

function Start-ManagedProcess {
  param([hashtable]$Parameters)
  $process = Start-Process @Parameters -PassThru
  try {
    [SultanTeaProcessJob]::AddProcess($process.Id)
  } catch {
    Write-Host ("[!!] Impossible de rattacher le processus {0} au lanceur : {1}" -f $process.Id, $_.Exception.Message) -ForegroundColor Red
    Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue
    throw
  }
  return $process
}

function Test-Port([int]$port) {
  $c = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
  return [bool]$c
}

function Get-ListenerPid([int]$port) {
  $c = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($c) { return [int]$c.OwningProcess }
  return $null
}

function Stop-ProjectService {
  param([int[]]$ProcessIds)
  foreach ($procId in @($ProcessIds | Where-Object { $_ -and $_ -ne $PID } | Select-Object -Unique)) {
    & taskkill.exe /PID $procId /T /F 2>$null | Out-Null
  }
}

function Wait-PortFree {
  param([int]$Port, [int]$TimeoutSeconds = 10)
  $attempts = $TimeoutSeconds * 4
  for ($i = 0; $i -lt $attempts; $i++) {
    if (-not (Test-Port $Port)) { return $true }
    Start-Sleep -Milliseconds 250
  }
  return (-not (Test-Port $Port))
}

function Test-IsProjectRedis([int]$ProcessId) {
  $p = Get-Process -Id $ProcessId -ErrorAction SilentlyContinue
  if (-not $p -or $p.ProcessName -ne 'redis-server') { return $false }
  $path = $null
  try { $path = $p.Path } catch {}
  return [bool]($path -and $path.StartsWith($redisDir, [System.StringComparison]::OrdinalIgnoreCase))
}

function Test-IsProjectApi([int]$ProcessId) {
  $p = Get-CimInstance Win32_Process -Filter "ProcessId = $ProcessId" -ErrorAction SilentlyContinue
  if (-not $p) { return $false }
  return [bool]($p.Name -match '^node(\.exe)?$' -and ([string]$p.CommandLine) -match 'src[\\/]server\.js')
}

function Get-ProjectFrontendPids {
  $ids = @()
  $listenerPid = Get-ListenerPid 8081
  if ($listenerPid) {
    $lp = Get-CimInstance Win32_Process -Filter "ProcessId = $listenerPid" -ErrorAction SilentlyContinue
    if ($lp -and $lp.Name -match '^node(\.exe)?$' -and ([string]$lp.CommandLine) -match 'expo|8081') {
      $ids += [int]$lp.ProcessId
    }
  }
  $procs = @(Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" -ErrorAction SilentlyContinue)
  foreach ($p in $procs) {
    $cmd = [string]$p.CommandLine
    if ($cmd -match 'expo' -and $cmd -match 'start' -and ($cmd -match '--web' -or $cmd -match '8081')) {
      $ids += [int]$p.ProcessId
    }
  }
  return @($ids | Select-Object -Unique)
}

Write-Host ''
Write-Host '=== Sultan Tea - demarrage ===' -ForegroundColor Yellow
Write-Host 'Tous les services du projet (Redis, API, frontend) sont lances et geres par cette fenetre.'
Write-Host 'La fermer (croix, Entree ou Ctrl+C) les arrete tous.'
Write-Host ''

# 1) Redis -----------------------------------------------------------------
$redisPid = Get-ListenerPid 6379
if ($redisPid) {
  if (Test-IsProjectRedis $redisPid) {
    Write-Host '[...] Redis du projet deja actif : redemarrage pour etre arrete avec cette fenetre.'
    Stop-ProjectService @($redisPid)
    [void](Wait-PortFree 6379 10)
  } else {
    Write-Host '[OK] Redis deja actif sur le port 6379 (processus externe, non gere par ce lanceur).' -ForegroundColor DarkYellow
  }
}
if (-not (Test-Port 6379)) {
  $exe = Join-Path $redisDir 'redis-server.exe'
  if (Test-Path $exe) {
    Start-ManagedProcess -Parameters @{
      FilePath = $exe
      ArgumentList = 'redis.windows.conf'
      WorkingDirectory = $redisDir
      WindowStyle = 'Hidden'
      RedirectStandardOutput = (Join-Path $logDir 'redis.out.log')
      RedirectStandardError = (Join-Path $logDir 'redis.err.log')
    } | Out-Null
    Start-Sleep -Seconds 2
    if (Test-Port 6379) { Write-Host '[OK] Redis demarre (port 6379).' }
    else { Write-Host '[!!] Redis non demarre : l API fonctionnera en mode degrade (sans cache).' -ForegroundColor DarkYellow }
  } else {
    Write-Host '[!!] tools\redis-win\redis-server.exe introuvable.' -ForegroundColor DarkYellow
  }
}

# 2) API backend -----------------------------------------------------------
$apiPid = Get-ListenerPid 4000
if ($apiPid) {
  if (Test-IsProjectApi $apiPid) {
    Write-Host '[...] API du projet deja active : redemarrage pour etre arretee avec cette fenetre.'
    Stop-ProjectService @($apiPid)
    [void](Wait-PortFree 4000 10)
  } else {
    Write-Host '[OK] API deja active sur le port 4000 (processus externe, non gere par ce lanceur).' -ForegroundColor DarkYellow
  }
}
if (-not (Test-Port 4000)) {
  $node = Get-Command node -ErrorAction SilentlyContinue
  if (-not $node) {
    Write-Host '[!!] Node.js introuvable. Installez Node.js 20+ puis relancez ce script.' -ForegroundColor Red
    exit 1
  }
  $envFile = Join-Path $backendDir '.env'
  if (-not (Test-Path $envFile)) {
    Write-Host '[!!] backend\.env introuvable (copiez backend\.env.example vers backend\.env).' -ForegroundColor Red
    exit 1
  }
  Start-ManagedProcess -Parameters @{
    FilePath = 'node'
    ArgumentList = 'src/server.js'
    WorkingDirectory = $backendDir
    WindowStyle = 'Hidden'
    RedirectStandardOutput = (Join-Path $logDir 'api.out.log')
    RedirectStandardError = (Join-Path $logDir 'api.err.log')
  } | Out-Null
  Write-Host '[...] Demarrage de l API...'
  $ok = $false
  for ($i = 0; $i -lt 30; $i++) {
    Start-Sleep -Seconds 1
    try {
      $r = Invoke-WebRequest -Uri 'http://127.0.0.1:4000/api/health/live' -UseBasicParsing -TimeoutSec 5
      if ($r.StatusCode -eq 200) { $ok = $true; break }
    } catch {}
  }
  if ($ok) { Write-Host '[OK] API demarree sur le port 4000.' }
  else {
    Write-Host '[!!] API non joignable apres 30 s. Consultez logs\api.err.log et logs\api.out.log.' -ForegroundColor Red
    exit 1
  }
}

# 3) Verification sante ----------------------------------------------------
Start-Sleep -Seconds 2
try {
  $health = Invoke-RestMethod -Uri 'http://127.0.0.1:4000/api/health' -TimeoutSec 15
  $services = $health.data.services
  foreach ($prop in $services.PSObject.Properties) {
    $state = if ($prop.Value.ok) { 'OK' } else { 'INDISPONIBLE' }
    $color = if ($prop.Value.ok) { 'Green' } else { 'Red' }
    Write-Host ("   - {0,-8} : {1}" -f $prop.Name, $state) -ForegroundColor $color
  }
} catch {
  Write-Host '[!!] /api/health ne repond pas encore (reessayez dans quelques secondes).' -ForegroundColor DarkYellow
}

# 4) Frontend web ----------------------------------------------------------
$frontendPids = @(Get-ProjectFrontendPids)
if ($frontendPids.Count -gt 0) {
  Write-Host '[...] Frontend du projet deja actif : redemarrage pour etre arrete avec cette fenetre.'
  Stop-ProjectService $frontendPids
  [void](Wait-PortFree 8081 10)
} elseif (Test-Port 8081) {
  Write-Host '[OK] Frontend deja actif sur le port 8081 (processus externe, non gere par ce lanceur).' -ForegroundColor DarkYellow
}
if (-not (Test-Port 8081)) {
  $node = Get-Command node -ErrorAction SilentlyContinue
  $mobileDir = Join-Path $root 'mobile'
  if (-not $node) {
    Write-Host '[!!] Node.js introuvable. Installez Node.js 20+ puis relancez ce script.' -ForegroundColor Red
    exit 1
  }
  if (-not (Test-Path (Join-Path $mobileDir 'node_modules'))) {
    Write-Host '[!!] Dependances frontend absentes. Lancez "npm install" dans le dossier mobile.' -ForegroundColor Red
    exit 1
  }
  Start-ManagedProcess -Parameters @{
    FilePath = $node.Source
    ArgumentList = @('node_modules\expo\bin\cli', 'start', '--web', '--port', '8081')
    WorkingDirectory = $mobileDir
    WindowStyle = 'Hidden'
    RedirectStandardOutput = (Join-Path $logDir 'frontend.out.log')
    RedirectStandardError = (Join-Path $logDir 'frontend.err.log')
  } | Out-Null
  Write-Host '[...] Demarrage du frontend web...'
  $ok = $false
  for ($i = 0; $i -lt 60; $i++) {
    Start-Sleep -Seconds 1
    try {
      $r = Invoke-WebRequest -Uri 'http://127.0.0.1:8081' -UseBasicParsing -TimeoutSec 5
      if ($r.StatusCode -eq 200) { $ok = $true; break }
    } catch {}
  }
  if ($ok) { Write-Host '[OK] Frontend disponible sur http://localhost:8081.' }
  else {
    Write-Host '[!!] Frontend non joignable apres 60 s. Consultez logs\frontend.err.log et logs\frontend.out.log.' -ForegroundColor Red
    exit 1
  }
}

# 5) Adresses API & surveillance -------------------------------------------
function Get-ApiEndpoints {
  $virtual = 'VMware|VirtualBox|VMnet|Hyper-V|vEthernet|Loopback|Bluetooth|TAP-Windows|OpenVPN|ZeroTier|Tailscale|Npcap'
  $endpoints = @()
  $adapters = @(Get-NetAdapter -ErrorAction SilentlyContinue | Where-Object { $_.Status -eq 'Up' })
  foreach ($adapter in $adapters) {
    if ($adapter.InterfaceDescription -match $virtual -or $adapter.Name -match $virtual) { continue }
    $addresses = @(Get-NetIPAddress -InterfaceIndex $adapter.ifIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue |
      Where-Object { $_.AddressState -eq 'Preferred' -and $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' })
    if ($addresses.Count -eq 0) { continue }
    $gw = @((Get-NetIPConfiguration -InterfaceIndex $adapter.ifIndex -ErrorAction SilentlyContinue).IPv4DefaultGateway)[0]
    $hasGateway = [bool]($gw -and $gw.NextHop)
    foreach ($address in $addresses) {
      if ($adapter.InterfaceDescription -match 'Wi-Fi Direct' -or $address.IPAddress -like '192.168.137.*') {
        $kind = 'Partage de connexion (hotspot)'
        $priority = 0
      } elseif ($hasGateway) {
        $kind = 'Reseau local'
        $priority = 1
      } elseif ($adapter.Name -match 'Wi-Fi|Wireless|WLAN' -or $adapter.InterfaceDescription -match 'Wi-Fi|Wireless') {
        $kind = 'Wi-Fi'
        $priority = 2
      } else {
        $kind = 'Autre reseau'
        $priority = 3
      }
      $endpoints += [pscustomobject]@{
        Kind = $kind
        Priority = $priority
        Name = $adapter.Name
        Ip = $address.IPAddress
        Url = ('http://{0}:4000/api' -f $address.IPAddress)
      }
    }
  }
  return @($endpoints | Sort-Object Priority, Name, Ip)
}

function Show-ApiEndpoints {
  param($Endpoints)
  $list = @($Endpoints)
  Write-Host ''
  Write-Host '=== Adresse de l API pour le telephone ===' -ForegroundColor Yellow
  if ($list.Count -eq 0) {
    Write-Host '[!!] Aucune adresse reseau active detectee. Verifiez Wi-Fi / Ethernet / partage de connexion.' -ForegroundColor Red
  } else {
    foreach ($ep in $list) {
      Write-Host ("   {0,-32} {1}  ({2})" -f $ep.Kind, $ep.Url, $ep.Name) -ForegroundColor Cyan
    }
    Write-Host ("Adresse conseillee pour le telephone : {0}" -f $list[0].Url) -ForegroundColor Green
  }
  Write-Host ("Adresse integree dans l APK livre : {0}" -f $apkDefaultApiUrl) -ForegroundColor DarkGray
  $urls = @($list | ForEach-Object { $_.Url })
  if ($urls -contains $apkDefaultApiUrl) {
    Write-Host '[OK] L adresse integree dans l APK est active sur ce PC.' -ForegroundColor Green
  } elseif ($list.Count -gt 0) {
    Write-Host '[!!] L adresse integree dans l APK n est plus active sur ce PC.' -ForegroundColor DarkYellow
    Write-Host ("     Sur le telephone : Configurer l adresse du serveur -> {0}" -f $list[0].Url) -ForegroundColor DarkYellow
  }
}

$endpoints = @(Get-ApiEndpoints)
Show-ApiEndpoints -Endpoints $endpoints
$lastSignature = (@($endpoints | ForEach-Object { $_.Url }) -join '|')

Write-Host ''
Write-Host 'Frontend web : http://localhost:8081' -ForegroundColor Cyan
Write-Host 'Adresse de l API sur ce PC : http://localhost:4000/api' -ForegroundColor Cyan
Write-Host ''
Write-Host 'Comptes de demo (mot de passe Demo@1234) :'
Write-Host '   Admin        admin@sultantea.ma'
Write-Host '   Client       client@sultantea.ma'
Write-Host '   Distributeur youssef@sultantea.ma'
Write-Host ''
$apk = Join-Path $root 'dist\SultanTea.apk'
if (Test-Path $apk) { Write-Host ("APK Android pret : {0}" -f $apk) }
Write-Host 'Sur le telephone : meme reseau que le PC (hotspot ou Wi-Fi), puis ouvrir l app Sultan Tea.'
Write-Host 'Si l adresse du PC a change : ecran de connexion > Configurer l adresse du serveur.'
Write-Host ''

if (-not $NoWatch) {
  Write-Host 'Surveillance active : toute nouvelle adresse API s affichera ici automatiquement.' -ForegroundColor Yellow
  Write-Host 'Appuyez sur Entree ou fermez cette fenetre pour arreter TOUS les services du projet.'
  $interactive = $true
  try { if ([Console]::IsInputRedirected) { $interactive = $false } } catch { $interactive = $false }
  if ($interactive) {
    while ($true) {
      $key = $null
      try {
        if ([Console]::KeyAvailable) { $key = [Console]::ReadKey($true) }
      } catch {}
      if ($key -and ($key.Key -eq [ConsoleKey]::Enter -or $key.Key -eq [ConsoleKey]::Escape)) { break }
      Start-Sleep -Milliseconds 700
      $current = @(Get-ApiEndpoints)
      $signature = (@($current | ForEach-Object { $_.Url }) -join '|')
      if ($signature -ne $lastSignature) {
        Write-Host ''
        Write-Host ("[{0}] Adresse de l API modifiee !" -f (Get-Date -Format 'HH:mm:ss')) -ForegroundColor Magenta
        if ($lastSignature) { Write-Host ("   Avant : {0}" -f ($lastSignature -replace '\|', ', ')) -ForegroundColor DarkGray }
        Show-ApiEndpoints -Endpoints $current
        $lastSignature = $signature
      }
    }
  } else {
    Write-Host '(Entree standard redirigee : surveillance desactivee.)' -ForegroundColor DarkGray
  }
}
Write-Host ''
Write-Host 'Arret de tous les services du projet (Redis, API, frontend)...' -ForegroundColor Yellow
