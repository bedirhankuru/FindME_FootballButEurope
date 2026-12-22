#requires -Version 5.1
<#
    FindME Football - Transfermarkt veri toplama scripti
    -----------------------------------------------------
    Transfermarkt dogrudan bot korumasi (AWS WAF) ile engellendigi icin
    sayfalar r.jina.ai proxy'si uzerinden okunur ve tools/cache/ altinda
    onbelleklenir. Script tekrar calistirildiginda onbellekteki sayfalari
    kullanir; yarim kalan calismalar kaldigi yerden devam eder.

    Kullanim:
        powershell -ExecutionPolicy Bypass -File tools\fetch-data.ps1
            (varsayilan: 36 takimin uygun TUM kadro oyunculari)
        powershell -ExecutionPolicy Bypass -File tools\fetch-data.ps1 -PerClub 10
            (takim basina en degerli 10 oyuncu ile sinirla)
        powershell -ExecutionPolicy Bypass -File tools\fetch-data.ps1 -OnlyClub barcelona -PerClub 2

    Cikti:
        data/players.js      -> window.FOOTBALL_DATA (uygulama tarafindan okunur)
        img_players/<id>.jpg -> oyuncu fotograflari
#>
param(
    # 0 = takimdaki uygun tum oyuncular; >0 ise takim basina en degerli o kadar oyuncu
    [int]$PerClub = 0,
    [string]$OnlyClub = '',
    [int]$MinMarketValueM = 0,
    [switch]$SquadsOnly,
    [switch]$SkipImages
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$toolsDir  = $PSScriptRoot
$rootDir   = Split-Path -Parent $toolsDir
$cacheDir  = Join-Path $toolsDir 'cache'
$squadDir  = Join-Path $cacheDir 'squads'
$profDir   = Join-Path $cacheDir 'profiles'
$imgDir    = Join-Path $rootDir 'img_players'
$dataDir   = Join-Path $rootDir 'data'
$logFile   = Join-Path $cacheDir 'fetch.log'

foreach ($d in @($cacheDir, $squadDir, $profDir, $imgDir, $dataDir)) {
    if (-not (Test-Path $d)) { New-Item -ItemType Directory -Force -Path $d | Out-Null }
}

$script:lastRequest = [datetime]::MinValue
$script:requestCount = 0

function Write-Log {
    param([string]$Message)
    $line = '[{0}] {1}' -f (Get-Date -Format 'HH:mm:ss'), $Message
    Write-Host $line
    # Baska bir surec log dosyasini okurken kisa sureli kilit hatasi olabilir; tekrar dene
    for ($i = 0; $i -lt 6; $i++) {
        try {
            Add-Content -Path $logFile -Value $line -Encoding UTF8 -ErrorAction Stop
            break
        } catch {
            Start-Sleep -Milliseconds 150
        }
    }
}

# ---------------------------------------------------------------------------
# 2026/27 UEFA Champions League takimlari (Transfermarkt katilimci listesi)
# key = uygulamadaki takim anahtari, logo = uclTeams_img icindeki dosya adi
# ---------------------------------------------------------------------------
$clubs = @(
    @{ key = 'manchester-city';      name = 'Manchester City';      logo = 'manchester-city';      url = 'https://www.transfermarkt.com/manchester-city/startseite/verein/281' },
    @{ key = 'paris-saint-germain';  name = 'Paris Saint-Germain';  logo = 'paris-saint-germain';  url = 'https://www.transfermarkt.com/fc-paris-saint-germain/startseite/verein/583' },
    @{ key = 'barcelona';            name = 'Barcelona';            logo = 'barcelona';            url = 'https://www.transfermarkt.com/fc-barcelona/startseite/verein/131' },
    @{ key = 'arsenal';              name = 'Arsenal';              logo = 'arsenal';              url = 'https://www.transfermarkt.com/fc-arsenal/startseite/verein/11' },
    @{ key = 'liverpool';            name = 'Liverpool';            logo = 'liverpool';            url = 'https://www.transfermarkt.com/fc-liverpool/startseite/verein/31' },
    @{ key = 'bayern-munchen';       name = 'Bayern Munich';        logo = 'bayern-munchen';       url = 'https://www.transfermarkt.com/fc-bayern-munchen/startseite/verein/27' },
    @{ key = 'atletico-madrid';      name = 'Atletico Madrid';      logo = 'atletico-madrid';      url = 'https://www.transfermarkt.com/atletico-madrid/startseite/verein/13' },
    @{ key = 'borussia-dortmund';    name = 'Borussia Dortmund';    logo = 'borussia-dortmund';    url = 'https://www.transfermarkt.com/borussia-dortmund/startseite/verein/16' },
    @{ key = 'como-1907';            name = 'Como';                 logo = 'como-1907';            url = 'https://www.transfermarkt.com/como-1907/startseite/verein/1047' },
    @{ key = 'rb-leipzig';           name = 'RB Leipzig';           logo = 'rb-leipzig';           url = 'https://www.transfermarkt.com/rasenballsport-leipzig/startseite/verein/23826' },
    @{ key = 'roma';                 name = 'Roma';                 logo = 'roma';                 url = 'https://www.transfermarkt.com/as-rom/startseite/verein/12' },
    @{ key = 'napoli';               name = 'Napoli';               logo = 'napoli';               url = 'https://www.transfermarkt.com/ssc-neapel/startseite/verein/6195' },
    @{ key = 'sporting-cp';          name = 'Sporting CP';          logo = 'sporting-cp';          url = 'https://www.transfermarkt.com/sporting-lissabon/startseite/verein/336' },
    @{ key = 'villarreal';           name = 'Villarreal';           logo = 'villarreal';           url = 'https://www.transfermarkt.com/fc-villarreal/startseite/verein/1050' },
    @{ key = 'vfb-stuttgart';        name = 'Stuttgart';            logo = 'vfb-stuttgart';        url = 'https://www.transfermarkt.com/vfb-stuttgart/startseite/verein/79' },
    @{ key = 'galatasaray';          name = 'Galatasaray';          logo = 'galatasaray';          url = 'https://www.transfermarkt.com/galatasaray-istanbul/startseite/verein/141' },
    @{ key = 'psv';                  name = 'PSV Eindhoven';        logo = 'psv';                  url = 'https://www.transfermarkt.com/psv-eindhoven/startseite/verein/383' },
    @{ key = 'lille';                name = 'Lille';                logo = 'lille';                url = 'https://www.transfermarkt.com/losc-lille/startseite/verein/1082' },
    @{ key = 'real-betis';           name = 'Real Betis';           logo = 'real-betis';           url = 'https://www.transfermarkt.com/real-betis-sevilla/startseite/verein/150' },
    @{ key = 'club-brugge';          name = 'Club Brugge';          logo = 'club-brugge';          url = 'https://www.transfermarkt.com/fc-brugge/startseite/verein/2282' },
    @{ key = 'fenerbahce';           name = 'Fenerbahce';           logo = 'fenerbahce';           url = 'https://www.transfermarkt.com/fenerbahce-istanbul/startseite/verein/36' },
    @{ key = 'feyenoord';            name = 'Feyenoord';            logo = 'feyenoord';            url = 'https://www.transfermarkt.com/feyenoord-rotterdam/startseite/verein/234' },
    @{ key = 'rc-lens';              name = 'Lens';                 logo = 'rc-lens';              url = 'https://www.transfermarkt.com/rc-lens/startseite/verein/826' },
    @{ key = 'aek-athens';           name = 'AEK Athens';           logo = 'aek-athens';           url = 'https://www.transfermarkt.com/aek-athen/startseite/verein/2441' },
    @{ key = 'bodo-glimt';           name = 'Bodo/Glimt';           logo = 'bodo-glimt';           url = 'https://www.transfermarkt.com/fk-bodo-glimt/startseite/verein/501' },
    @{ key = 'viking';               name = 'Viking';               logo = 'viking';               url = 'https://www.transfermarkt.com/viking-stavanger/startseite/verein/239' },
    @{ key = 'sabah';                name = 'Sabah';                logo = 'sabah';                url = 'https://www.transfermarkt.com/sabah-fk/startseite/verein/63993' },
    @{ key = 'real-madrid';          name = 'Real Madrid';          logo = 'real-madrid';          url = 'https://www.transfermarkt.com/real-madrid/startseite/verein/418' },
    @{ key = 'manchester-united';    name = 'Manchester United';    logo = 'manchester-united';    url = 'https://www.transfermarkt.com/manchester-united/startseite/verein/985' },
    @{ key = 'inter';                name = 'Inter';                logo = 'inter';                url = 'https://www.transfermarkt.com/inter-mailand/startseite/verein/46' },
    @{ key = 'aston-villa';          name = 'Aston Villa';          logo = 'aston-villa';          url = 'https://www.transfermarkt.com/aston-villa/startseite/verein/405' },
    @{ key = 'fc-porto';             name = 'Porto';                logo = 'fc-porto';             url = 'https://www.transfermarkt.com/fc-porto/startseite/verein/720' },
    @{ key = 'shakhtar';             name = 'Shakhtar Donetsk';     logo = 'shakhtar';             url = 'https://www.transfermarkt.com/shakhtar-donetsk/startseite/verein/660' },
    @{ key = 'slavia-praha';         name = 'Slavia Praha';         logo = 'slavia-praha';         url = 'https://www.transfermarkt.com/sk-slavia-prag/startseite/verein/62' },
    @{ key = 'lask';                 name = 'LASK';                 logo = 'lask';                 url = 'https://www.transfermarkt.com/lask/startseite/verein/413' },
    @{ key = 's-bratislava';         name = 'Slovan Bratislava';    logo = 's-bratislava';         url = 'https://www.transfermarkt.com/slovan-bratislava/startseite/verein/540' }
)

# Transfermarkt milliyet adi -> img_countries icindeki ISO dosya adi
$countryMap = @{
    'Albania' = 'al'; 'Algeria' = 'dz'; 'Angola' = 'ao'; 'Argentina' = 'ar'; 'Armenia' = 'am';
    'Australia' = 'au'; 'Austria' = 'at'; 'Azerbaijan' = 'az'; 'Belarus' = 'by'; 'Belgium' = 'be';
    'Benin' = 'bj'; 'Bolivia' = 'bo'; 'Bosnia and Herzegovina' = 'ba'; 'Bosnia-Herzegovina' = 'ba';
    'Brazil' = 'br'; 'Bulgaria' = 'bg'; 'Burkina Faso' = 'bf'; 'Burundi' = 'bi'; 'Cameroon' = 'cm';
    'Canada' = 'ca'; 'Cape Verde' = 'cv'; 'Central African Republic' = 'cf'; 'Chad' = 'td';
    'Chile' = 'cl'; 'China' = 'cn'; 'Colombia' = 'co'; 'Comoros' = 'km'; 'Congo' = 'cg';
    'DR Congo' = 'cd'; 'Costa Rica' = 'cr'; 'Croatia' = 'hr'; 'Curacao' = 'cw'; 'Cyprus' = 'cy';
    'Czech Republic' = 'cz'; 'Czechia' = 'cz'; 'Denmark' = 'dk'; 'Dominican Republic' = 'do';
    'Ecuador' = 'ec'; 'Egypt' = 'eg'; 'El Salvador' = 'sv'; 'England' = 'gb-eng';
    'Equatorial Guinea' = 'gq'; 'Estonia' = 'ee'; 'Ethiopia' = 'et'; 'Finland' = 'fi'; 'France' = 'fr';
    'Gabon' = 'ga'; 'Gambia' = 'gm'; 'Georgia' = 'ge'; 'Germany' = 'de'; 'Ghana' = 'gh';
    'Greece' = 'gr'; 'Grenada' = 'gd'; 'Guatemala' = 'gt'; 'Guinea' = 'gn'; 'Guinea-Bissau' = 'gw';
    'Guyana' = 'gy'; 'Haiti' = 'ht'; 'Honduras' = 'hn'; 'Hong Kong' = 'hk'; 'Hungary' = 'hu';
    'Iceland' = 'is'; 'India' = 'in'; 'Indonesia' = 'id'; 'Iran' = 'ir'; 'Iraq' = 'iq';
    'Ireland' = 'ie'; 'Republic of Ireland' = 'ie'; 'Israel' = 'il'; 'Italy' = 'it';
    'Ivory Coast' = 'ci'; 'Cote d''Ivoire' = 'ci'; 'Jamaica' = 'jm'; 'Japan' = 'jp'; 'Jordan' = 'jo';
    'Kazakhstan' = 'kz'; 'Kenya' = 'ke'; 'Kosovo' = 'xk'; 'Kyrgyzstan' = 'kg'; 'Latvia' = 'lv';
    'Lebanon' = 'lb'; 'Liberia' = 'lr'; 'Libya' = 'ly'; 'Lithuania' = 'lt'; 'Luxembourg' = 'lu';
    'Madagascar' = 'mg'; 'Malawi' = 'mw'; 'Mali' = 'ml'; 'Malta' = 'mt'; 'Mauritania' = 'mr';
    'Mauritius' = 'mu'; 'Mexico' = 'mx'; 'Moldova' = 'md'; 'Montenegro' = 'me'; 'Morocco' = 'ma';
    'Mozambique' = 'mz'; 'Namibia' = 'na'; 'Netherlands' = 'nl'; 'New Zealand' = 'nz'; 'Niger' = 'ne';
    'Nigeria' = 'ng'; 'North Macedonia' = 'mk'; 'North Korea' = 'kp'; 'Northern Ireland' = 'gb-nir';
    'Norway' = 'no'; 'Oman' = 'om'; 'Pakistan' = 'pk'; 'Palestine' = 'ps'; 'Panama' = 'pa';
    'Papua New Guinea' = 'pg'; 'Paraguay' = 'py'; 'Peru' = 'pe'; 'Poland' = 'pl'; 'Portugal' = 'pt';
    'Puerto Rico' = 'pr'; 'Qatar' = 'qa'; 'Romania' = 'ro'; 'Russia' = 'ru'; 'Rwanda' = 'rw';
    'Saudi Arabia' = 'sa'; 'Scotland' = 'gb-sct'; 'Senegal' = 'sn'; 'Serbia' = 'rs';
    'Sierra Leone' = 'sl'; 'Slovakia' = 'sk'; 'Slovenia' = 'si'; 'Somalia' = 'so';
    'South Africa' = 'za'; 'South Korea' = 'kr'; 'Korea, South' = 'kr'; 'Spain' = 'es';
    'Suriname' = 'sr'; 'Sweden' = 'se'; 'Switzerland' = 'ch'; 'Syria' = 'sy'; 'Taiwan' = 'tw';
    'Tanzania' = 'tz'; 'Thailand' = 'th'; 'Togo' = 'tg'; 'Trinidad and Tobago' = 'tt';
    'Tunisia' = 'tn'; 'Turkey' = 'tr'; 'Turkiye' = 'tr'; 'Uganda' = 'ug'; 'Ukraine' = 'ua';
    'United Arab Emirates' = 'ae'; 'United States' = 'us'; 'Uruguay' = 'uy'; 'Uzbekistan' = 'uz';
    'Venezuela' = 've'; 'Vietnam' = 'vn'; 'Wales' = 'gb-wls'; 'Zambia' = 'zm'; 'Zimbabwe' = 'zw';
    'Aruba' = 'aw'; 'Barbados' = 'bb'; 'Cuba' = 'cu'; 'Eritrea' = 'er'; 'French Guiana' = 'gf';
    'Guadeloupe' = 'gp'; 'Martinique' = 'mq'; 'Philippines' = 'ph'; 'St. Kitts & Nevis' = 'kn';
    'The Gambia' = 'gm'; 'St. Kitts and Nevis' = 'kn'; 'Congo DR' = 'cd'
}

# Transfermarkt mevki adi -> kisa kod
$posMap = @{
    'Goalkeeper' = 'GK'; 'Centre-Back' = 'CB'; 'Left-Back' = 'LB'; 'Right-Back' = 'RB';
    'Defensive Midfield' = 'DM'; 'Central Midfield' = 'CM'; 'Attacking Midfield' = 'AM';
    'Left Midfield' = 'LM'; 'Right Midfield' = 'RM'; 'Left Winger' = 'LW'; 'Right Winger' = 'RW';
    'Centre-Forward' = 'ST'; 'Second Striker' = 'SS'; 'Striker' = 'ST'; 'Attack' = 'FW';
    'Midfield' = 'MF'; 'Defender' = 'DF'; 'Forward' = 'FW'
}
$posNameList = @($posMap.Keys | Sort-Object { $_.Length } -Descending)

function Test-ValidPage {
    param([string]$Text)
    if (-not $Text -or $Text.Length -lt 500) { return $false }
    if ($Text -notmatch 'Markdown Content:') { return $false }
    if ($Text -match 'The request could not be satisfied|403 ERROR|Request blocked|Target URL returned error|Too Many Requests|429 ERROR|Access Denied') { return $false }
    return $true
}

# Turkce/aksanli karakterleri ASCII'ye cevirir (ulke adi eslestirmesi icin)
function Get-AsciiText {
    param([string]$Text)
    if (-not $Text) { return '' }
    $decomposed = $Text.Normalize([System.Text.NormalizationForm]::FormD)
    $sb = New-Object System.Text.StringBuilder
    foreach ($ch in $decomposed.ToCharArray()) {
        $cat = [System.Globalization.CharUnicodeInfo]::GetUnicodeCategory($ch)
        if ($cat -ne [System.Globalization.UnicodeCategory]::NonSpacingMark) {
            [void]$sb.Append($ch)
        }
    }
    $ascii = $sb.ToString()
    $ascii = $ascii.Replace([string][char]0x00F8, 'o').Replace([string][char]0x0142, 'l').Replace([string][char]0x0111, 'd')
    return $ascii
}

function Test-ImageFile {
    param([string]$Path)
    # Yarim/bozuk indirilmis gorselleri yakalar (kucuk dosya, eksik JPEG/PNG sonu)
    try {
        if (-not (Test-Path $Path)) { return $false }
        $len = (Get-Item $Path).Length
        if ($len -lt 2000) { return $false }
        if ($Path -match '\.png$') {
            $fs = [System.IO.File]::OpenRead($Path)
            try {
                $tailSize = [int][Math]::Min(32, $len)
                [void]$fs.Seek(-$tailSize, [System.IO.SeekOrigin]::End)
                $buf = New-Object byte[] $tailSize
                [void]$fs.Read($buf, 0, $tailSize)
            } finally { $fs.Close() }
            $tailText = [System.Text.Encoding]::ASCII.GetString($buf)
            return ($tailText -match 'IEND')
        }
        if ($Path -match '\.(jpg|jpeg)$') {
            $fs = [System.IO.File]::OpenRead($Path)
            try {
                [void]$fs.Seek(-2, [System.IO.SeekOrigin]::End)
                $buf = New-Object byte[] 2
                [void]$fs.Read($buf, 0, 2)
            } finally { $fs.Close() }
            return ($buf[0] -eq 0xFF -and $buf[1] -eq 0xD9)
        }
        return $true
    } catch {
        return $false
    }
}

function Invoke-Curl {
    param([string[]]$Arguments)
    # curl stderr yazdiginda PowerShell 5.1'in hata firlatmasini engelle
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        $out = & curl.exe @Arguments 2>$null
        return (($out | Out-String).Trim())
    } finally {
        $ErrorActionPreference = $prevEap
    }
}

function Get-JinaPage {
    param([string]$Url, [string]$CacheFile)

    if ((Test-Path $CacheFile) -and ((Get-Item $CacheFile).Length -gt 500)) {
        $cached = [System.IO.File]::ReadAllText($CacheFile, [System.Text.Encoding]::UTF8)
        if (Test-ValidPage -Text $cached) {
            return $cached
        }
    }

    $proxy = 'https://r.jina.ai/' + $Url
    for ($attempt = 1; $attempt -le 5; $attempt++) {
        $elapsed = ([datetime]::Now - $script:lastRequest).TotalMilliseconds
        if ($elapsed -lt 3200) { Start-Sleep -Milliseconds ([int](3200 - $elapsed)) }
        $script:lastRequest = [datetime]::Now
        $script:requestCount++

        $tmp = "$CacheFile.tmp"
        $code = Invoke-Curl -Arguments @('-sS', '-L', '--max-time', '90', '-o', $tmp, '-w', '%{http_code}', $proxy)
        $len = 0
        if (Test-Path $tmp) { $len = (Get-Item $tmp).Length }
        $txt = ''
        if ($len -gt 0) { $txt = [System.IO.File]::ReadAllText($tmp, [System.Text.Encoding]::UTF8) }

        if ($len -gt 500 -and (Test-ValidPage -Text $txt)) {
            Move-Item -Force $tmp $CacheFile
            return $txt
        }

        $snippet = ($txt -replace '\s+', ' ')
        if ($snippet.Length -gt 140) { $snippet = $snippet.Substring(0, 140) }
        Write-Log ("  ! istek basarisiz (deneme {0}/5, HTTP {1}, {2} byte) {3}" -f $attempt, $code, $len, $snippet)
        if ("$code" -eq '404') { break }
        Start-Sleep -Seconds (4 * $attempt)
    }
    return $null
}

function Parse-Squad {
    param([string]$Text)

    $players = New-Object System.Collections.ArrayList
    $seen = @{}
    foreach ($line in ($Text -split "`n")) {
        if ($line -notmatch '/profil/spieler/(\d+)') { continue }

        # Hem tablo satirlari (| ... |) hem de jina'nin tablosuz dondurdugu inline satirlar desteklenir
        $m = [regex]::Match($line, '\[([^\]]+)\]\((https://www\.transfermarkt\.com/[^)]+/profil/spieler/(\d+))\)\s*([A-Za-z\- ]+?)(?=\s*\||\s+\d{2}/\d{2}/\d{4})')
        if (-not $m.Success) { continue }

        $name = $m.Groups[1].Value.Trim()
        $profileUrl = $m.Groups[2].Value
        $playerId = $m.Groups[3].Value
        $position = $m.Groups[4].Value.Trim()
        if ($seen.ContainsKey($playerId)) { continue }
        $seen[$playerId] = $true

        $portrait = [regex]::Match($line, 'portrait/(?:medium|big|header)/(\d+)-(\d+)\.(jpg|png|webp)(?:\?lm=(\d+))?')

        $nations = @()
        foreach ($fm in [regex]::Matches($line, '!\[Image \d+: ([^\]]+)\]\([^)]*flagge/verysmall/\d+\.png')) {
            $nat = $fm.Groups[1].Value.Trim()
            if ($nat -and ($nations -notcontains $nat)) { $nations += $nat }
        }

        $mv = 0.0
        $mvm = [regex]::Match($line, '\[[^\]]*?(\d+(?:[.,]\d+)?)\s*([MK])\]')
        if ($mvm.Success) {
            $num = [double]::Parse($mvm.Groups[1].Value.Replace(',', '.'), [System.Globalization.CultureInfo]::InvariantCulture)
            if ($mvm.Groups[2].Value -eq 'K') { $num = $num / 1000.0 }
            $mv = [Math]::Round($num, 3)
        }

        [void]$players.Add([pscustomobject]@{
            id         = $playerId
            name       = $name
            position   = $position
            profileUrl = $profileUrl
            hasPortrait = $portrait.Success
            imgTs      = if ($portrait.Success) { $portrait.Groups[2].Value } else { '' }
            imgExt     = if ($portrait.Success) { $portrait.Groups[3].Value } else { 'jpg' }
            imgLm      = if ($portrait.Success -and $portrait.Groups[4].Success) { $portrait.Groups[4].Value } else { '1' }
            nations    = $nations
            marketValueM = $mv
        })
    }
    return $players
}

function Parse-Profile {
    param([string]$Text)

    $footRaw = ''
    $fm = [regex]::Match($Text, 'Foot\s*:\s*(left|right|both)', [System.Text.RegularExpressions.RegexOptions]::IgnoreCase)
    if ($fm.Success) { $footRaw = $fm.Groups[1].Value.ToLowerInvariant() }
    $foot = switch ($footRaw) { 'left' { 'L' } 'right' { 'R' } 'both' { 'B' } default { '' } }

    $altPos = @()
    $om = [regex]::Match($Text, 'Other position\s*:\s*([^\r\n]*)')
    if ($om.Success) {
        $rest = $om.Groups[1].Value
        foreach ($pn in $posNameList) {
            if ($rest -like "*$pn*") {
                $code = $posMap[$pn]
                if ($altPos -notcontains $code) { $altPos += $code }
                $rest = $rest.Replace($pn, ' ')
            }
        }
    }

    return [pscustomobject]@{ foot = $foot; altPositions = $altPos }
}

# ===========================================================================
# 1) Kadrolari topla
# ===========================================================================
$selectedClubs = $clubs
if ($OnlyClub) { $selectedClubs = @($clubs | Where-Object { $_.key -eq $OnlyClub }) }
if ($selectedClubs.Count -eq 0) { throw "Takim bulunamadi: $OnlyClub" }

Write-Log ("=== Kadrolar aliniyor ({0} takim) ===" -f $selectedClubs.Count)

$squads = @{}
foreach ($club in $selectedClubs) {
    $cacheFile = Join-Path $squadDir ($club.key + '.md')
    $text = Get-JinaPage -Url $club.url -CacheFile $cacheFile
    if (-not $text) { Write-Log ("  x {0}: kadro sayfasi alinamadi" -f $club.key); continue }
    $parsed = Parse-Squad -Text $text
    $withPhoto = @($parsed | Where-Object { $_.hasPortrait -and $_.nations.Count -gt 0 -and $_.position -match '[A-Za-z]' })
    $squads[$club.key] = $withPhoto
    Write-Log ("  + {0}: {1} oyuncu (fotografli: {2})" -f $club.key, $parsed.Count, $withPhoto.Count)
}

if ($SquadsOnly) {
    $total = ($squads.Values | ForEach-Object { $_.Count } | Measure-Object -Sum).Sum
    Write-Log "SquadsOnly bitti. Toplam fotografli oyuncu: $total"
    exit 0
}

# ===========================================================================
# 2) Her takimdan uygun oyunculari sec (varsayilan: tumu), profillerini cek
# ===========================================================================
$scopeText = if ($PerClub -gt 0) { 'takim basina en fazla ' + $PerClub + ' oyuncu' } else { 'tum uygun kadro oyunculari' }
Write-Log ("=== Profiller ve fotograflar cekiliyor ({0}) ===" -f $scopeText)

$outPlayers = New-Object System.Collections.ArrayList
$outIds = @{}
$totalSelected = 0

function Write-DataFile {
    param([switch]$CleanupImages)

    $clubMeta = [ordered]@{}
    foreach ($c in $clubs) {
        $clubMeta[$c.key] = [ordered]@{
            name = $c.name
            logo = 'uclTeams_img/' + $c.logo + '.football-logos.cc.png'
        }
    }

    $playerLines = @()
    foreach ($pl in $outPlayers) { $playerLines += ('      ' + ($pl | ConvertTo-Json -Compress -Depth 5)) }

    $now = Get-Date
    $turkiyeNow = [System.TimeZoneInfo]::ConvertTimeBySystemTimeZoneId($now, 'Turkey Standard Time')
    $stamp = $turkiyeNow.ToString('dd.MM.yyyy HH:mm')

    $js = @"
// Otomatik olusturuldu: tools/fetch-data.ps1
// Kaynak: Transfermarkt (https://www.transfermarkt.com) - alinma zamani: $stamp (TRT)
// Bu dosya elle duzenlenmek yerine script tekrar calistirilarak guncellenmelidir.
window.FOOTBALL_DATA = {
  source: "Transfermarkt",
  competition: "UEFA Champions League 2026/27",
  generatedAt: "$($turkiyeNow.ToString('yyyy-MM-dd HH:mm'))",
  clubs: $(($clubMeta | ConvertTo-Json -Depth 4 -Compress)),
  players: [
$($playerLines -join ",`n")
  ]
};
"@
    $dataFile = Join-Path $dataDir 'players.js'
    for ($wi = 0; $wi -lt 6; $wi++) {
        try {
            [System.IO.File]::WriteAllText($dataFile, $js, (New-Object System.Text.UTF8Encoding($false)))
            break
        } catch {
            Start-Sleep -Milliseconds 200
        }
    }

    $removed = 0
    if ($CleanupImages) {
        # Artik veri setinde olmayan eski oyuncu fotograflarini temizle
        $keepImages = @{}
        foreach ($pl in $outPlayers) { $keepImages[[System.IO.Path]::GetFileName($pl.img)] = $true }
        Get-ChildItem $imgDir -File -ErrorAction SilentlyContinue | ForEach-Object {
            if (-not $keepImages.ContainsKey($_.Name)) {
                Remove-Item -Force $_.FullName
                $removed++
            }
        }
    }
    return $removed
}

foreach ($club in $selectedClubs) {
    if (-not $squads.ContainsKey($club.key)) { continue }

    $candidates = @($squads[$club.key] | Where-Object { $_.marketValueM -ge $MinMarketValueM } | Sort-Object marketValueM -Descending)
    if ($PerClub -gt 0) { $picked = @($candidates | Select-Object -First $PerClub) } else { $picked = $candidates }
    Write-Log ("--- {0}: {1} oyuncu isleniyor ---" -f $club.key, $picked.Count)

    foreach ($p in $picked) {
        $totalSelected++
        if ($outIds.ContainsKey($p.id)) {
            Write-Log ("  - {0} ({1}): daha once baska takimdan eklendi, atlandi" -f $p.name, $p.id)
            continue
        }
        $profCache = Join-Path $profDir ($p.id + '.md')
        $profText = Get-JinaPage -Url $p.profileUrl -CacheFile $profCache
        if (-not $profText) { Write-Log ("  x {0} ({1}): profil alinamadi" -f $p.name, $p.id); continue }

        $info = Parse-Profile -Text $profText
        if (-not $info.foot) { Write-Log ("  x {0} ({1}): ayak bilgisi yok, atlandi" -f $p.name, $p.id); continue }

        # Aktif kulup dogrulamasi: kadro sayfasinda gorunse bile baska kulube kiralik olanlari ele
        $clubIdMatch = [regex]::Match($club.url, '/verein/(\d+)')
        $curClubMatch = [regex]::Match($profText, 'Current club:.*?/startseite/verein/(\d+)')
        if ($clubIdMatch.Success -and $curClubMatch.Success -and $curClubMatch.Groups[1].Value -ne $clubIdMatch.Groups[1].Value) {
            Write-Log ("  - {0} ({1}): aktif kulubu farkli (verein {2}), atlandi" -f $p.name, $p.id, $curClubMatch.Groups[1].Value)
            continue
        }

        $countryCode = ''
        $countryName = $p.nations[0]
        $countryKey = Get-AsciiText -Text $countryName
        if ($countryMap.ContainsKey($countryKey)) { $countryCode = $countryMap[$countryKey] }
        if (-not $countryCode) { Write-Log ("  x {0} ({1}): ulke eslesmedi '{2}', atlandi" -f $p.name, $p.id, $countryName); continue }
        if (-not (Test-Path (Join-Path $rootDir ("img_countries\" + $countryCode + ".png")))) {
            Write-Log ("  x {0} ({1}): bayrak dosyasi yok {2}.png, atlandi" -f $p.name, $p.id, $countryCode); continue
        }

        $mainCode = ''
        if ($posMap.ContainsKey($p.position)) { $mainCode = $posMap[$p.position] }
        if (-not $mainCode) {
            foreach ($pn in $posNameList) { if ($p.position -like "*$pn*") { $mainCode = $posMap[$pn]; break } }
        }
        if (-not $mainCode) { Write-Log ("  x {0} ({1}): mevki eslesmedi '{2}', atlandi" -f $p.name, $p.id, $p.position); continue }

        $alt = @($info.altPositions | Where-Object { $_ -ne $mainCode })

        # Fotografi indir
        $imgExt = $p.imgExt
        if (-not $imgExt) { $imgExt = 'jpg' }
        $imgRel = 'img_players/' + $p.id + '.' + $imgExt
        $imgPath = Join-Path $imgDir ($p.id + '.' + $imgExt)
        $imgOk = $true
        if (-not $SkipImages) {
            $needDownload = $true
            if ((Test-Path $imgPath) -and (Test-ImageFile -Path $imgPath)) { $needDownload = $false }
            if ($needDownload) {
                $imgUrl = 'https://img.a.transfermarkt.technology/portrait/big/{0}-{1}.{2}?lm={3}' -f $p.id, $p.imgTs, $imgExt, $p.imgLm
                $ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
                $imgOk = $false
                $code = ''
                for ($try = 1; $try -le 4; $try++) {
                    $code = Invoke-Curl -Arguments @('-sS', '-L', '-A', $ua, '-e', 'https://www.transfermarkt.com/', '-o', $imgPath, '-w', '%{http_code}', '--max-time', '40', $imgUrl)
                    if ("$code" -eq '200' -and (Test-ImageFile -Path $imgPath)) { $imgOk = $true; break }
                    if (Test-Path $imgPath) { Remove-Item -Force $imgPath }
                    if ($try -lt 4) { Start-Sleep -Seconds (2 * $try) }
                }
                if (-not $imgOk) {
                    Write-Log ("  x {0} ({1}): fotograf indirilemedi (HTTP {2}), atlandi" -f $p.name, $p.id, $code)
                }
            }
        }
        if (-not $imgOk) { continue }

        $outIds[$p.id] = $true
        [void]$outPlayers.Add([ordered]@{
            id       = [string]$p.id
            name     = $p.name
            country  = $countryCode
            pos      = $mainCode
            altPos   = @($alt)
            foot     = $info.foot
            club     = $club.key
            img      = $imgRel
            valueM   = $p.marketValueM
            tmUrl    = $p.profileUrl
        })
        Write-Log ("  + {0} | {1} | {2} | {3} | {4}M | ayak {5}" -f $p.name, $countryCode, $mainCode, ($alt -join '/'), $p.marketValueM, $info.foot)
    }

    # Takim tamamlandikca veri dosyasini guncelle (yarida kesilse bile birikim korunur)
    [void](Write-DataFile)
    Write-Log ("  = {0} tamamlandi | veri dosyasinda simdilik {1} oyuncu" -f $club.key, $outPlayers.Count)
}

# ===========================================================================
# 3) data/players.js dosyasini son haliyle yaz ve eski fotograflari temizle
# ===========================================================================
$removed = Write-DataFile -CleanupImages
$dataFile = Join-Path $dataDir 'players.js'

Write-Log ("=== BITTI === secilen: {0}, kaydedilen: {1}, toplam istek: {2}, silinen eski fotograf: {3}" -f $totalSelected, $outPlayers.Count, $script:requestCount, $removed)
Write-Log ("Dosya: {0} ({1:N1} KB)" -f $dataFile, ((Get-Item $dataFile).Length / 1KB))
