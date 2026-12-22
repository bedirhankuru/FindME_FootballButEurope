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
$m = [regex]::Match($raw, '(?s)window\.FOOTBALL_DATA\s*=\s*(\{.*\})\s*;?\s*$')
if (-not $m.Success) {
    Write-Host 'HATA: players.js formati beklenmedik.'
    exit 1
}

# JS nesne literalini JSON'a cevir (ust seviye anahtarlar tirnaksiz)
$json = $m.Groups[1].Value
$json = [regex]::Replace($json, '(?m)^(\s*)(source|competition|generatedAt|clubs|players)\s*:', '$1"$2":')

try {
    $data = $json | ConvertFrom-Json
} catch {
    Write-Host ('HATA: JSON parse edilemedi: ' + $_.Exception.Message)
    exit 1
}

$players = @($data.players)
$clubs = $data.clubs

Write-Host ('Kaynak       : ' + $data.source)
Write-Host ('Turnuva      : ' + $data.competition)
Write-Host ('Uretim tarihi: ' + $data.generatedAt)
Write-Host ('Takim sayisi : ' + @($clubs.PSObject.Properties).Count)
Write-Host ('Oyuncu sayisi: ' + $players.Count)
Write-Host ''

$problems = New-Object System.Collections.Generic.List[string]
$perClub = @{}
$seenIds = @{}

foreach ($prop in $clubs.PSObject.Properties) { $perClub[$prop.Name] = 0 }

foreach ($p in $players) {
    if ($seenIds.ContainsKey([string]$p.id)) { $problems.Add(('Tekrarlanan oyuncu id: ' + $p.id + ' (' + $p.name + ')')) }
    $seenIds[[string]$p.id] = $true

    if (-not $clubs.PSObject.Properties[$p.club]) {
        $problems.Add(('Bilinmeyen takim: ' + $p.club + ' (' + $p.name + ')'))
    } else {
        $perClub[$p.club] = 1 + [int]$perClub[$p.club]
    }

    $imgPath = Join-Path $root ($p.img -replace '/', '\')
    if (-not (Test-Path $imgPath)) {
        $problems.Add(('Fotograf yok: ' + $p.img + ' (' + $p.name + ')'))
    } elseif ((Get-Item $imgPath).Length -lt 2000) {
        $problems.Add(('Fotograf bozuk olabilir (kucuk dosya): ' + $p.img))
    }

    if ($p.img -notmatch ('^img_players/' + [regex]::Escape([string]$p.id) + '\.(jpg|png|webp)$')) {
        $problems.Add(('Fotograf adi id ile uyusmuyor: ' + $p.img + ' (' + $p.id + ')'))
    }

    $flagPath = Join-Path $root ('img_countries\' + $p.country + '.png')
    if (-not (Test-Path $flagPath)) {
        $problems.Add(('Bayrak yok: ' + $p.country + ' (' + $p.name + ')'))
    }

    if ([string]::IsNullOrWhiteSpace($p.name)) { $problems.Add(('Isim bos: id ' + $p.id)) }
    if (@('R', 'L', 'B') -notcontains [string]$p.foot) { $problems.Add(('Gecersiz ayak: ' + $p.foot + ' (' + $p.name + ')')) }
    if ([string]::IsNullOrWhiteSpace($p.pos)) { $problems.Add(('Mevki bos: ' + $p.name)) }
    if ([string]::IsNullOrWhiteSpace($p.tmUrl)) { $problems.Add(('tmUrl bos: ' + $p.name)) }
    if ($p.name -match '<|>|&') { $problems.Add(('Isimde HTML kacis dizisi olabilir: ' + $p.name)) }
}

# Takim logolari
foreach ($prop in $clubs.PSObject.Properties) {
    $c = $prop.Value
    $logoPath = Join-Path $root ([string]$c.logo -replace '/', '\')
    if (-not (Test-Path $logoPath)) {
        $problems.Add(('Takim logosu yok: ' + $c.logo + ' (' + $prop.Name + ')'))
    }
}

# Takim bazinda oyuncu sayilari
Write-Host '--- Takim bazinda oyuncu sayilari ---'
foreach ($prop in ($clubs.PSObject.Properties | Sort-Object Name)) {
    $cnt = [int]$perClub[$prop.Name]
    $line = '{0,-22} {1,3}  {2}' -f $prop.Name, $cnt, $prop.Value.name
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

# Mevki / ayak / ulke dagilimi
Write-Host ''
Write-Host '--- Dagilim ---'
Write-Host ('Pozisyon: ' + (($players | Group-Object pos | Sort-Object Name | ForEach-Object { '{0}:{1}' -f $_.Name, $_.Count }) -join '  '))
Write-Host ('Ayak    : ' + (($players | Group-Object foot | Sort-Object Name | ForEach-Object { '{0}:{1}' -f $_.Name, $_.Count }) -join '  '))
Write-Host ('Ulke    : ' + @($players | Group-Object country).Count + ' farkli ulke')

# Kullanilmayan (veri setinde olmayan) fotograflar
$used = @{}
foreach ($p in $players) { $used[[System.IO.Path]::GetFileName([string]$p.img)] = $true }
$orphans = @(Get-ChildItem (Join-Path $root 'img_players') -File | Where-Object { -not $used.ContainsKey($_.Name) })
if ($orphans.Count -gt 0) {
    Write-Host ''
    Write-Host ('--- Veri setinde olmayan fotograf dosyalari: ' + $orphans.Count + ' ---')
    $orphans | Select-Object -First 10 | ForEach-Object { Write-Host ('  ' + $_.Name) }
}

Write-Host ''
if ($problems.Count -eq 0) {
    Write-Host ('SONUC: Sorun yok. ' + $players.Count + ' oyuncu, ' + @($clubs.PSObject.Properties).Count + ' takim dogrulandi.')
} else {
    Write-Host ('SONUC: ' + $problems.Count + ' sorun bulundu:')
    $problems | Select-Object -First 60 | ForEach-Object { Write-Host ('  - ' + $_) }
}
