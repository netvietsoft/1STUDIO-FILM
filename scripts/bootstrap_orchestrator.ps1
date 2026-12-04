param(
    [switch]$DownloadInstaller,
    [string]$WorkspaceRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path,
    [string]$ProjectId = "1studio-factory"
)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

Write-Host "============================================================================" -ForegroundColor Cyan
Write-Host "  NEXTAI SOFTWARE & GAME/APP FACTORY x agent-orchestrator BOOTSTRAP (V2.1.2)" -ForegroundColor Cyan
Write-Host "  Workspace: $WorkspaceRoot" -ForegroundColor Gray
Write-Host "============================================================================" -ForegroundColor Cyan

# 1. Tim kiem binary `ao` hoac Desktop app
function Resolve-AoCli {
    $cmd = Get-Command ao -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }

    $candidates = @(
        "E:\orchestrator\resources\daemon\ao.exe",
        "E:\orchestrator\resources\bin\ao.exe",
        "$env:LOCALAPPDATA\Programs\agent-orchestrator\resources\daemon\ao.exe",
        "$env:LOCALAPPDATA\Programs\agent-orchestrator\resources\bin\ao.exe",
        "$env:LOCALAPPDATA\Programs\agent-orchestrator\ao.exe",
        "$env:LOCALAPPDATA\Programs\Orchestrator\resources\daemon\ao.exe",
        "$env:LOCALAPPDATA\Programs\Orchestrator\resources\bin\ao.exe",
        "$env:USERPROFILE\.ao\bin\ao.exe"
    )

    $shortcutPath = Join-Path ([Environment]::GetFolderPath("Desktop")) "Orchestrator.inc.lnk"
    if (Test-Path $shortcutPath) {
        try {
            $shell = New-Object -ComObject WScript.Shell
            $targetExe = $shell.CreateShortcut($shortcutPath).TargetPath
            if ($targetExe) {
                $installDir = Split-Path -Parent $targetExe
                $candidates = @(
                    (Join-Path $installDir "resources\daemon\ao.exe"),
                    (Join-Path $installDir "resources\bin\ao.exe")
                ) + $candidates
            }
        } catch {}
    }

    foreach ($p in $candidates) {
        if ($p -and (Test-Path $p)) { return $p }
    }
    return $null
}

function Ensure-AoInUserPath {
    param([string]$AoBin)
    $binDir = Split-Path -Parent $AoBin
    if (-not $binDir -or -not (Test-Path $binDir)) { return }

    if ($env:Path -notlike "*$binDir*") {
        $env:Path = "$binDir;$env:Path"
    }

    $userPath = [Environment]::GetEnvironmentVariable("Path", "User")
    $entries = @()
    if ($userPath) {
        $entries = $userPath -split ";" | Where-Object { $_ -and $_.Trim() -ne "" }
    }
    $normBin = $binDir.TrimEnd('\').ToLowerInvariant()
    $already = $entries | Where-Object { $_.TrimEnd('\').ToLowerInvariant() -eq $normBin }
    if (-not $already) {
        $newPath = (($entries + $binDir) -join ";")
        [Environment]::SetEnvironmentVariable("Path", $newPath, "User")
        Write-Host "[OK] Da them vao User PATH: $binDir" -ForegroundColor Green
    }
}

$aoExe = Resolve-AoCli
$installerDir = Join-Path $WorkspaceRoot "SOURCE\installer"
$installerPath = Join-Path $installerDir "agent-orchestrator-win32-x64.exe"
$installerUrl = "https://github.com/OrchestratorInc/agent-orchestrator/releases/latest/download/agent-orchestrator-win32-x64.exe"

if (-not $aoExe) {
    Write-Host "[!] Chua tim thay 'ao' CLI / Orchestrator Desktop tren may." -ForegroundColor Yellow

    $shouldDownload = $DownloadInstaller.IsPresent
    if (-not $shouldDownload) {
        $ans = Read-Host "Ban co muon tu dong tai bo cai Windows chinh thuc ($installerUrl) ngay bay gio khong? [Y/N]"
        if ($ans -match "^[Yy]") {
            $shouldDownload = $true
        }
    }

    if ($shouldDownload) {
        New-Item -ItemType Directory -Force -Path $installerDir | Out-Null
        Write-Host "[*] Dang tai $installerUrl -> $installerPath ..." -ForegroundColor Cyan
        Invoke-WebRequest -Uri $installerUrl -OutFile $installerPath -UseBasicParsing
        Write-Host "[OK] Da tai xong bo cai tai: $installerPath" -ForegroundColor Green
        Start-Process -FilePath $installerPath
        exit 0
    } else {
        Write-Host "Hay cai Orchestrator tu https://github.com/OrchestratorInc/agent-orchestrator/releases/latest roi chay lai." -ForegroundColor Cyan
        exit 0
    }
}

Write-Host "[OK] Tim thay ao CLI tai: $aoExe" -ForegroundColor Green
Ensure-AoInUserPath -AoBin $aoExe

# 2. Kiem tra Daemon (`ao status --json`), neu chua chay thi mo Desktop app
function Test-AoDaemonReady {
    param([string]$AoBin)
    try {
        $raw = (& $AoBin status --json 2>$null) -join "`n"
        if ($LASTEXITCODE -eq 0 -and -not [string]::IsNullOrWhiteSpace($raw)) {
            $parsed = $raw | ConvertFrom-Json
            if (($parsed.state -in @("ready", "running", "healthy")) -or ($parsed.ready -eq "ready")) {
                return $true
            }
        }
    } catch {}
    return $false
}

if (-not (Test-AoDaemonReady -AoBin $aoExe)) {
    Write-Host "[*] Daemon Orchestrator chua chay. Dang khoi dong..." -ForegroundColor Cyan
    $aoDir = Split-Path -Parent $aoExe
    $desktopExe = $null
    $candidateRoots = @(
        (Split-Path -Parent (Split-Path -Parent $aoDir)),
        (Split-Path -Parent $aoDir),
        "E:\orchestrator"
    )
    foreach ($root in $candidateRoots) {
        if ($root) {
            $exePath = Join-Path $root "agent-orchestrator.exe"
            if (Test-Path $exePath) {
                $desktopExe = $exePath
                break
            }
        }
    }

    if ($desktopExe) {
        Write-Host "[*] Dang mo Orchestrator Desktop tai: $desktopExe" -ForegroundColor Cyan
        Start-Process -FilePath $desktopExe | Out-Null
    } else {
        & $aoExe start | Out-Null
    }

    $ready = $false
    for ($i = 0; $i -lt 25; $i++) {
        Start-Sleep -Seconds 2
        if (Test-AoDaemonReady -AoBin $aoExe) {
            $ready = $true
            break
        }
        Write-Host "    Dang cho daemon san sang ($($i + 1)/25)..." -ForegroundColor Gray
    }
    if (-not $ready) {
        Write-Host "[!] Daemon chua phan hoi sau 50 giay. Hay kiem tra Orchestrator Desktop va chay lai script." -ForegroundColor Red
        exit 1
    }
}
Write-Host "[OK] Orchestrator daemon dang hoat dong." -ForegroundColor Green

function Extract-JsonItems {
    param([string]$RawJson, [string[]]$PreferredKeys)
    if ([string]::IsNullOrWhiteSpace($RawJson)) { return @() }
    try {
        $parsed = $RawJson | ConvertFrom-Json
        if ($parsed -is [System.Array]) { return $parsed }
        foreach ($k in $PreferredKeys) {
            if ($null -ne $parsed.$k -and ($parsed.$k -is [System.Array])) {
                return $parsed.$k
            }
        }
        if ($parsed.psobject.Properties.Name -contains "id") { return @($parsed) }
    } catch {}
    return @()
}

# 3. Dang ky Project neu chua co
$projRaw = (& $aoExe project ls --json 2>$null) -join "`n"
$projects = Extract-JsonItems -RawJson $projRaw -PreferredKeys @("projects", "items", "data")
$normTarget = [System.IO.Path]::GetFullPath($WorkspaceRoot).TrimEnd('\').ToLowerInvariant()

$existingProj = $projects | Where-Object {
    ($_.id -eq $ProjectId) -or
    ($_.path -and ([System.IO.Path]::GetFullPath($_.path).TrimEnd('\').ToLowerInvariant() -eq $normTarget))
} | Select-Object -First 1

if (-not $existingProj) {
    Write-Host "[*] Dang dang ky project '$ProjectId' -> $WorkspaceRoot..." -ForegroundColor Cyan
    & $aoExe project add --path $WorkspaceRoot --id $ProjectId --name "NextAI Software & Game/App Factory (VAN-HANH)"
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[!] Dang ky project that bai. Kiem tra lai trang thai Git repo tai $WorkspaceRoot." -ForegroundColor Red
        exit 1
    }
} else {
    if ($existingProj.id) { $ProjectId = $existingProj.id }
    Write-Host "[OK] Project da duoc dang ky voi ID: $ProjectId" -ForegroundColor Green
}

# Tu dong chon AI harness da san sang (uu tien agy -> claude-code -> codex)
$agentRaw = (& $aoExe agent ls --refresh --json 2>$null) -join "`n"
$authorizedIds = @()
try {
    $agentParsed = $agentRaw | ConvertFrom-Json
    if ($agentParsed.authorized) {
        $authorizedIds = @($agentParsed.authorized | ForEach-Object { $_.id })
    }
} catch {}

$selectedAgent = $null
foreach ($pref in @("agy", "claude-code", "codex")) {
    if ($authorizedIds -contains $pref) {
        $selectedAgent = $pref
        break
    }
}
if (-not $selectedAgent -and $authorizedIds.Count -gt 0) {
    $selectedAgent = $authorizedIds[0]
}

# Cau hinh quy tac Project cho Orchestrator & Worker theo Standard V2.1.2
Write-Host "[*] Dong bo cau hinh Project Rules (Standard V2.1.2 - Software & Game/App Only)..." -ForegroundColor Cyan
$setCfgArgs = @(
    "project", "set-config", $ProjectId,
    "--default-branch", "main",
    "--agent-rules-file", "AGENTS.md",
    "--orchestrator-rules-file", "AGENTS.md",
    "--orchestrator-rules", "Đóng vai Agent 0 (CEO-Orchestrator) theo Development Workspace Standard V2.1.2 (chỉ làm Phần mềm & Tái dựng Game/App theo Task.txt): đọc AGENTS.md, Docs/rules.md, PROJECT_ERROR.md, ACQUIREMENTS.md và .ai/ trước khi hành động; phân loại design_impact (Design Gate cho MEDIUM/HIGH); kiểm tra Authorization Gate cho Reconstruction; chia việc song song qua ao spawn (14 vai trò Agent 0->13); kiểm toán qua Agent 13 (PHAN-BIEN/); trình Chủ tịch duyệt qua ao report --needs-input và KE-HOACH-CEO/ESCALATION_CHO_CHU_TICH.json."
)
if ($selectedAgent) {
    Write-Host "[OK] Dat agent mac dinh cho Project: $selectedAgent (Authorized: $($authorizedIds -join ', '))" -ForegroundColor Green
    $setCfgArgs += @("--orchestrator-agent", $selectedAgent, "--worker-agent", $selectedAgent)
}
& $aoExe @setCfgArgs | Out-Null

# 4. Tao 4 Project Cues chuan Software & Game/App Reconstruction (Khong trung lap)
$cueRaw = (& $aoExe cue list --project $ProjectId --json 2>$null) -join "`n"
$existingCues = Extract-JsonItems -RawJson $cueRaw -PreferredKeys @("cues", "items", "data")
$existingCueNames = @($existingCues | ForEach-Object { $_.name })

$desiredCues = @(
    @{
        name = "1. Phat trien Phan mem / Tinh nang moi (Standard V2.1.2)"
        kind = "prompt"
        value = "Thực thi skill .agents/skills/software-product-delivery/SKILL.md (V2.2.0): chia việc 6 trạm độc lập qua node scripts/1company-orchestrate.mjs spawn-pipeline (cấm single-agent làm trọn gói), lập Market Benchmark >=3 đối thủ, áp dụng Design Mode Light-First (Hallmark/Interface-Design/Impeccable), dựng CMS đủ 10 phân hệ và qua 10 cổng Agent 13."
    },
    @{
        name = "2. Tai dung (Rea) Game/App sang NextAI (Task.txt + Phase 00-20)"
        kind = "prompt"
        value = "Thực thi skill .agents/skills/game-app-reconstruction/SKILL.md (V2.2.0): chạy 6 trạm độc lập qua 1company-orchestrate.mjs, đối chuẩn Source Parity >=90% + >=3 đối thủ thị trường, thiết kế Light-First bằng Hallmark/Interface-Design/Impeccable + Banana AI Image, dựng CMS đủ 10 phân hệ, sạch brand com.nextai.solution, khóa AdMob Test 3940256099942544, test Playwright+DevTools+AVD và qua 10 cổng Agent 13."
    },
    @{
        name = "3. Phan bien doi khang & Kiem dinh QA (Agent 13 - PHAN-BIEN)"
        kind = "prompt"
        value = "Đóng vai Agent 13 (Adversary Auditor V2.2.0) thực thi skill .agents/skills/adversary-qa-gate/SKILL.md: chạy node scripts/verify.mjs và node scripts/1company-orchestrate.mjs audit-gates <dir>, kiểm đủ 10/10 cổng (Multi-Agent Proof, Benchmark, Anti-Slop, 10-Module CMS, Playwright/Banana, Brand/AdMob) và báo cáo trung thực qua ao report."
    },
    @{
        name = "4. Kiem tra Workspace & Project Memory (Node.js)"
        kind = "command"
        value = "node scripts/verify.mjs"
    },
    @{
        name = "5. Doi chuan Ma nguon & Doi thu Thi truong (Agent 1 Benchmark)"
        kind = "prompt"
        value = "Thực thi .agents/skills/market-benchmark-and-parity/SKILL.md: đối chiếu 1-1 mã nguồn gốc (>=90% parity) và phân tích tối thiểu 3 đối thủ đầu ngành bằng search_web + competitor-profiling, xuất Docs/Benchmarks/SO_SANH_THI_TRUONG_VA_NGUON_GOC.md và .ai/benchmarks/benchmark-report.json."
    },
    @{
        name = "6. Thiet ke chong AI Slop & Kiem tra CMS 10 Phan he (V2.2.0)"
        kind = "prompt"
        value = "Thực thi .agents/skills/design-mode/SKILL.md + .agents/skills/production-cms-standard/SKILL.md: nạp Hallmark/Interface-Design/Impeccable/UI-UX-Pro-Max, thiết kế Light-First sạch đẹp (cấm dark mode lem nhem mặc định), sinh ảnh thật bằng Banana AI, chạy sloplint --render và đảm bảo CMS đạt đủ 10/10 phân hệ quản trị M01..M10."
    }
)

foreach ($cue in $desiredCues) {
    if ($existingCueNames -contains $cue.name) {
        Write-Host "[SKIP] Cue da ton tai: $($cue.name)" -ForegroundColor Gray
        continue
    }
    Write-Host "[+] Tao Project Cue: $($cue.name)" -ForegroundColor Cyan
    if ($cue.kind -eq "prompt") {
        & $aoExe cue create --project $ProjectId --name $cue.name --prompt $cue.value --json | Out-Null
    } else {
        & $aoExe cue create --project $ProjectId --name $cue.name --command $cue.value --json | Out-Null
    }
}

# 5. Tao 2 lich tu hanh dinh ky voi --kind worker (chong loi ket ERR-20261124-001)
$autoRaw = (& $aoExe automation list --project $ProjectId --json 2>$null) -join "`n"
$existingAutos = Extract-JsonItems -RawJson $autoRaw -PreferredKeys @("automations", "items", "data")
$existingAutoNames = @($existingAutos | ForEach-Object { if ($_.displayName) { $_.displayName } else { $_.name } })

$desiredAutomations = @(
    @{
        name = "Ca sang 08:00 - Quet Task & Kiem tra Workspace"
        cron = "0 8 * * *"
        prompt = "Đọc TIER 0 (AGENTS.md, Docs/rules.md, PROJECT_ERROR.md, ACQUIREMENTS.md, UPDATETODOS.md, .ai/state.json), chạy node scripts/verify.mjs, rà soát NHIEM-VU/ và NHIEM-VU-LAM-LAI/ xem có task phần mềm hoặc tái dựng Game/App nào sẵn sàng xử lý không, báo cáo qua ao report."
    },
    @{
        name = "Ca toi 20:30 - Kiem dinh Agent 13 & Tong ket"
        cron = "30 20 * * *"
        prompt = "Đóng vai Agent 13 chạy skill .agents/skills/adversary-qa-gate/SKILL.md (node scripts/verify.mjs & scan-ads), rà soát PROJECT_ERROR.md, ACQUIREMENTS.md, PHAN-BIEN/SO-CAI-DOI-KHANG/LEDGER_DOI_KHANG.json và báo cáo tổng kết trong ngày qua ao report --done (hoặc --needs-input nếu có Escalation cho Chủ tịch)."
    }
)

foreach ($auto in $desiredAutomations) {
    if ($existingAutoNames -contains $auto.name) {
        Write-Host "[SKIP] Automation da ton tai: $($auto.name)" -ForegroundColor Gray
        continue
    }
    Write-Host "[+] Tao Lich Tu Hanh ($($auto.cron) Asia/Ho_Chi_Minh, worker): $($auto.name)" -ForegroundColor Cyan
    & $aoExe automation create `
        --project $ProjectId `
        --name $auto.name `
        --prompt $auto.prompt `
        --cron $auto.cron `
        --timezone "Asia/Ho_Chi_Minh" `
        --kind worker `
        --json | Out-Null
}

Write-Host "============================================================================" -ForegroundColor Green
Write-Host "  HOAN TAT TICH HOP ORCHESTRATOR (STANDARD V2.1.2 - SOFTWARE & GAME/APP)!" -ForegroundColor Green
Write-Host "  - Project ID: $ProjectId"
Write-Host "  - Chay kiem dinh nhanh: node scripts/verify.mjs"
Write-Host "============================================================================" -ForegroundColor Green
