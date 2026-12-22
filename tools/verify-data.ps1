#requires -Version 5.1
<#
    FindME Football - veri dogrulama scripti
    data/players.js ve img_players/img_countries/uclTeams_img tutarliligini kontrol eder.
#>
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$root = Split-Path -Parent $PSScriptRoot
$dataFile = Join-Path $root 'data\players.js'

if (-not (Test-Path $dataFile)) {
    Write-Host 'HATA: data/players.js bulunamadi.'
    exit 1
}

$raw = [System.IO.File]::ReadAllText($dataFile, [System.Text.Encoding]::UTF8)
if ($raw -notmatch 'window\.FOOTBALL_DATA\s*=\s*(\{.*\})\s*;?\s*$') {
    if ($raw -notmatch '(?s)window\.FOOTBALL_DATA\s*=\s*(\{.*\})') {
        Write-Host 'HATA: players.js formati beklenmedik.'
        exit 1
    }
}

try {
    $data = Invoke-Expression $Matches[1]
} catch {
    Write-Host ('HATA: JSON parse edilemedi: ' + $_.Exception.Message)
    exit 1
}

$players = @($data.players)
$clubs = $data.clubs

Write-Host ('Kaynak       : ' + $data.source)
Write-Host ('Turnuva      : ' + $data.competition)
Write-Host ('Uretim tarihi: ' + $data.generatedAt)
Write-Host ('Takim sayisi : ' + @($clubs.Keys).Count)
Write-Host ('Oyuncu sayisi: ' + $players.Count)
Write-Host ''

$problems = New-Object System.Collections.Generic.List[string]
$perClub = @{}
$seenIds = @{}
$missingImages = 0

foreach ($clubKey in ($clubs.Keys | Sort-Object)) {
    $perClub[$clubKey] = 0
}

foreach ($p in $players) {
    if ($seenIds.ContainsKey($p.id)) { $problems.Add(('Tekrarlanan oyuncu id: ' + $p.id + ' (' + $p.name + ')')) }
    $seenIds[$p.id] = $true

    if (-not $clubs.ContainsKey($p.club)) {
        $problems.Add(('Bilinmeyen takim: ' + $p.club + ' (' + $p.name + ')'))
    } else {
        $perClub[$p.club] = 1 + [int]$perClub[$p.club]
    }

    $imgPath = Join-Path $root ($p.img -replace '/', '\')
    if (-not (Test-Path $imgPath)) {
        $problems.Add(('Fotograf yok: ' + $p.img + ' (' + $p.name + ')'))
        $missingImages++
    } elseif ((Get-Item $imgPath).Length -lt 2000) {
        $problems.Add(('Fotograf bozuk olabilir (kucuk dosya): ' + $p.img))
    }

    $flagPath = Join-Path $root ('img_countries\' + $p.country + '.png')
    if (-not (Test-Path $flagPath)) {
        $problems.Add(('Bayrak yok: ' + $p.country + ' (' + $p.name + ')'))
    }

    if ([string]::IsNullOrWhiteSpace($p.name)) { $problems.Add(('Isim bos: id ' + $p.id)) }
    if ($p.foot -notin @('R', 'L', 'B')) { $problems.Add(('Gecersiz ayak: ' + $p.foot + ' (' + $p.name + ')')) }
    if ([string]::IsNullOrWhiteSpace($p.pos)) { $problems.Add(('Mevki bos: ' + $p.name)) }
    if ([string]::IsNullOrWhiteSpace($p.tmUrl)) { $problems.Add(('tmUrl bos: ' + $p.name)) }
}

# Takim logolari
foreach ($clubKey in ($clubs.Keys | Sort-Object)) {
    $c = $clubs[$clubKey]
    $logoPath = Join-Path $root ($c.logo -replace '/', '\')
    if (-not (Test-Path $logoPath)) {
        $problems.Add(('Takim logosu yok: ' + $c.logo + ' (' + $clubKey + ')'))
    }
}

# Takim bazinda oyuncu sayilari
Write-Host '--- Takim bazinda oyuncu sayilari ---'
foreach ($clubKey in ($clubs.Keys | Sort-Object)) {
    $cnt = [int]$perClub[$clubKey]
    $c = $clubs[$clubKey]
    $line = '{0,-22} {1,2}  {2}' -f $clubKey, $cnt, $c.name
    if ($cnt -eq 0) { $line += '   <-- OYUNCU YOK' }
    Write-Host $line
}

# Ayni isimli oyuncular (bilgi amacli)
$nameGroups = $players | Group-Object -Property name | Where-Object { $_.Count -gt 1 }
if ($nameGroups) {
    Write-Host ''
    Write-Host '--- Ayni isimli oyuncular ---'
    foreach ($g in $nameGroups) {
        Write-Host ('  ' + $g.Name + ' x' + $g.Count + ' -> ' + (($g.Group | ForEach-Object { '{0} ({1})' -f $_.club, $_.id }) -join ', '))
    }
}

# Mevki / ayak dagilimi
Write-Host ''
Write-Host '--- Dagilim ---'
Write-Host ('Pozisyon: ' + (($players | Group-Object pos | Sort-Object Name | ForEach-Object { '{0}:{1}' -f $_.Name, $_.Count }) -join '  '))
Write-Host ('Ayak    : ' + (($players | Group-Object foot | Sort-Object Name | ForEach-Object { '{0}:{1}' -f $_.Name, $_.Count }) -join '  '))

Write-Host ''
if ($problems.Count -eq 0) {
    Write-Host ('SONUC: Sorun yok. ' + $players.Count + ' oyuncu, ' + @($clubs.Keys).Count + ' takim dogrulandi.')
} else {
    Write-Host ('SONUC: ' + $problems.Count + ' sorun bulundu:')
    $problems | Select-Object -First 60 | ForEach-Object { Write-Host ('  - ' + $_) }
}
