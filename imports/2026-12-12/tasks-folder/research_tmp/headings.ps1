param(
  [string]$Vault = "C:\Users\Next Level\tasks\ps5-14.10-research"
)

function Get-Headings {
  param([string]$Path)
  $lines = Get-Content -LiteralPath $Path
  $out = New-Object System.Collections.Generic.List[string]
  for ($i = 0; $i -lt $lines.Count; $i++) {
    $l = $lines[$i]
    if ($l -match '^#{1,4} ') {
      $out.Add(("{0}:{1}" -f ($i+1), $l))
    }
  }
  return $out
}

$files = @("LOGBOOK.md", "KERNEL_RW_PLAN_14_10.md", "MASTER_ALL_FINDINGS_STAGES_NEXT.md")

foreach ($f in $files) {
  $path = Join-Path $Vault $f
  Write-Output "=== HEADINGS: $f ==="
  Get-Headings -Path $path | ForEach-Object { Write-Output $_ }
}
