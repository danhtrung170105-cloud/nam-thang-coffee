[CmdletBinding()]
param(
  [string]$BaseUrl = 'http://127.0.0.1:8000/api'
)

$ErrorActionPreference = 'Stop'
$base = $BaseUrl.TrimEnd('/')
function Call-Api($method, $path, $token = $null, $body = $null) {
  $headers = @{}; if ($token) { $headers.Authorization = "Bearer $token" }
  $params = @{ Uri = "$base$path"; Method = $method; Headers = $headers; SkipHttpErrorCheck = $true; TimeoutSec = 30 }
  if ($null -ne $body) { $params.ContentType = 'application/json'; $params.Body = ConvertTo-Json -InputObject $body -Depth 12 -Compress }
  $response = Invoke-WebRequest @params
  $data = $null; if ($response.Content) { try { $data = $response.Content | ConvertFrom-Json } catch {} }
  return @{ status = [int]$response.StatusCode; data = $data }
}
function Result($name, $condition, $details = '') { if ($condition) { Write-Output "PASS $name $details" } else { Write-Output "FAIL $name $details" } }
$tokens = @{}
foreach ($name in @('owner','manager','cashier','barista','khach','minhanh')) {
  $r = Call-Api POST '/auth/login' $null @{identifier="$name@namthang.local";password='demo123'}
  Result "login-$name" ($r.status -eq 200) "HTTP=$($r.status)"
  if ($r.status -eq 200) { $tokens[$name] = $r.data.accessToken }
}
if ($tokens.Count -lt 6) { throw 'Không thể đăng nhập toàn bộ tài khoản thử.' }
$r=Call-Api GET '/products' ; $product=@($r.data | Where-Object { $_.available -eq $true -and -not $_.outOfStock }) | Select-Object -First 1
Result 'products' ($r.status -eq 200 -and $null -ne $product) "HTTP=$($r.status)"
if (-not $product) { throw 'Không có sản phẩm để kiểm thử.' }
$before=Call-Api GET '/loyalty/me' $tokens.khach
$items=@(@{productId=$product.id;quantity=1})
$order=Call-Api POST '/orders' $tokens.khach @{orderType='TAKEAWAY';customerName='Test User';customerPhone='0901234567';items=$items;paymentMethod='CASH'}
Result 'create-cash-order' ($order.status -eq 200) "HTTP=$($order.status) $($order.data.message)"
if ($order.status -ne 200) { throw 'Không tạo được đơn thử.' }
$id=$order.data.id; $code=$order.data.code
$anonymous=Call-Api GET "/orders/track/$code"; $own=Call-Api GET "/orders/track/$code" $tokens.khach; $other=Call-Api GET "/orders/track/$code" $tokens.minhanh
Result 'anonymous-tracking-redacted' ($anonymous.status -eq 200 -and -not ($anonymous.data.PSObject.Properties.Name -contains 'customerPhone')) "HTTP=$($anonymous.status)"
Result 'other-customer-tracking-redacted' ($other.status -eq 200 -and -not ($other.data.PSObject.Properties.Name -contains 'customerPhone')) "HTTP=$($other.status)"
Result 'owner-tracking-contact' ($own.status -eq 200 -and $own.data.customerPhone -eq '0901234567') "HTTP=$($own.status)"
$r=Call-Api POST "/orders/$id/items" $null @{items=$items}; Result 'anonymous-add-rejected' ($r.status -eq 401) "HTTP=$($r.status)"
$r=Call-Api POST "/orders/$id/items" $tokens.minhanh @{items=$items}; Result 'other-customer-add-rejected' ($r.status -eq 403) "HTTP=$($r.status)"
$r=Call-Api PATCH "/orders/$id/status?value=CONFIRMED" $tokens.cashier; Result 'cashier-confirm' ($r.status -eq 200 -and $r.data.status -eq 'CONFIRMED') "HTTP=$($r.status)"
$r=Call-Api POST "/orders/$id/items" $tokens.khach @{items=$items}; Result 'owner-add-item' ($r.status -eq 200) "HTTP=$($r.status) $($r.data.message)"
foreach($step in @(@('barista','PREPARING'),@('barista','READY'),@('cashier','SERVED'))) { $r=Call-Api PATCH "/orders/$id/status?value=$($step[1])" $tokens[$step[0]]; Result "status-$($step[1])" ($r.status -eq 200) "HTTP=$($r.status) $($r.data.message)" }
$r=Call-Api POST "/orders/$id/pay" $tokens.cashier @{method='CASH'}; Result 'cash-payment' ($r.status -eq 200 -and $r.data.paymentStatus -eq 'PAID') "HTTP=$($r.status) status=$($r.data.status) $($r.data.message)"
$after=$null; for($i=0;$i -lt 15;$i++){ $after=Call-Api GET '/loyalty/me' $tokens.khach; if($after.data.points -gt $before.data.points){break}; Start-Sleep -Seconds 1 }
Result 'loyalty-earned' ($after.data.points -gt $before.data.points) "before=$($before.data.points) after=$($after.data.points)"
$ingredients=Call-Api GET '/inventory/ingredients' $tokens.cashier; $ingredient=@($ingredients.data)|Select-Object -First 1
if($ingredient){$beforeStock=[decimal]$ingredient.stock;$r=Call-Api PATCH "/inventory/ingredients/$($ingredient.id)/stock" $tokens.cashier @{amount=1;note='E2E test'};Result 'inventory-restock' ($r.status -eq 200 -and [decimal]$r.data.stock -eq ($beforeStock+1)) "HTTP=$($r.status)"}
$date=(Get-Date).AddDays(2).ToString('yyyy-MM-dd');$tables=Call-Api GET "/reservations/search-tables?date=$date&time=12%3A00&durationHours=1&guests=2" $tokens.khach
$table=@($tables.data)|Select-Object -First 1
if($table){$r=Call-Api POST '/reservations' $tokens.khach @{tableId=$table.id;name='Test User';phone='0901234567';date=$date;time='12:00';durationHours=1;guests=2}; Result 'reservation-create' ($r.status -eq 200 -and $r.data.code) "HTTP=$($r.status) $($r.data.message)"} else {Result 'reservation-find-table' $false "HTTP=$($tables.status)"}
$vnpay=Call-Api POST '/orders' $tokens.khach @{orderType='TAKEAWAY';customerName='Test User';customerPhone='0901234567';items=$items;paymentMethod='VNPAY'}
if($vnpay.status -eq 200){$r=Call-Api POST "/payments/vnpay/create/$($vnpay.data.id)";Result 'vnpay-sandbox-url' ($r.status -eq 200 -and $r.data.paymentUrl -like 'https://sandbox.vnpayment.vn/*') "HTTP=$($r.status)"}else{Result 'vnpay-create-order' $false "HTTP=$($vnpay.status) $($vnpay.data.message)"}
