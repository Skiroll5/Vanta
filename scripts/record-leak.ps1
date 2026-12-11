# Simulates a leak: logs in as one account and "screen records" a video it streams, re-encoded like a
# screen capture. Needs ffmpeg on PATH and the web app running. The account must be able to watch the video.
# Example: .\scripts\record-leak.ps1 -Email student1@vanta.local -Course "Intro to Networks" -Video "Lecture 1"
param(
  [string]$Email  = "student1@vanta.local",   # whose leak to simulate (a local demo account)
  [string]$Course = "Intro to Networks",
  [string]$Video  = "test01",
  [string]$Out    = "",                       # default: leak_<name>.mp4
  [string]$Base   = "http://localhost:5173/api"
)
if (-not $Out) { $Out = "leak_$($Email.Split('@')[0]).mp4" }

# 1. log in and keep the session cookie (demo accounts all use the seed password)
Invoke-WebRequest "$Base/login" -Method Post -ContentType "application/json" -UseBasicParsing `
  -Body (@{ email = $Email; password = "password" } | ConvertTo-Json) -SessionVariable s | Out-Null
$token = $s.Cookies.GetCookies(([Uri]$Base).GetLeftPart("Authority"))["vanta_session"].Value

# 2. find the video, and its length from the playlist (sum of the #EXTINF durations)
$c = (Invoke-RestMethod "$Base/courses" -WebSession $s).courses | Where-Object title -eq $Course
if (-not $c) { throw "No course titled '$Course' for $Email" }
$v = (Invoke-RestMethod "$Base/courses/$($c.id)/videos" -WebSession $s).videos | Where-Object title -eq $Video
if (-not $v) { throw "No video titled '$Video' in '$Course'" }
$url   = "$Base/videos/$($v.id)/720p.m3u8"
$r     = Invoke-WebRequest $url -WebSession $s -UseBasicParsing
$text  = if ($r.Content -is [byte[]]) { [Text.Encoding]::UTF8.GetString($r.Content) } else { $r.Content }
$total = ([regex]::Matches($text, '#EXTINF:([\d.]+)') | ForEach-Object { [double]$_.Groups[1].Value } | Measure-Object -Sum).Sum

# 3. "record" the stream as this account, with a progress bar
ffmpeg -y -v error -nostats -progress pipe:1 -headers "Cookie: vanta_session=$token`r`n" -i $url `
  -vf scale=1024:-2 -c:v libx264 -crf 30 -c:a aac -b:a 96k $Out |
  ForEach-Object {
    if ($_ -match '^out_time_us=(\d+)') {
      $sec = [int64]$Matches[1] / 1e6
      Write-Progress -Activity "Recording leak as $Email" -Status ("{0:N0} s of {1:N0} s" -f $sec, $total) `
        -PercentComplete ([math]::Min(100, [int]($sec / $total * 100)))
    }
  }
Write-Progress -Activity "Recording leak" -Completed
Write-Host "Saved $Out"
