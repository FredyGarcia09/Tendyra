$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Push-Location $root

function Invoke-Native([string]$Label, [scriptblock]$Block) {
    Write-Host "==> $Label" -ForegroundColor Cyan
    $prev = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        & $Block
        $code = $LASTEXITCODE
    }
    finally {
        $ErrorActionPreference = $prev
    }
    if ($code -ne 0) {
        throw "$Label failed (exit $code)"
    }
}

try {
    Invoke-Native "Backend: cargo fmt --check" {
        docker compose run --rm rust cargo fmt --all -- --check
    }
    Invoke-Native "Backend: cargo clippy -D warnings" {
        docker compose run --rm rust cargo clippy --all-targets -- -D warnings
    }
    Invoke-Native "Backend: cargo test" {
        docker compose run --rm rust cargo test
    }

    Push-Location (Join-Path $root "frontend")
    try {
        Invoke-Native "Frontend: npm run lint" { npm run lint }
        Invoke-Native "Frontend: npm run typecheck" { npm run typecheck }
        Invoke-Native "Frontend: npm run test -- --run" { npm run test -- --run }
        Invoke-Native "Frontend: npm run build" { npm run build }

        if (-not (Test-Path "dist/sw.js") -or -not (Test-Path "dist/manifest.webmanifest")) {
            throw "PWA artifacts (dist/sw.js or dist/manifest.webmanifest) missing"
        }
    }
    finally {
        Pop-Location
    }

    Write-Host "ALL CHECKS PASSED" -ForegroundColor Green
    exit 0
}
finally {
    Pop-Location
}
