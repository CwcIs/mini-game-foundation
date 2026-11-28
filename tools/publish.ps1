<#
.SYNOPSIS
  把本地仓库一键推到 GitHub（建完仓库后运行）。

.EXAMPLE
  pwsh -File tools/publish.ps1 -RepoUrl https://github.com/chenwenchu/mini-game-foundation.git

.EXAMPLE
  # 只看会执行什么，不真的推送
  pwsh -File tools/publish.ps1 -RepoUrl https://github.com/chenwenchu/mini-game-foundation.git -DryRun

.NOTES
  规范：SPEC-R15.3（推送前确认工作区干净，避免把半成品带上去）
#>

[CmdletBinding()]
param(
  [string]$RepoUrl,
  [switch]$DryRun,
  [switch]$Force,
  [string]$Branch = 'main'
)

$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot

function Fail($message) {
  Write-Host "✗ $message" -ForegroundColor Red
  exit 1
}

function Info($message) {
  Write-Host "· $message" -ForegroundColor Cyan
}

Push-Location $repoRoot
try {
  if (-not (Test-Path (Join-Path $repoRoot '.git'))) {
    Fail "当前目录不是 git 仓库：$repoRoot"
  }

  if (-not $RepoUrl) {
    Fail "缺少 -RepoUrl。例如：pwsh -File tools/publish.ps1 -RepoUrl https://github.com/<用户名>/<仓库名>.git"
  }

  $normalized = $RepoUrl.Trim()
  if ($normalized -match '://[^/@]+:[^/@]+@') {
    Fail "地址里带了账号/token，会被明文写进 .git/config。请改用凭据管理器或 SSH（git@github.com:...）。"
  }
  $isHttps = $normalized -match '^https://github\.com/[\w.-]+/[\w.-]+?(\.git)?/?$'
  $isSsh = $normalized -match '^git@github\.com:[\w.-]+/[\w.-]+?(\.git)?$'
  if (-not ($isHttps -or $isSsh)) {
    Fail "仓库地址不像 GitHub 仓库：$RepoUrl"
  }
  if (-not $normalized.EndsWith('.git') -and $isHttps) { $normalized += '.git' }

  $webUrl = ($normalized -replace '^git@github\.com:', 'https://github.com/' -replace '\.git$', '')

  $currentBranch = (git rev-parse --abbrev-ref HEAD).Trim()
  if ($currentBranch -ne $Branch) {
    Info "当前分支是 $currentBranch（脚本按 $Branch 推送）。如需要：git branch -m $Branch"
  }

  $dirty = (git status --porcelain)
  if ($dirty) {
    if ($Force) {
      Info "工作区有未提交改动，按 -Force 继续（这些改动不会上传）"
    } elseif ($DryRun) {
      Info "工作区有未提交改动（dry-run 不拦截，正式推送会拦截）"
    } else {
      Fail "工作区不干净，先 git add -A && git commit，或加 -Force 跳过检查"
    }
  }

  $commits = (git rev-list --count HEAD 2>$null)
  if (-not $commits -or [int]$commits -lt 1) { Fail "还没有任何提交" }
  Info "共 $commits 个提交待推送"

  $remotes = @(git remote 2>$null)
  $existing = $remotes | Where-Object { $_ -eq 'origin' }
  if ($existing) {
    $current = (git remote get-url origin).Trim()
    if (-not $Force) {
      Fail "origin 已存在（$current）。换地址请用 -Force，或先 git remote remove origin"
    }
    if ($DryRun) { Info "[dry-run] git remote set-url origin $normalized" }
    else { git remote set-url origin $normalized; Info "已更新 origin" }
  } else {
    if ($DryRun) { Info "[dry-run] git remote add origin $normalized" }
    else { git remote add origin $normalized; Info "已添加 origin" }
  }

  if ($DryRun) {
    Info "[dry-run] git push -u origin $Branch"
    Write-Host "`n仓库主页将是：$webUrl" -ForegroundColor Green
    exit 0
  }

  Info "开始推送……"
  git push -u origin $Branch
  if ($LASTEXITCODE -ne 0) {
    Fail @"
推送失败。常见原因：
  1) 没登录：https 方式需要 Personal Access Token（Settings → Developer settings → Tokens，勾 repo）
  2) 仓库还不存在：先到 $webUrl 页面点 Create repository（不要勾 README/license）
  3) 用 SSH 但密钥没配：ssh -T git@github.com 先验证
"@
  }

  Write-Host "`n✓ 推送完成：$webUrl" -ForegroundColor Green
  Write-Host "下一步：到仓库 Settings → Actions 看 verify 是否双平台全绿" -ForegroundColor Gray
}
finally {
  Pop-Location
}
