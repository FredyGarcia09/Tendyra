param(
    [string]$BaseUrl = "http://localhost:8080/api/v1",
    [string]$Origin = "http://localhost:5174"
)

$ErrorActionPreference = "Stop"
$tmpDir = Join-Path ([IO.Path]::GetTempPath()) ("tendyra-smoke-" + [guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Force $tmpDir | Out-Null
$cookieJar = Join-Path $tmpDir "cookies.txt"
$cashierJar = Join-Path $tmpDir "cashier_cookies.txt"

function Assert-True([bool]$Cond, [string]$Msg) {
    if (-not $Cond) { throw "FAIL: $Msg" }
    Write-Host "PASS: $Msg" -ForegroundColor Green
}

function Get-CsrfToken([string]$JarPath) {
    if (-not (Test-Path $JarPath)) { return "" }
    $line = Get-Content $JarPath | Where-Object { $_ -match "\btendyra_csrf\t" } | Select-Object -Last 1
    if (-not $line) { return "" }
    return ($line -split "`t")[-1].Trim()
}

function Invoke-Api(
    [string]$Method,
    [string]$Path,
    [object]$Body = $null,
    [hashtable]$Headers = @{},
    [switch]$SendCsrf,
    [switch]$Anonymous,
    [string]$Jar = ""
) {
    $activeJar = if ($Jar) { $Jar } else { $cookieJar }
    $hdrFile = Join-Path $tmpDir "resp_headers.txt"
    $bodyFile = Join-Path $tmpDir "resp_body.txt"
    $args = @(
        "-sS", "-X", $Method,
        "-D", $hdrFile,
        "-o", $bodyFile,
        "-w", "%{http_code}",
        "-H", "Origin: $Origin"
    )
    if (-not $Anonymous) {
        $args += @("-b", $activeJar, "-c", $activeJar)
    }
    if ($SendCsrf) {
        $csrf = Get-CsrfToken $activeJar
        if ($csrf) { $args += @("-H", "X-CSRF-Token: $csrf") }
    }
    foreach ($k in $Headers.Keys) {
        $args += @("-H", "${k}: $($Headers[$k])")
    }
    if ($null -ne $Body) {
        $reqFile = Join-Path $tmpDir "req.json"
        $json = $Body | ConvertTo-Json -Depth 10 -Compress
        [IO.File]::WriteAllText($reqFile, $json, (New-Object Text.UTF8Encoding $false))
        $args += @("-H", "Content-Type: application/json", "--data-binary", "@$reqFile")
    }
    $args += "$BaseUrl$Path"

    $prev = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    $codeStr = & curl.exe @args
    $curlExit = $LASTEXITCODE
    $ErrorActionPreference = $prev
    if ($curlExit -ne 0) { throw "curl.exe failed ($curlExit) on $Method $Path" }

    $rawBody = if (Test-Path $bodyFile) { [IO.File]::ReadAllText($bodyFile) } else { "" }
    $rawHdrs = if (Test-Path $hdrFile) { [IO.File]::ReadAllText($hdrFile) } else { "" }
    $parsed = $null
    if ($rawBody.Trim().StartsWith("{") -or $rawBody.Trim().StartsWith("[")) {
        try { $parsed = $rawBody | ConvertFrom-Json } catch {}
    }
    return [pscustomobject]@{
        Status  = [int]$codeStr
        Body    = $rawBody
        Json    = $parsed
        Headers = $rawHdrs
    }
}

try {
    # 1. Health + Security Headers
    $h = Invoke-Api "GET" "/health" -Anonymous
    Assert-True ($h.Status -eq 200 -and $h.Json.status -eq "ok" -and $h.Json.db -eq "ok") "GET /health -> 200 ok + db ok"
    Assert-True ($h.Headers -match "(?i)x-frame-options:\s*DENY") "Security header X-Frame-Options: DENY"
    Assert-True ($h.Headers -match "(?i)x-content-type-options:\s*nosniff") "Security header nosniff"
    Assert-True ($h.Headers -match "(?i)content-security-policy:\s*default-src 'none';\s*frame-ancestors 'none'") "Security header CSP"

    # 2. Register -> Me (consume 1 auth rate-limit token)
    $stamp = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
    $storeSlug = "smoke-$stamp"
    $email = "smoke-$stamp@tendyra.dev"
    $pass = "Smoke-Pass-2026!"
    $reg = Invoke-Api "POST" "/auth/register" @{
        tenant_name   = "Smoke Store $stamp"
        business_type = "food"
        slug          = $storeSlug
        full_name     = "Smoke Owner"
        email         = $email
        password      = $pass
        tagline       = "Pruebas E2E al instante"
        phone         = "5511223344"
    }
    Assert-True ($reg.Status -eq 201) "POST /auth/register -> 201"
    $csrf = Get-CsrfToken $cookieJar
    Assert-True (-not [string]::IsNullOrWhiteSpace($csrf)) "tendyra_csrf cookie issued"

    $me = Invoke-Api "GET" "/auth/me"
    Assert-True ($me.Status -eq 200 -and $me.Json.email -eq $email) "GET /auth/me -> 200"

    # 3. Tenant profile update + public stores directory
    $patchTenant = Invoke-Api "PATCH" "/tenant" @{
        is_listed = $true
        is_open   = $true
        settings  = @{
            delivery_enabled              = $true
            pickup_enabled                = $true
            delivery_fee_cents            = 3500
            free_delivery_threshold_cents = 10000
            prep_base_minutes             = 12
        }
    } -SendCsrf
    Assert-True ($patchTenant.Status -eq 200 -and $patchTenant.Json.settings.delivery_fee_cents -eq 3500) "PATCH /tenant -> 200 updated profile"

    $dir = Invoke-Api "GET" "/public/stores?q=$storeSlug" -Anonymous
    $foundStore = @($dir.Json.data | Where-Object { $_.slug -eq $storeSlug })
    Assert-True ($dir.Status -eq 200 -and $foundStore.Count -eq 1) "GET /public/stores -> lists new business"

    # 4. CSRF enforcement without X-CSRF-Token
    $noCsrf = Invoke-Api "POST" "/categories" @{ name = "Sin CSRF" }
    Assert-True ($noCsrf.Status -eq 403) "POST /categories without X-CSRF-Token -> 403"

    # 5. Categories CRUD (create, patch, delete temp) + 3 products + keyset pagination
    $cat = Invoke-Api "POST" "/categories" @{ name = "Bebidas Smoke"; description = "Frías" } -SendCsrf
    Assert-True ($cat.Status -eq 201) "POST /categories -> 201"
    $catId = $cat.Json.id

    $catTemp = Invoke-Api "POST" "/categories" @{ name = "Temp Cat" } -SendCsrf
    Assert-True ($catTemp.Status -eq 201) "POST /categories temp -> 201"
    $catPatch = Invoke-Api "PATCH" "/categories/$($catTemp.Json.id)" @{ name = "Temp Cat Edit"; description = "Desc" } -SendCsrf
    Assert-True ($catPatch.Status -eq 200 -and $catPatch.Json.name -eq "Temp Cat Edit") "PATCH /categories/{id} -> 200"
    $catDel = Invoke-Api "DELETE" "/categories/$($catTemp.Json.id)" -SendCsrf
    Assert-True ($catDel.Status -eq 204) "DELETE /categories/{id} -> 204"

    $pids = @()
    for ($i = 1; $i -le 3; $i++) {
        $p = Invoke-Api "POST" "/products" @{
            category_id = $catId
            sku         = "SMK-$stamp-$i"
            name        = "Producto Smoke $i"
            price_cents = (1500 * $i)
            stock_qty   = 10
            attributes  = @{ unit_label = "orden"; featured = ($i -eq 1) }
        } -SendCsrf
        Assert-True ($p.Status -eq 201) "POST /products #$i -> 201"
        $pids += $p.Json.id
    }

    $page1 = Invoke-Api "GET" "/products?limit=2"
    Assert-True ($page1.Status -eq 200 -and $page1.Json.data.Count -eq 2 -and $page1.Json.page.has_more -eq $true -and $page1.Json.page.next_cursor) "GET /products?limit=2 -> 2 items + next_cursor"
    $cursorEsc = [Uri]::EscapeDataString($page1.Json.page.next_cursor)
    $page2 = Invoke-Api "GET" "/products?limit=2&cursor=$cursorEsc"
    Assert-True ($page2.Status -eq 200 -and $page2.Json.data.Count -eq 1) "GET /products page 2 -> 1 item"
    $ids1 = @($page1.Json.data | ForEach-Object { $_.id })
    $ids2 = @($page2.Json.data | ForEach-Object { $_.id })
    $overlap = $ids1 | Where-Object { $ids2 -contains $_ }
    Assert-True ($overlap.Count -eq 0) "Keyset pagination has zero duplicates"

    # 6. SQLi search resilience
    $sqliQ = [Uri]::EscapeDataString("' OR 1=1 --")
    $sqli = Invoke-Api "GET" "/products?q=$sqliQ"
    Assert-True ($sqli.Status -eq 200 -and $sqli.Json.data.Count -eq 0) "GET /products?q=' OR 1=1 -- -> 200 safe empty"

    # 7. Order Idempotency + stock decrement + cancel restore
    $targetProd = $pids[0]
    $idemKey = "smoke-idem-$stamp"
    $o1 = Invoke-Api "POST" "/orders" @{
        items          = @(@{ product_id = $targetProd; quantity = 3 })
        payment_method = "card"
        initial_status = "pending"
    } -Headers @{ "Idempotency-Key" = $idemKey } -SendCsrf
    Assert-True ($o1.Status -eq 201 -and $o1.Json.payment_method -eq "card") "POST /orders (1st) -> 201 with payment_method"

    $o2 = Invoke-Api "POST" "/orders" @{
        items          = @(@{ product_id = $targetProd; quantity = 3 })
        payment_method = "card"
        initial_status = "pending"
    } -Headers @{ "Idempotency-Key" = $idemKey } -SendCsrf
    Assert-True ($o2.Status -eq 200 -and $o2.Json.id -eq $o1.Json.id) "POST /orders (2nd same key) -> 200 same id"

    $afterPlace = Invoke-Api "GET" "/products/$targetProd"
    Assert-True ($afterPlace.Status -eq 200 -and $afterPlace.Json.stock_qty -eq 7) "Stock decremented once (10 -> 7)"

    $cancel = Invoke-Api "POST" "/orders/$($o1.Json.id)/cancel" @{} -SendCsrf
    Assert-True ($cancel.Status -eq 200 -and $cancel.Json.status -eq "cancelled" -and $cancel.Json.cancelled_at) "POST /orders/{id}/cancel -> 200 cancelled + cancelled_at"

    $afterCancel = Invoke-Api "GET" "/products/$targetProd"
    Assert-True ($afterCancel.Status -eq 200 -and $afterCancel.Json.stock_qty -eq 10) "Stock restored after cancel (7 -> 10)"

    # 8. Public delivery order (server delivery_fee_cents) + safe OrderLookup
    $pubOrder = Invoke-Api "POST" "/public/stores/$storeSlug/orders" @{
        items            = @(@{ product_id = $targetProd; quantity = 2 })
        fulfillment_type = "delivery"
        delivery_address = "Av. Reforma 100"
        payment_method   = "cash"
        customer_name    = "Cliente Smoke"
        customer_phone   = "5598765432"
    } -Headers @{ "Idempotency-Key" = "pub-idem-$stamp" } -Anonymous
    Assert-True ($pubOrder.Status -eq 201 -and $pubOrder.Json.delivery_fee_cents -eq 3500 -and $pubOrder.Json.total_cents -eq 6500) "Public delivery order calculates delivery_fee_cents (3500) & total (6500) in DB"

    $orderNum = $pubOrder.Json.number
    $badLookup = Invoke-Api "GET" "/public/stores/$storeSlug/orders/lookup?number=$orderNum&phone=0000" -Anonymous
    Assert-True ($badLookup.Status -eq 404) "Public order lookup rejects wrong phone -> 404"

    $okLookup = Invoke-Api "GET" "/public/stores/$storeSlug/orders/lookup?number=$orderNum&phone=5432" -Anonymous
    Assert-True ($okLookup.Status -eq 200 -and $okLookup.Json.number -eq $orderNum) "Public order lookup succeeds with number + last 4 phone digits -> 200"

    # 9. Staff management (/users) + role redaction + deactivation revocation
    $cashierEmail = "cajero-$stamp@tendyra.dev"
    $cashierPass = "Cashier-Pass-2026!"
    $createCashier = Invoke-Api "POST" "/users" @{
        full_name = "Cajero Smoke"
        email     = $cashierEmail
        password  = $cashierPass
        role      = "cashier"
    } -SendCsrf
    Assert-True ($createCashier.Status -eq 201 -and $createCashier.Json.role -eq "cashier") "POST /users creates cashier -> 201"
    $cashierId = $createCashier.Json.id

    $cashierLogin = Invoke-Api "POST" "/auth/login" @{ email = $cashierEmail; password = $cashierPass } -Jar $cashierJar
    Assert-True ($cashierLogin.Status -eq 200) "Cashier login -> 200"

    $cashierReport = Invoke-Api "GET" "/reports/summary" -Jar $cashierJar
    Assert-True ($cashierReport.Status -eq 200 -and $null -eq $cashierReport.Json.revenue_cents -and $null -eq $cashierReport.Json.avg_ticket_cents) "Cashier GET /reports/summary omits financial revenue -> 200"

    $cashierForbidden = Invoke-Api "POST" "/products" @{ name = "Hack"; price_cents = 100 } -SendCsrf -Jar $cashierJar
    Assert-True ($cashierForbidden.Status -eq 403) "Cashier POST /products -> 403"

    $deactivate = Invoke-Api "PATCH" "/users/$cashierId" @{ is_active = $false } -SendCsrf
    Assert-True ($deactivate.Status -eq 200 -and $deactivate.Json.is_active -eq $false) "Owner PATCH /users/{id} deactivates cashier -> 200"

    $cashierBlocked = Invoke-Api "GET" "/auth/me" -Jar $cashierJar
    Assert-True ($cashierBlocked.Status -eq 401) "Deactivated cashier session immediately rejected -> 401"

    # 10. Public store demo + Concierge + Multi-tenant isolation
    $demoStore = Invoke-Api "GET" "/public/stores/demo" -Anonymous
    Assert-True ($demoStore.Status -eq 200 -and $demoStore.Json.slug -eq "demo") "GET /public/stores/demo -> 200"

    $demoProds = Invoke-Api "GET" "/public/stores/demo/products?limit=2" -Anonymous
    Assert-True ($demoProds.Status -eq 200 -and $demoProds.Json.data.Count -ge 1) "GET /public/stores/demo/products -> 200"
    $demoProdId = $demoProds.Json.data[0].id

    $crossTenant = Invoke-Api "GET" "/products/$demoProdId"
    Assert-True ($crossTenant.Status -eq 404) "Cross-tenant product read -> 404"

    $aiChat = Invoke-Api "POST" "/public/stores/demo/ai/chat" @{ message = "Que tacos recomiendas?" } -Anonymous
    Assert-True ($aiChat.Status -eq 200 -and -not [string]::IsNullOrWhiteSpace($aiChat.Json.reply)) "POST /public/stores/demo/ai/chat -> 200 reply"

    # 11. Audit log check in DB (no password_hash)
    $root = Split-Path -Parent $PSScriptRoot
    Push-Location $root
    try {
        $prev = $ErrorActionPreference
        $ErrorActionPreference = "Continue"
        $auditCount = (docker compose exec -T db psql -U tendyra -d tendyra -tAc "SELECT count(*) FROM audit_log;" 2>$null).Trim()
        $secretLeak = (docker compose exec -T db psql -U tendyra -d tendyra -tAc "SELECT count(*) FROM audit_log WHERE coalesce(new_data::text,'') LIKE '%password_hash%' OR coalesce(old_data::text,'') LIKE '%password_hash%';" 2>$null).Trim()
        $ErrorActionPreference = $prev
        Assert-True ([int]$auditCount -gt 0 -and [int]$secretLeak -eq 0) "audit_log has rows ($auditCount) and zero password_hash leaks"
    }
    finally {
        Pop-Location
    }

    # 12. Rate limit on failed logins (last step)
    $got429 = $false
    for ($attempt = 1; $attempt -le 8; $attempt++) {
        $bad = Invoke-Api "POST" "/auth/login" @{ email = $email; password = "WrongPassword123!" } -Anonymous
        if ($bad.Status -eq 429) { $got429 = $true; break }
    }
    Assert-True $got429 "Repeated failed logins -> 429 Too Many Requests"

    Write-Host "ALL SMOKE CHECKS PASSED" -ForegroundColor Green
    exit 0
}
finally {
    Remove-Item -Recurse -Force $tmpDir -ErrorAction SilentlyContinue
}
