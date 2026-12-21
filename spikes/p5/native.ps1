# T-P5-01: the same pages in the installed Windows Chrome (native GPU path), driven over CDP.
# From WSL: sh native.sh, which copies the pages to %TEMP% and runs this script.
# Each run: a fresh headless Chrome with a throwaway profile, removed afterwards.
param([string]$Dir, [int]$Runs = 5)
$ErrorActionPreference = 'Stop'
$chrome = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
$port = 9333
$probe = @'
(async () => {
  while (window.__ready === undefined && window.__error === undefined) await new Promise((r) => setTimeout(r, 250));
  if (window.__error) return { error: window.__error };
  const ready = window.__ready;
  const bench = await window.__bench(3000);
  const gl = document.createElement('canvas').getContext('webgl');
  const info = gl && gl.getExtension('WEBGL_debug_renderer_info');
  return { ready, fps: bench.fps, p95: bench.p95, gpu: gl ? String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : 'none', ua: navigator.userAgent };
})()
'@

function Invoke-Cdp($ws, [int]$id, [string]$method, $params) {
  $msg = @{ id = $id; method = $method; params = $params } | ConvertTo-Json -Compress -Depth 5
  $bytes = [Text.Encoding]::UTF8.GetBytes($msg)
  $ws.SendAsync([ArraySegment[byte]]::new($bytes), 'Text', $true, [Threading.CancellationToken]::None).Wait()
  $buffer = [byte[]]::new(1MB)
  while ($true) {
    $text = ''
    do {
      $r = $ws.ReceiveAsync([ArraySegment[byte]]::new($buffer), [Threading.CancellationToken]::None).Result
      $text += [Text.Encoding]::UTF8.GetString($buffer, 0, $r.Count)
    } while (-not $r.EndOfMessage)
    $reply = $text | ConvertFrom-Json
    if ($reply.id -eq $id) { return $reply }
  }
}

$variants = @(@('cytoscape-canvas', 'cy.html'), @('cytoscape-webgl', 'cy.html?webgl=1'), @('sigma', 'sigma.html'))
foreach ($v in $variants) {
  for ($i = 0; $i -lt $Runs; $i++) {
    $profile = Join-Path $env:TEMP ('pa-spike-profile-' + [guid]::NewGuid())
    $url = 'file:///' + ($Dir -replace '\\', '/') + '/' + $v[1]
    $proc = Start-Process $chrome -PassThru -ArgumentList @('--headless=new', "--remote-debugging-port=$port", "--user-data-dir=$profile", '--window-size=1280,800', '--no-first-run', '--no-default-browser-check', $url)
    try {
      $target = $null
      for ($t = 0; $t -lt 100 -and -not $target; $t++) {
        Start-Sleep -Milliseconds 100
        try { $target = (Invoke-RestMethod "http://127.0.0.1:$port/json/list") | Where-Object { $_.type -eq 'page' } | Select-Object -First 1 } catch {}
      }
      if (-not $target) { throw 'no CDP target' }
      $ws = [Net.WebSockets.ClientWebSocket]::new()
      $ws.ConnectAsync([Uri]$target.webSocketDebuggerUrl, [Threading.CancellationToken]::None).Wait()
      $value = $null
      for ($a = 0; $a -lt 20 -and -not $value; $a++) {
        $reply = Invoke-Cdp $ws (10 + $a) 'Runtime.evaluate' @{ expression = $probe; awaitPromise = $true; returnByValue = $true }
        if ($reply.result.result.value) { $value = $reply.result.result.value } else { Start-Sleep -Milliseconds 250 }
      }
      if (-not $value) { throw "$($v[0]): no result" }
      [pscustomobject]@{ name = $v[0]; ready = $value.ready; fps = $value.fps; p95 = $value.p95; error = $value.error; gpu = $value.gpu; ua = $value.ua } | ConvertTo-Json -Compress
      try { Invoke-Cdp $ws 99 'Browser.close' @{} | Out-Null } catch {}
    } finally {
      Start-Sleep -Milliseconds 500
      if (-not $proc.HasExited) { Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue }
      # Chrome's child processes carry the profile path on their command line.
      Get-CimInstance Win32_Process -Filter "Name = 'chrome.exe'" | Where-Object { $_.CommandLine -like "*$profile*" } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
      Start-Sleep -Milliseconds 500
      Remove-Item -Recurse -Force $profile -ErrorAction SilentlyContinue
    }
  }
}
