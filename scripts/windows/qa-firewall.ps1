<#
.SYNOPSIS
  NEXORA 사내 QA용 Windows 방화벽 규칙 관리 (Admin 개발 서버 5173 포트 하나만)

.DESCRIPTION
  - 규칙은 "Private" 프로필 + "LocalSubnet"(같은 사무실 서브넷) 원격 주소로만 제한한다.
  - Public 프로필(카페/외부 Wi-Fi)에서는 절대 열지 않는다.
  - API(4000), DB(5432)는 127.0.0.1에만 바인딩되므로 규칙이 필요 없다. 열지 않는다.
  - 인터넷 공개용 포트포워딩/터널은 이 스크립트의 범위가 아니다.

.PARAMETER Action
  Status (기본) : 네트워크 프로필과 NEXORA 규칙 상태를 보여준다 (관리자 권한 불필요)
  Add           : 인바운드 허용 규칙을 추가한다 (관리자 권한 필요)

.PARAMETER IncludeDomain
  사무실 네트워크가 DomainAuthenticated 프로필인 경우(회사 도메인 PC) Domain 프로필에도 규칙을 적용한다.
  Remove        : NEXORA가 추가한 규칙을 모두 제거한다 (관리자 권한 필요)

.EXAMPLE
  .\scripts\windows\qa-firewall.ps1                 # 상태 확인
  .\scripts\windows\qa-firewall.ps1 -Action Add -WhatIf   # 실제 변경 없이 미리보기
  .\scripts\windows\qa-firewall.ps1 -Action Add
  .\scripts\windows\qa-firewall.ps1 -Action Remove
#>
[CmdletBinding(SupportsShouldProcess = $true)]
param(
  [ValidateSet('Status', 'Add', 'Remove')]
  [string]$Action = 'Status',
  [int]$Port = 5173,
  # 회사 도메인 가입 PC: 사무실 네트워크 프로필이 DomainAuthenticated 로 잡히는 경우 함께 허용
  [switch]$IncludeDomain
)

$ErrorActionPreference = 'Stop'
$RuleGroup = 'NEXORA QA'
$RuleName = "NEXORA QA - Admin dev server (TCP $Port)"
$RuleProfile = if ($IncludeDomain) { @('Private', 'Domain') } else { @('Private') }

function Test-IsAdmin {
  $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
  return (New-Object Security.Principal.WindowsPrincipal $identity).IsInRole(
    [Security.Principal.WindowsBuiltInRole]::Administrator)
}

function Show-Status {
  Write-Host "`n[네트워크 프로필]" -ForegroundColor Cyan
  Get-NetConnectionProfile | ForEach-Object {
    $color = if ($_.NetworkCategory -eq 'Public') { 'Yellow' } else { 'Green' }
    Write-Host ("  {0,-24} {1}" -f $_.InterfaceAlias, $_.NetworkCategory) -ForegroundColor $color
  }

  Write-Host "`n[NEXORA 방화벽 규칙]" -ForegroundColor Cyan
  $rules = Get-NetFirewallRule -Group $RuleGroup -ErrorAction SilentlyContinue
  if (-not $rules) {
    Write-Host '  (없음)'
  } else {
    foreach ($r in $rules) {
      $p = $r | Get-NetFirewallPortFilter
      $a = $r | Get-NetFirewallAddressFilter
      Write-Host ("  {0}`n    Enabled={1} Profile={2} Port={3} Remote={4}" -f `
          $r.DisplayName, $r.Enabled, $r.Profile, $p.LocalPort, ($a.RemoteAddress -join ','))
    }
  }

  Write-Host "`n[포트 $Port 리스닝]" -ForegroundColor Cyan
  $listen = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
  if ($listen) {
    $listen | ForEach-Object { Write-Host ("  {0}:{1}" -f $_.LocalAddress, $_.LocalPort) }
  } else {
    Write-Host '  리스닝 중 아님 (pnpm dev:qa 실행 전)'
  }
  Write-Host ''
}

switch ($Action) {
  'Status' { Show-Status }

  'Add' {
    if (-not (Test-IsAdmin) -and -not $WhatIfPreference) {
      throw '관리자 권한 PowerShell에서 실행하세요.'
    }
    $public = Get-NetConnectionProfile | Where-Object NetworkCategory -eq 'Public'
    if ($public) {
      Write-Warning ("Public 프로필 네트워크가 있습니다: {0}" -f (($public.InterfaceAlias) -join ', '))
      Write-Warning '사무실 네트워크라면 Private으로 변경 후 다시 실행하세요 (docs/qa-environment.md 참고).'
      Write-Warning '규칙은 Private 프로필에만 적용되므로 Public 네트워크에서는 계속 차단됩니다.'
    }
    if (Get-NetFirewallRule -DisplayName $RuleName -ErrorAction SilentlyContinue) {
      Write-Host "이미 존재합니다: $RuleName" -ForegroundColor Yellow
    } elseif ($PSCmdlet.ShouldProcess($RuleName, "Create inbound allow rule ($($RuleProfile -join '+'), LocalSubnet)")) {
      New-NetFirewallRule `
        -DisplayName $RuleName `
        -Group $RuleGroup `
        -Description 'NEXORA 사내 QA: 같은 사무실 서브넷에서 Admin(Vite) 개발 서버 접속 허용. 필요 없으면 -Action Remove로 제거.' `
        -Direction Inbound -Action Allow -Protocol TCP -LocalPort $Port `
        -Profile $RuleProfile -RemoteAddress LocalSubnet | Out-Null
      Write-Host "추가됨: $RuleName" -ForegroundColor Green
    }
    Show-Status
  }

  'Remove' {
    if (-not (Test-IsAdmin) -and -not $WhatIfPreference) {
      throw '관리자 권한 PowerShell에서 실행하세요.'
    }
    $rules = Get-NetFirewallRule -Group $RuleGroup -ErrorAction SilentlyContinue
    if (-not $rules) {
      Write-Host '제거할 NEXORA 규칙이 없습니다.'
    } elseif ($PSCmdlet.ShouldProcess($RuleGroup, 'Remove all NEXORA QA firewall rules')) {
      $rules | Remove-NetFirewallRule
      Write-Host '제거됨: NEXORA QA 방화벽 규칙' -ForegroundColor Green
    }
  }
}
