# Selcom Payment Gateway (Checkout API): Integration Research

Researched 2026-12-03 for the WiseAfrica Travel & Tours Next.js (TypeScript, server-side) site.
This is research only. No app code was written.

Claims marked **UNCERTAIN** are not settled by the official docs or the reference code. Confirm them with Selcom (support@selcom.net) during onboarding.

## 0. Sources

| ID | Source | What it is |
|----|--------|------------|
| [DOCS] | https://developers.selcommobile.com/ | The official Selcom Developers API reference. It is one long page with sections for Authentication, API Response, Checkout API and Webhook Callback. Fetched 2026-12-03. |
| [PHP] | https://github.com/selcompaytechltd/selcom-apigw-client-php (`src/apigwClient.php`), Packagist `selcom/selcom-apigw-client` v1.0.5 | Official PHP client, published by the `selcompaytechltd` GitHub org |
| [NODE] | npm `selcom-apigw-client@1.0.0` (`index.js`), repo https://github.com/selcompaytechltd/selcom-apigw-client-nodejs | Official Node client |
| [PY] | https://github.com/selcompaytechltd/selcom-apigw-client-python (`src/selcom_apigw_client/apigwClient.py`) | Official Python client |
| [WOO] | https://github.com/selcompaytechltd/selcom-apigw-client-woocommerce (`SelcomPay-woocommerce-main.zip` → `wp-selcom-payment.php`) | Official WooCommerce plugin. This is the most complete real-world Checkout integration we found. |
| [LARAVEL] | https://github.com/bryceandy/laravel-selcom (`src/Selcom.php`, `src/Traits/HandlesCheckout.php`, `config/selcom.php`, `README.md`) | Popular community Laravel package |
| [GO] | https://github.com/Golang-Tanzania/selcompay-client (`client.go`, `api_checkout.go`) | Community Go client |
| [SAIN] | npm `sain-apigw-selcom@1.0.16` (https://unpkg.com/sain-apigw-selcom@1.0.16/readme.md) | Community Node wrapper. Its README mentions server whitelisting. |

The official docs pages show every example against the placeholder host `http://example.com`. Production hostnames appear only in client code (see §1).

---

## 1. Base URLs

| Environment | Base URL | Evidence |
|---|---|---|
| Live | `https://apigw.selcommobile.com/v1/` | [WOO] line 92: `$this->url = 'https://apigw.selcommobile.com/v1/'; //LIVE`. [LARAVEL] `Selcom.php`: `$subdomain = config('selcom.live') ? 'apigw' : 'apigwtest'; $this->apiUrl = "https://$subdomain.selcommobile.com/v1/";`. [GO] README: `host := "https://apigw.selcommobile.com"` |
| Test / sandbox | `https://apigwtest.selcommobile.com/v1/` | [WOO] line 93 (commented out): `//$this->url = 'https://apigwtest.selcommobile.com/v1/'; //TEST`. [LARAVEL] (as above) |

Both hostnames resolved in DNS on 2026-12-03: apigw → 102.222.27.17 and apigwtest → 155.12.12.213.
**UNCERTAIN:** [DOCS] never documents the test host. Selcom may give you a different test URL along with your credentials, so use whatever they send.

Endpoint paths are relative to the host and include `/v1`, for example `POST https://apigw.selcommobile.com/v1/checkout/create-order-minimal`.

---

## 2. Authentication and request signing

### 2.1 Headers (official, [DOCS] "Authentication")

| Header | Value |
|---|---|
| `Authorization` | `SELCOM <base64(API_KEY)>`. This is base64 of the API key's raw ASCII bytes. Do not hash it first. |
| `Timestamp` | "Datetime in ISO 8601 date format (YYYY-MM-DDThh:mm:ssTZD). Example 2019-02-26T09:30:46+03:00". It "Must match exactly what is used in signature generation. Time drift may cause request rejection." |
| `Digest-Method` | `HS256` (HMAC-SHA256). The docs also allow `RS256` (RSA-SHA256), but every client uses HS256. |
| `Digest` | `Base64( HMAC_SHA256(signing_string, API_SECRET) )`. This is base64 of the raw 32-byte MAC, not of the hex string. |
| `Signed-Fields` | "Comma-separated list of request parameter keys used to generate the signature". It "Must match the exact order used in signing string. Case-sensitive. Only include request parameters (exclude timestamp)." |
| `Content-Type` | `application/json` |
| `Accept` | `application/json`. [WOO] and [LARAVEL] send it; [DOCS] curl examples show it. |
| `Cache-Control` | `no-cache`. Optional; [WOO], [LARAVEL] and [GO] send it. |

Signing string rules, quoted from [DOCS]:

> Construct a string in this exact format: `timestamp=&field1=value1&field2=value2&...`
> Fields must follow the order in Signed-Fields · timestamp is always included first (even if not listed in Signed-Fields) · No extra spaces · Values must match request payload exactly

The docs omit the timestamp value in that template. All the clients put it there: `timestamp=<Timestamp header value>&k1=v1&k2=v2...`.

### 2.2 What every official client actually does

[PHP], [NODE], [PY] and [WOO] behave the same way. [LARAVEL] and [GO] match them.

```
signedFields = keys(payload) in insertion order, joined with ","        // ALL keys sent are signed
data         = "timestamp=" + timestamp
for key in signedFields: data += "&" + key + "=" + String(payload[key])  // raw values: no URL-encoding, no JSON-quoting
digest       = base64( HMAC_SHA256(key = API_SECRET (utf-8), message = data (utf-8)) )
```

- [PHP] `computeHeader`: `date_default_timezone_set('Africa/Dar_es_Salaam'); ... $timestamp = date('c'); $data = "timestamp=$timestamp"; foreach ($fieldOrder as $key) { $data .= "&$key=".strval($arrayData[$key]); } $digest = base64_encode(hash_hmac('sha256', $data, $this->apiSecret, true));`
- [NODE] `computeHeader`: `var authToken = "SELCOM" +' '+ Buffer.from(this.apiKey, 'ascii').toString('base64'); var timestamp = date.format(now,"YYYY-MM-DD[T]HH:mm:ssZZ"); ... data = data + "&" + key + "=" + jsonData[key]; ... crypto.createHmac('sha256', this.apiSecret).update(data).digest('base64')`
- [PY]: `now = datetime.datetime.now().astimezone(); timestamp = now.strftime("%Y-%m-%dT%H:%M:%S%z")` (this gives `+0300`, with no colon), then `hmac.new(key=bytes(apiSecret,'utf-8'), msg=bytes(data,'utf-8'), digestmod=hashlib.sha256)`.
- [GO]: `time.Now().Format(time.RFC3339)` (this gives `Z` when running in UTC). Its comment adds: "numbers are kept as their exact JSON literal so the value that is signed is byte-for-byte the value that is sent."

### 2.3 Timestamp format

- The documented format is `YYYY-MM-DDThh:mm:ss±hh:mm`, for example `2019-02-26T09:30:46+03:00` ([DOCS]).
- The reference implementations ([PHP] and [WOO] `date('c')` in `Africa/Dar_es_Salaam`, [NODE] `ZZ`) produce exactly `2025-01-15T10:30:00+03:00`. Copy this format: Tanzania local time (EAT, UTC+3, no DST), seconds precision, no milliseconds, offset with a colon.
- **UNCERTAIN:** [PY] sends `+0300` and [GO] can send `Z`, which suggests the gateway parses any ISO 8601 offset. It also suggests the signature only depends on the string matching the header byte-for-byte. Selcom does not document the allowed clock-skew window ("Time drift may cause request rejection"), so keep the server clock NTP-synced.
- The checkout curl examples in [DOCS] say `{timestamp in yyyy-dd-mm H:i:s format}`. That contradicts the Authentication section and all client code. Treat it as a docs error.

### 2.4 Nested and array fields

- [DOCS] does not define how to sign nested objects or arrays.
- The **create-order** curl example in [DOCS] shows nested `"billing": {...}` and `"shipping": {...}` objects. However, its `Signed-Fields` header lists dotted keys (`billing.firstname,billing.lastname,...`), and every language sample in [DOCS] sends **flat dotted keys** in the JSON body: `"billing.firstname": "John"`. So do [WOO] (`'billing.firstname' => $order->get_billing_first_name()`), [LARAVEL] and [GO] (`json:"billing.firstname"`).
- **Recommendation (high confidence):** never send nested objects. Flatten to literal dotted top-level keys (`"billing.firstname"`) in both the JSON body and the signature. No Checkout endpoint takes an array.
- **UNCERTAIN:** Whether the gateway accepts a nested `billing` object, and how it would canonicalise one. No client does this, so don't.

### 2.5 Values, ordering and GET requests

- **Value stringification.** Values are concatenated raw, with no URL-encoding (for example `buyer_name=John Doe` keeps the space). Numbers use their JSON literal, so `amount: 150000` is signed as `150000`. Don't send floats such as `150000.0`, because JS would stringify that to `150000` while the JSON might differ. Empty strings are signed as `key=`. Omit optional keys you don't use instead of sending `null`: PHP `strval(null)` gives `""` but JS gives `"null"`, so null behaviour is ambiguous.
- **Order.** `Signed-Fields` order must equal the signing-string order. The clients use the JSON key insertion order, so build the object once and derive the field list, string and body from that same object.
- **Signing only a subset.** [DOCS] says Signed-Fields covers "request parameter keys used to generate the signature", which implies a subset may be allowed. The [DOCS] examples are inconsistent: the create-order-minimal curl signs `buyer_user_id,payment_methods,payer_remarks,order_items`, which aren't in its body. **UNCERTAIN.** Follow the clients and sign every key you send.
- **GET and DELETE** (order-status, list-orders, cancel-order). The parameters go in the query string and are also signed. [WOO] `check_order_statuses`: `$signed_fields = "order_id"; $req = array('order_id' => $order_id); $url = $this->url.'checkout/order-status?order_id='.$order_id;`. [PHP] `getFunc`: `$urls = $this->baseUrl . $path . '?' . http_build_query($arrayData);`. Send no body on GET.

### 2.6 Header construction (TypeScript-ready pseudocode, Node `crypto`)

```ts
import { createHmac } from "node:crypto";

type SignableValue = string | number; // no nested objects, no null

/** EAT timestamp like PHP date('c') in Africa/Dar_es_Salaam: 2025-01-15T10:30:00+03:00 */
function selcomTimestamp(now = new Date()): string {
  const eat = new Date(now.getTime() + 3 * 60 * 60 * 1000); // Tanzania = UTC+3, no DST
  const iso = eat.toISOString().slice(0, 19);                // "YYYY-MM-DDTHH:mm:ss"
  return `${iso}+03:00`;
}

function selcomHeaders(apiKey: string, apiSecret: string, params: Record<string, SignableValue>) {
  const timestamp = selcomTimestamp();
  const keys = Object.keys(params);                          // insertion order == body order
  const signingString =
    `timestamp=${timestamp}` + keys.map((k) => `&${k}=${String(params[k])}`).join("");
  const digest = createHmac("sha256", apiSecret).update(signingString, "utf8").digest("base64");
  return {
    "Content-Type": "application/json",
    Accept: "application/json",
    "Cache-Control": "no-cache",
    Authorization: `SELCOM ${Buffer.from(apiKey, "utf8").toString("base64")}`,
    "Digest-Method": "HS256",
    Digest: digest,
    Timestamp: timestamp,
    "Signed-Fields": keys.join(","),
  };
}
// POST: fetch(base + path, { method: "POST", headers, body: JSON.stringify(params) })   // same object, same order
// GET/DELETE: fetch(base + path + "?" + new URLSearchParams(params), { method, headers })  // no body
```

### 2.7 Known signature examples

- **Official example (partial):** [DOCS] shows `Authorization: SELCOM MjAyY2I5NjJhYzU5MDc1Yjk2NGIwNzE1MmQyMzRiNzA=`. That is exactly `base64("202cb962ac59075b964b07152d234b70")`, the sample API key used throughout the docs, so the Authorization rule is confirmed. The docs also show `Digest: tW32A+O1FcpRj2o2mbWgF2r+vmILqqKwHqDryj+7lvI=` with `Timestamp: 2019-02-26T09:30:46+03:00`. **This digest cannot be reproduced.** The docs don't say which secret was used, and the two `Signed-Fields` lists shown disagree (`utilityref,vendor,pin,transid,amount,msisdn` and `utilitycode,utilityref,...`). I tried the sample secret `81dc9bdb52d04dc20036dbd8313ed055` and several field orders with no match. Do not use it as a test vector.
- **Self-computed test vector** (not from Selcom). I computed it with the algorithm in §2.2 and got the same result in Node `crypto` and Python `hmac`. It's useful as a unit-test fixture for our implementation.
  - api_key `202cb962ac59075b964b07152d234b70` → `Authorization: SELCOM MjAyY2I5NjJhYzU5MDc1Yjk2NGIwNzE1MmQyMzRiNzA=`
  - api_secret `81dc9bdb52d04dc20036dbd8313ed055`, Timestamp `2025-01-15T10:30:00+03:00`
  - Order-status GET, params `{order_id: "WA-20250115-0001"}`:
    - signing string `timestamp=2025-01-15T10:30:00+03:00&order_id=WA-20250115-0001`
    - `Digest: +0Xkd95qKe5uoiUDYE9H414t7DZ16UDQ+ebIw5lgoFU=`
  - create-order-minimal with the body in §3.1 (exact key order shown there):
    - Signed-Fields `vendor,order_id,buyer_email,buyer_name,buyer_phone,amount,currency,redirect_url,cancel_url,webhook,buyer_remarks,merchant_remarks,no_of_items`
    - signing string `timestamp=2025-01-15T10:30:00+03:00&vendor=VENDORTILL&order_id=WA-20250115-0001&buyer_email=john@example.com&buyer_name=John Doe&buyer_phone=255712345678&amount=150000&currency=TZS&redirect_url=aHR0cHM6Ly93aXNlYWZyaWNhLmV4YW1wbGUvYm9va2luZy9yZXR1cm4=&cancel_url=aHR0cHM6Ly93aXNlYWZyaWNhLmV4YW1wbGUvYm9va2luZy9jYW5jZWw=&webhook=aHR0cHM6Ly93aXNlYWZyaWNhLmV4YW1wbGUvYXBpL3NlbGNvbS93ZWJob29r&buyer_remarks=None&merchant_remarks=None&no_of_items=1`
    - `Digest: 9cPIR7s4GOkcS/NMqbxFjOzHCP9b5XrB3tvvfkn8B30=`

---

## 3. Checkout API

[DOCS] "Checkout API": "consume selcom's payment gateway for a complete ecommerce check process that supports Masterpass, Debit/Credit cards (Master, VISA. Amex), Mobile Money pull payments etc." Both create endpoints carry the note: "All urls in the request and response are base64 encoded."

### 3.1 `POST /v1/checkout/create-order-minimal` (non-card)

[DOCS]: "Create a new order post checkout from your ecommerce website for non-card payments. This api cannot be used for card payments. Card payment option wont be displayed on the payment gateway page after redirection. Ideal for mobile wallet push payments and manual payments..."

> **Important for a tour operator taking foreign tourists' cards:** use `create-order` (§3.2) when you want card payments. `create-order-minimal` shows mobile money and manual options only.

| Field | Req. | Notes ([DOCS] table) |
|---|---|---|
| `vendor` | M | "Vendor/Merchant ID allocated by Selcom" (the Till/vendor number, e.g. `SHOP203`) |
| `order_id` | M | "Order id that uniquely identifies the order" |
| `buyer_email` | M | |
| `buyer_name` | M | Full name |
| `buyer_phone` | M | MSISDN, e.g. `255781234XXX` (see §6) |
| `amount` | M | e.g. `5000` (see §6) |
| `currency` | M | "International currency code TZS, USD" |
| `redirect_url` | O | **Base64** of the URL the buyer returns to after payment |
| `cancel_url` | O | **Base64** of the URL used when the buyer cancels |
| `webhook` | O | **Base64** of the webhook callback URL. **Send it; this is how Selcom notifies you.** |
| `buyer_remarks` | O | Free text |
| `merchant_remarks` | O | Free text |
| `no_of_items` | M | "No of items in the order (No of product times no items)" |
| `header_colour` | O | e.g. `#FF0012`, payment page header colour |
| `link_colour` | O | e.g. `#FF0012` |
| `button_colour` | O | e.g. `#FF0012` |
| `expiry` | O | "Expiry in minutes", e.g. `60` |

Notes:
- The minimal curl sample in [DOCS] shows a plain (non-base64) `webhook` URL. Every other sample and the parameter table use base64, as do [WOO] (`'webhook' => base64_encode(get_site_url().'/wc-api/' . $this->id)`) and [LARAVEL]. **Use base64.**
- `#` in colour values is signed raw (`header_colour=#FF0012`).

Example request body:

```ts
const body = {
  vendor: "VENDORTILL",
  order_id: "WA-20250115-0001",
  buyer_email: "john@example.com",
  buyer_name: "John Doe",
  buyer_phone: "255712345678",
  amount: 150000,
  currency: "TZS",
  redirect_url: "aHR0cHM6Ly93aXNlYWZyaWNhLmV4YW1wbGUvYm9va2luZy9yZXR1cm4=", // base64("https://wiseafrica.example/booking/return")
  cancel_url:   "aHR0cHM6Ly93aXNlYWZyaWNhLmV4YW1wbGUvYm9va2luZy9jYW5jZWw=",   // base64("https://wiseafrica.example/booking/cancel")
  webhook:      "aHR0cHM6Ly93aXNlYWZyaWNhLmV4YW1wbGUvYXBpL3NlbGNvbS93ZWJob29r", // base64("https://wiseafrica.example/api/selcom/webhook")
  buyer_remarks: "None",
  merchant_remarks: "None",
  no_of_items: 1,
};
```

Example response ([DOCS]):

```json
{
  "reference": "0289999288",
  "resultcode": "000",
  "result": "SUCCESS",
  "message": "Payment notification logged",
  "data": [{ "gateway_buyer_uuid": "12344321", "payment_token": "80008000", "qr": "QR",
             "payment_gateway_url": "aHR0cDpleGFtcGxlLmNvbS9wZy90MTIyMjI=" }]
}
```

`data[0].payment_gateway_url` is **base64**. Decode it and redirect the buyer there. [WOO] does this with `'redirect' => base64_decode($response['data'][0]['payment_gateway_url'])`, and [LARAVEL] does the same. `payment_token` and `qr` let you show a pay-by-token or QR option without redirecting. Note that the create-order sample in [DOCS] shows a non-encoded URL (`"http:example.com/Ahesmey"`), but the text says all URLs are base64. Decode defensively: if the value already starts with `http`, use it as-is.

### 3.2 `POST /v1/checkout/create-order` (cards + all methods)

[DOCS]: "Create a new order post checkout from your ecommerce website. Card payments with no billing info will get rejected."

This takes every field in §3.1 plus the fields below.

| Field | Req. | Notes |
|---|---|---|
| `buyer_userid` | O | Buyer's user id on your site; "Should be empty for guest check[out]" |
| `gateway_buyer_uuid` | O | "Used to display stored card... returned first time the user creates an order" |
| `payment_methods` | M | "comma separated list of ALL, MASTERPASS, CARD, MOBILEMONEYPULL" |
| `billing.firstname` | M | |
| `billing.lastname` | M | |
| `billing.address_1` | M | |
| `billing.address_2` | O | |
| `billing.city` | M | |
| `billing.state_or_region` | M | |
| `billing.postcode_or_pobox` | M | |
| `billing.country` | M | ISO country code, e.g. `TZ`, `US`, `GB` |
| `billing.phone` | M | |
| `shipping.*` | O | The same sub-keys as `billing.*`, all optional (not needed for tours) |

Field names have small inconsistencies across [DOCS]: `buyer_userid` (table and code) vs `buyer_user_id` (curl Signed-Fields), and `billing.email` appears only in a curl header. **Use the table names.**

Example body (flat dotted keys, see §2.4):

```ts
const body = {
  vendor: "VENDORTILL",
  order_id: "WA-20250115-0002",
  buyer_email: "jane@example.co.uk",
  buyer_name: "Jane Smith",
  buyer_phone: "447700900123",
  amount: 120,                 // see §6 for USD
  currency: "USD",
  payment_methods: "ALL",
  redirect_url: "<base64 url>",
  cancel_url: "<base64 url>",
  webhook: "<base64 url>",
  "billing.firstname": "Jane",
  "billing.lastname": "Smith",
  "billing.address_1": "1 High Street",
  "billing.city": "London",
  "billing.state_or_region": "London",
  "billing.postcode_or_pobox": "SW1A1AA",
  "billing.country": "GB",
  "billing.phone": "447700900123",
  buyer_remarks: "Spice tour 2 pax",
  merchant_remarks: "None",
  no_of_items: 1,
  header_colour: "#0B5D4B",
  expiry: 60,
};
```

The response has the same shape as §3.1, with `data[0].gateway_buyer_uuid`, `payment_token`, `qr` and `payment_gateway_url` (base64).

### 3.3 `GET /v1/checkout/order-status?order_id={order_id}`

Signed-Fields is `order_id` ([DOCS], [WOO]).

```json
{
  "reference": "0289999288",
  "resultcode": "000",
  "result": "SUCCESS",
  "message": "Order fetch successful",
  "data": [{ "order_id": "123", "creation_date": "2019-06-06 22:00:00", "amount": "1000",
             "payment_status": "PENDING", "transid": null, "channel": null, "reference": null, "phone": null }]
}
```

- `payment_status` can be `PENDING`, `COMPLETED`, `CANCELLED`, `USERCANCELLED`, `REJECTED` or `INPROGRESS`.
- `transid`, `channel` (e.g. `AIRTELMONEY`), `reference` and the phone field are "Available on COMPLETED payments only".
- The docs table calls the phone field `msisdn`, but the JSON sample uses `phone`. Read both.
- `amount` comes back as a **string**.
- [WOO] treats `data[0].payment_status == "COMPLETED"` as paid and `"CANCELLED"` as cancelled.

### 3.4 `DELETE /v1/checkout/cancel-order?order_id={order_id}`

Signed-Fields is `order_id`. "Cancel an order before customer completes the payment. An expired or completed order cannot be cancelled." ([DOCS])

```json
{ "reference": "0289999288", "resultcode": "000", "result": "SUCCESS", "message": "Order cancelled successfully", "data": [] }
```

### 3.5 `GET /v1/checkout/list-orders?fromdate=YYYY-MM-DD&todate=YYYY-MM-DD`

Signed-Fields is `fromdate,todate`.

```json
{ "reference": "0289999288", "resultcode": "000", "result": "SUCCESS", "message": "Order fetch successful",
  "data": [ { "order_id": "123", "creation_date": "2019-06-06 22:00:00", "amount": "1000", "payment_status": "PENDING" },
            { "order_id": "124", "creation_date": "2019-06-06 22:10:00", "amount": "2000", "payment_status": "CANCEL" } ] }
```

- Use these exact lowercase parameter names. [LARAVEL] sends `fromDate`/`toDate` via `compact()`, which is probably a bug in that package.
- The sample shows the value `CANCEL`, which doesn't match the documented enum. Map unknown values to "not paid".

### 3.6 Other Checkout endpoints ([DOCS]; not needed for v1)

- `POST /v1/checkout/wallet-payment` `{transid, order_id, msisdn}` triggers a USSD push to the buyer's phone for an existing order. The response has `resultcode "111"`, `result "PENDING"` and "You will receive a callback shortly."
- `POST /v1/checkout/selcompesa-payment` does the same for Selcom Pesa.
- `GET /v1/checkout/stored-cards`, `DELETE /v1/checkout/delete-card` and `POST /v1/checkout/card-payment` handle stored cards.
- There is also a "Create Till Alias" endpoint.

### 3.7 Result codes ([DOCS] "API Response")

| result | resultcode | Meaning |
|---|---|---|
| SUCCESS | `000` | Successful |
| INPROGRESS | `111`, `927` | In progress; query for the final status |
| AMBIGUOUS | `999` | Unknown; wait for reconciliation |
| FAIL | anything else | Failed |

Compare `resultcode` **as a string** (`=== "000"`). The PHP code uses `== 000`, which works because of PHP's loose comparison. For INPROGRESS and AMBIGUOUS, [DOCS] says to "Wait for 3 minutes ... Invoke the Transaction Status Query API ... Repeat the query at 3-minute intervals", escalate to helpdesk@selcom.net, and "Avoid immediate retries to prevent duplicate processing."

---

## 4. Webhook callback (Selcom → our server)

[DOCS] "Webhook Callback": "Payment status callback api from payment gateway to ecommerce website. **Note : Webhook only on successful transcations".

- **Method:** POST. The [DOCS] sample is a `curl ... -d '{...}'` (curl uses POST when `-d` is given) with `Content-Type: application/json`. [LARAVEL] registers `Route::post('checkout-callback', ...)`.
- **Body encoding: UNCERTAIN.** [DOCS] shows JSON. However, [WOO] reads the webhook through PHP `$_REQUEST['order_id']`, `$_REQUEST['payment_status']` and `$_REQUEST['transid']`. That array is only filled from query strings and form-encoded bodies, never from JSON. **Accept both JSON and `application/x-www-form-urlencoded`, and also read query parameters.**
- **Payload** ([DOCS] sample):

```json
{
  "result": "SUCCESS",
  "resultcode": "000",
  "order_id": "602021152",
  "transid": "7945454515",
  "reference": "856266164161",
  "channel": "TIGOPESATZ",
  "amount": "10000",
  "phone": "255000000001",
  "payment_status": "COMPLETED"
}
```

| Field | Meaning ([DOCS]) |
|---|---|
| `transid` | "Thirdparty transaction id same as payment request" (the channel transaction id) |
| `order_id` | Our order id |
| `reference` | "Selcom Gateway transaction reference" |
| `result` | `SUCCESS` / `FAIL` |
| `resultcode` | e.g. `000` |
| `payment_status` | `COMPLETED`, `CANCELLED`, `PENDING`, `USERCANCELED` |
| `channel` | e.g. `TIGOPESATZ` |
| `amount` | String |
| `phone` | String |

Spelling inconsistencies in [DOCS]:
- The table example says `COMPLETE`, but the sample and the order-status enum say `COMPLETED`.
- The curl sample has the typo `"resulcode"`.
- The enum is spelled both `USERCANCELED` and `USERCANCELLED`.

Normalise `payment_status`: uppercase it, and treat only `COMPLETED` as paid.

- **Authenticity:** the [DOCS] webhook sample shows Selcom sending `Authorization: SELCOM ...`, `Digest-Method`, `Digest`, `Timestamp` and `Signed-Fields: transid,order_id,reference,result,resultcode,payment_status` headers. **UNCERTAIN:** no doc explains which key or secret Selcom signs with, and none of the official plugins ([WOO], [LARAVEL]) verify it. [WOO] trusts `$_REQUEST`; [LARAVEL] trusts the request and only updates rows that match `transid` + `order_id`.
- **Recommendation:**
  1. Treat the webhook only as a trigger. On receipt, look up our own booking by `order_id`, then call `GET /v1/checkout/order-status` server-to-server (signed with our credentials). Mark the booking paid only if `resultcode === "000"`, `data[0].payment_status === "COMPLETED"`, and `Number(data[0].amount)` matches our stored amount (and currency).
  2. Optionally, verify the Digest using our API secret and the same algorithm (`timestamp=<Timestamp>&` + the Signed-Fields values from the body). Log the result rather than rejecting on it, until Selcom confirms how they sign.
  3. Make the handler idempotent: Selcom may retry, and the redirect may arrive first. Always return HTTP 200 quickly.
  4. Selcom only sends the webhook on success. Also reconcile pending orders by polling order-status, for example after the buyer returns to `redirect_url` and from a scheduled job, at the 3-minute cadence [DOCS] suggests for INPROGRESS.
  5. Optionally allowlist Selcom source IPs if Selcom provides them. **UNCERTAIN:** none are published. [SAIN] says to "whitelist your server", which suggests Selcom allowlists *our* outbound IP for API calls. Plan for a static egress IP; see §7.
- **Redirect return:** the buyer comes back to `redirect_url`. **UNCERTAIN:** whether Selcom appends any query parameters. [WOO] adds its own `?order_id=<id>` to the redirect URL before base64-encoding it, which suggests Selcom does not add them reliably. Put our order or booking id in the redirect URL ourselves, and never trust the redirect as proof of payment. Re-query order-status instead.

---

## 5. Recommended TS types (from the docs; all optional fields guarded)

```ts
type SelcomResultCode = "000" | "111" | "927" | "999" | string;
interface SelcomEnvelope<T> {
  reference?: string; transid?: string;
  resultcode: SelcomResultCode; result: "SUCCESS" | "FAIL" | "INPROGRESS" | "PENDING" | "AMBIGOUS" | "AMBIGUOUS" | string;
  message?: string; data: T[];
}
interface CreateOrderData { gateway_buyer_uuid?: string; payment_token?: string; qr?: string; payment_gateway_url: string /* base64 */ }
type PaymentStatus = "PENDING" | "COMPLETED" | "CANCELLED" | "USERCANCELLED" | "USERCANCELED" | "REJECTED" | "INPROGRESS" | string;
interface OrderStatusData {
  order_id: string; creation_date: string; amount: string; payment_status: PaymentStatus;
  transid: string | null; channel: string | null; reference: string | null; phone?: string | null; msisdn?: string | null;
}
interface SelcomWebhookPayload {
  order_id: string; transid?: string; reference?: string; result?: string; resultcode?: string; resulcode?: string;
  payment_status?: string; channel?: string; amount?: string; phone?: string;
}
```

---

## 6. Currencies, amounts and phone numbers

- **Currencies:** "International currency code TZS, USD" ([DOCS], create-order and create-order-minimal tables). [WOO] hard-codes `'currency' =>'TZS'` for minimal (mobile money) orders but passes the store currency (`$order->get_currency()`) for full card orders. **UNCERTAIN:** whether USD is enabled on a given merchant account, and whether mobile-money channels accept USD (they almost certainly settle in TZS). Expect TZS-only for mobile money and confirm USD card acceptance with Selcom.
- **Amount format:** a JSON number, shown as an integer in every example (`5000`, `8000`, `10000`). [WOO] and [LARAVEL] cast with `(int)`. TZS has no minor unit in practice, so send whole shillings. **UNCERTAIN:** whether USD amounts may have decimals (e.g. `120.50`) or must be whole dollars. Nothing documents it. Until Selcom confirms, quote USD tour prices in whole dollars. If you must send decimals, make sure the signed string and the JSON literal are identical (e.g. `120.5`), as in §2.5. Responses return amounts as strings.
- **Phone format:** international MSISDN with no `+` and no spaces, e.g. `255781234XXX` and `255682555555` ([DOCS]; field description "Buyers msisdn"). Normalise Tanzanian numbers `07XXXXXXXX` or `+255 7XX...` to `2557XXXXXXXX`. **UNCERTAIN:** whether foreign numbers (e.g. `44...`) are accepted for card orders. They're probably accepted as plain strings, but mobile-money push needs a Tanzanian number.
- **order_id:** must be unique per order. Selcom keys status and cancel calls on it. Use a URL-safe string; Laravel uses `PREFIX + unixtime + rand`. **UNCERTAIN:** maximum length and allowed characters are not documented. Stick to `[A-Za-z0-9-]` and 30 characters or fewer.

---

## 7. Getting credentials (test and live)

- [DOCS] banner: "Email support@selcom.net for API Keys and credentials". The intro says to contact the team at info@selcom.net. Under Authentication: "Kindly reach out to our business team for further information on getting access."
- You get three values: **Vendor ID** (Till number), **API Key** and **API Secret**. The [WOO] settings fields say: "You can find your merchant ID / API key / secret key under the security settings section", meaning the Selcom merchant portal.
- [LARAVEL] README: "After obtaining the three credentials from Selcom support ... Note that when starting you will be provided with test credentials. When you change to live credentials don't forget to change `SELCOM_IS_LIVE` to `true`." Its config comment adds that the key and secret "should be different when changing between live & test."
- There is no self-serve sandbox signup. The credentials come from Selcom after merchant onboarding, which needs KYC and a merchant agreement.
- **UNCERTAIN:** IP whitelisting. [SAIN] says to "Register at selcom to get you apikey, secretKey and whitelist your server". Plan for Selcom requiring a fixed outbound IP. On Vercel this means a static-IP egress option or a small proxy with a fixed IP. Ask Selcom whether this is required for Checkout.
- Ask Selcom during onboarding:
  1. The test base URL
  2. Whether IP allowlisting is required
  3. Whether USD is enabled and whether it accepts decimals
  4. How webhooks are signed (which secret)
  5. Webhook retry policy
  6. Webhook source IPs
  7. Allowed timestamp skew

---

## 8. Recommended server flow for the Next.js site

1. Create a booking row in our database with `status = pending`, a unique `order_id`, and the amount and currency.
2. Call `create-order` from a server action or route handler (it supports cards and mobile money, `payment_methods: "ALL"`). Credentials come from server-only env vars: `SELCOM_BASE_URL`, `SELCOM_VENDOR_ID`, `SELCOM_API_KEY`, `SELCOM_API_SECRET`.
3. On `resultcode === "000"`, base64-decode `data[0].payment_gateway_url` and redirect the buyer there.
4. Handle the webhook at `POST /api/selcom/webhook`: parse JSON or form data, take `order_id`, re-query `order-status`, and check status, amount and currency. Update the booking idempotently and return 200.
5. On the redirect page (`/booking/return?ref=<order_id>`), re-query `order-status`. Show "confirmed" or "processing". Never trust query parameters as proof of payment.
6. Run a scheduled reconciliation that queries `order-status` for bookings that have been pending for more than 3 minutes. Optionally call `cancel-order` once a booking is past its `expiry`.
