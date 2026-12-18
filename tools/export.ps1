# Run from gravis-web. No personal data is printed or written to the repository.
$ErrorActionPreference = 'Stop'
$env:WRANGLER_SEND_METRICS='false'
$raw = & npx wrangler@4 d1 execute gravis-waitlist --config worker/wrangler.jsonc --remote --json --command "SELECT email,created_at FROM waitlist WHERE status='unverified' ORDER BY created_at"
if ($LASTEXITCODE) { throw 'D1 query failed' }
$result = $raw -join [Environment]::NewLine | ConvertFrom-Json
if (!$result[0].success) { throw 'D1 returned an error' }
if (!$result[0].results.Count) { Write-Output 'No pending requests'; return }
$file = Join-Path $env:USERPROFILE ("gravis-waitlist-" + (Get-Date -Format yyyyMMdd-HHmmss) + ".csv")
$result[0].results | ForEach-Object {
  $address = $_.email
  if ($address -match '^[+=@-]') { $address = "'" + $address }
  [pscustomobject]@{email=$address;created_at=$_.created_at}
} | Export-Csv -LiteralPath $file -NoClobber -NoTypeInformation -Encoding utf8
Write-Output $file
