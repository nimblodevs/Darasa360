# M-Pesa Gateway: Responses and Errors

_Last reviewed: 2026-12-05_

This guide documents the response behavior implemented by this project under
`/api/v1/mpesa`. The same router is also mounted at `/api/payments/mpesa` for
compatibility. It separates this API's HTTP responses from Safaricom Daraja
response fields. The two code systems are not interchangeable.

## Official Daraja 3.0 sources

Safaricom currently describes Daraja 3.0 as the developers' portal for Safaricom
and M-Pesa APIs: <https://developer.safaricom.co.ke/apis>.

Use the published API page and test credentials for the integration environment
you are using. The sandbox and production hostnames are distinct:

| Environment | API base                          | OAuth base                                                                        |
| ----------- | --------------------------------- | --------------------------------------------------------------------------------- |
| Sandbox     | `https://sandbox.safaricom.co.ke` | `https://sandbox.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials` |
| Production  | `https://api.safaricom.co.ke`     | `https://api.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials`     |

Daraja APIs in production should only be called after the Safaricom app has been
approved and the application credentials, short code, pass key, initiator
credentials, and callback URLs are configured for the intended environment.
Sandbox credentials must not be used as production credentials.

The principal M-Pesa APIs currently published through Daraja include M-Pesa
Express (STK Push), C2B, B2C, Transaction Status, Account Balance,
Reversal, Mobile Number Validation, Tax Remittance, and Bill Manager. The
availability of each API and the exact credentials or short codes required can
depend on the Safaricom app, merchant setup, and environment. Confirm those
details in the Safaricom portal before onboarding or enabling a product.

## APIs relevant to Darasa360

Safaricom's official Daraja catalog is the implementation reference:
<https://developer.safaricom.co.ke/apis>.

### Implemented or represented in this project

| Daraja API                       | Project use                                                                                          | Status                                                                                                           |
| -------------------------------- | ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Authorization / OAuth            | Obtain access tokens for Daraja requests.                                                            | Required supporting API; use client credentials.                                                                 |
| M-Pesa Express (STK Push)        | Pay invoices and top up school/wallet balances from a customer's phone.                              | Backend endpoint submits to Daraja when configured; the browser demo still uses local data.                      |
| M-Pesa Express Query (STK Query) | Query a checkout request and update a matching local transaction.                                    | Implemented by the backend API.                                                                                  |
| C2B Register URLs                | Register Paybill or Till validation and confirmation callbacks.                                      | Implemented by the backend API.                                                                                  |
| C2B Validation and Confirmation  | Validate a reference and amount against a pending local intent, then record a matching confirmation. | Implemented as backend callback routes; this is not subscriber KYC verification.                                 |
| B2C v3                           | Send supplier payments, staff reimbursements, parent refunds, or bursary payouts.                    | Implemented by the backend API; browser demo flows remain local.                                                 |
| B2C Hakikisha                    | Verify a recipient's M-Pesa subscriber name before a payout.                                         | Represented in the B2C treasury flow. Live use requires merchant approval.                                       |
| Mobile Number Validation         | Normalize Kenyan phone numbers and optionally match a National ID against Safaricom KYC records.     | Represented in the treasury mobile validation flow; live KYC matching requires restricted enterprise permission. |
| Transaction Status               | Check the authoritative status of C2B, B2C, or STK transaction receipts.                             | Implemented by the backend API.                                                                                  |
| Reversal                         | Reverse duplicate or erroneous C2B/STK deposits and record the reversal.                             | Implemented by the backend API.                                                                                  |

### Also implemented

| Daraja API      | Project use                                                        | Implementation status                                                      |
| --------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| Account Balance | Reconcile the merchant Paybill/Till balance and treasury position. | Backend endpoint implemented; useful for finance operations and reporting. |

### Not currently relevant

| Daraja API                                             | Reason                                                                                            |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| Tax Remittance                                         | The project does not currently remit taxes through a Daraja tax short code.                       |
| Bill Manager                                           | This is a separate biller/onboarding ecosystem and is not required for direct invoice collection. |
| C2B, B2C, and STK APIs for non-M-Pesa-mobile use cases | A valid M-Pesa sandbox/customer or approved business short code is required for live use.         |

The Darasa360 client is currently a browser-only demo that persists seeded
records in local storage; its payment screens do not call this backend. The API
has a separate Daraja integration and can make live provider calls when its
credentials and public HTTPS callback URL are configured.

## Authentication and idempotency

All client-initiated routes require either the `x-mpesa-api-key` header or
`Authorization: Bearer <key>`. The server's `MPESA_API_KEY` must be at least
32 characters. Callback routes use the configured callback token in the URL
instead; in production they also require the request IP to be in
`MPESA_ALLOWED_IPS`.

The Express application trusts exactly one proxy hop. Configure the ingress so
that there is exactly one trusted proxy between the caller and this service;
do not add the ingress address to `MPESA_ALLOWED_IPS`. In production, that
allowlist must contain Safaricom callback source IPs. If the ingress also
filters Safaricom source ranges, treat that as an additional network boundary;
the application still checks the original callback source IP against
`MPESA_ALLOWED_IPS`.

The following operation requests also require an `Idempotency-Key` header:

- `POST /api/v1/mpesa/stk-push`
- `POST /api/v1/mpesa/stkpush`
- `POST /api/v1/mpesa/c2b/intents`
- `POST /api/v1/mpesa/b2c`
- `POST /api/v1/mpesa/reversal`

The key must contain 8–128 characters from `A-Z`, `a-z`, `0-9`, `.`, `_`, `:`,
or `-`. Repeating a key with the same request normally returns the existing
operation; if an STK request has not yet received its checkout request ID, the
retry returns `409` so its outcome can be reconciled. Reusing a key with
different request data returns `409 Conflict`.

Configure the backend with `MPESA_ENVIRONMENT`, `MPESA_API_KEY`,
`MPESA_CONSUMER_KEY`, `MPESA_CONSUMER_SECRET`, `MPESA_SHORT_CODE`,
`MPESA_PASSKEY`, `MPESA_INITIATOR_NAME`, `MPESA_SECURITY_CREDENTIAL`,
`MPESA_CALLBACK_BASE_URL`, `MPESA_CALLBACK_TOKEN`, and `DATABASE_URL`.
`MPESA_CALLBACK_BASE_URL` must be HTTPS, including in sandbox. The callback
token must be at least 32 characters. `MPESA_ENVIRONMENT` defaults to
`sandbox`. The API constructs callback URLs beneath
`/api/v1/mpesa/callbacks/:token/`. In production, set `MPESA_ALLOWED_IPS` to a
comma-separated list of Safaricom callback source IPs. Apply
[`0002_mpesa_balance_details.sql`](./migrations/0002_mpesa_balance_details.sql)
when deploying the balance-callback persistence change.

## HTTP routes

These paths are relative to `/api/v1/mpesa`; the compatibility mount at
`/api/payments/mpesa` exposes the same routes.

| Method | Path                                                                            | Purpose                                                             |
| ------ | ------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `POST` | `/stk-push`, `/stkpush`                                                         | Submit an STK Push.                                                 |
| `POST` | `/stk-query`, `/stkquery`                                                       | Query an STK checkout request.                                      |
| `POST` | `/c2b/intents`                                                                  | Create a pending C2B reference and amount.                          |
| `POST` | `/c2b/register-urls`                                                            | Register C2B validation and confirmation callback URLs with Daraja. |
| `POST` | `/b2c`                                                                          | Submit a B2C payout.                                                |
| `POST` | `/transaction-status`                                                           | Submit a transaction status query.                                  |
| `POST` | `/reversal`                                                                     | Submit a transaction reversal.                                      |
| `POST` | `/account-balance`                                                              | Submit an account balance query.                                    |
| `GET`  | `/transactions/:id`                                                             | Retrieve a stored transaction by UUID.                              |
| `POST` | `/callbacks/:token/stk`                                                         | Receive an STK callback.                                            |
| `POST` | `/callbacks/:token/c2b/validation`                                              | Validate a C2B reference and amount.                                |
| `POST` | `/callbacks/:token/c2b/confirmation`                                            | Record a C2B confirmation.                                          |
| `POST` | `/callbacks/:token/b2c/result`, `/callbacks/:token/b2c/timeout`                 | Receive B2C result and timeout callbacks.                           |
| `POST` | `/callbacks/:token/transaction/result`, `/callbacks/:token/transaction/timeout` | Receive transaction-status callbacks.                               |
| `POST` | `/callbacks/:token/reversal/result`, `/callbacks/:token/reversal/timeout`       | Receive reversal callbacks.                                         |

## HTTP responses

| HTTP status                 | Meaning in this API                                                                                                                                                                                               | Typical response or action                                                    |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `200 OK`                    | A query returned, a callback was acknowledged, or an idempotent retry found an existing operation.                                                                                                                | Read the returned Daraja response or transaction record.                      |
| `201 Created`               | A new C2B intent was recorded.                                                                                                                                                                                    | Keep the returned `id` and `external_reference`.                              |
| `202 Accepted`              | An asynchronous Daraja operation was submitted.                                                                                                                                                                   | This is not proof of payment. Track the transaction and reconcile its result. |
| `400 Bad Request`           | The request, idempotency key, callback payload, or transaction UUID is invalid.                                                                                                                                   | Correct the request and retry.                                                |
| `401 Unauthorized`          | The supplied API key or callback token is missing or invalid.                                                                                                                                                     | Use the configured API key or callback URL.                                   |
| `403 Forbidden`             | In production, a callback source IP is not in `MPESA_ALLOWED_IPS`.                                                                                                                                                | Check the allowlist and the IP Express receives for the callback.             |
| `404 Not Found`             | The requested transaction UUID does not exist.                                                                                                                                                                    | Check the transaction ID.                                                     |
| `409 Conflict`              | An idempotency key conflicts with a different request, a pending C2B reference already exists, a C2B receipt conflicts with a previously recorded payment, or a C2B confirmation cannot be recorded consistently. | Reconcile the existing transaction or correct the reference/amount.           |
| `500 Internal Server Error` | An unexpected local or database error occurred.                                                                                                                                                                   | Check server diagnostics and reconcile transaction status before retrying.    |
| `502 Bad Gateway`           | Daraja could not be reached, returned a non-success HTTP response, or returned an invalid response.                                                                                                               | Treat the outcome as uncertain and reconcile before creating a new operation. |
| `503 Service Unavailable`   | Required API key, database, or Daraja configuration is missing/invalid; the production callback allowlist is missing; or a callback could not be matched.                                                         | Fix the configuration or investigate the unmatched callback.                  |

Known M-Pesa errors return this envelope (400 uses `INVALID_REQUEST`; other
M-Pesa errors use `MPESA_ERROR`):

```json
{
  "error": {
    "code": "INVALID_REQUEST",
    "message": "Request body is invalid."
  }
}
```

Unexpected errors are passed to Express's remaining error handling and are not
normalized by the M-Pesa error handler.

## Operation responses

STK Push, B2C payout, transaction-status, reversal, and account-balance
submissions return `202 Accepted`. Their response contains an operation ID, a
reference, a status, and the Daraja response when available:

```json
{
  "operationId": "operation-id",
  "reference": "merchant-reference",
  "status": "PENDING",
  "data": {
    "ResponseCode": "0",
    "ResponseDescription": "Accepted"
  }
}
```

`202` means the request was accepted for processing; it does not mean the
customer paid. A non-zero Daraja `ResponseCode` can result in an operation
whose status is already `FAILED`, even though the local HTTP response is
`202`. Inspect `status` and `data.ResponseCode`. C2B intent creation instead
returns `201` for a new intent and `200` when the same idempotent request
already exists.

The operation status values are:

| Status      | Meaning                                                                                                            |
| ----------- | ------------------------------------------------------------------------------------------------------------------ |
| `PENDING`   | Submitted or awaiting a callback.                                                                                  |
| `COMPLETED` | A callback reported a successful result.                                                                           |
| `FAILED`    | Daraja or a callback reported failure.                                                                             |
| `TIMED_OUT` | A timeout callback was received.                                                                                   |
| `UNKNOWN`   | An STK request failed after submission and provider acceptance could not be determined. Reconcile before retrying. |

`POST /api/v1/mpesa/stk-query` (also `/stkquery`) calls Daraja and returns its
query response with `200 OK`. If the checkout request ID matches a stored
transaction and Daraja returns a result code, the API also updates that
transaction. Retrieve the local record, including any stored receipt and
result description, with `GET /api/v1/mpesa/transactions/:id`.

## Callback responses and Daraja result codes

For an accepted callback, the API acknowledges receipt with HTTP `200` and a
Daraja-style body such as:

```json
{ "ResultCode": 0, "ResultDesc": "Accepted" }
```

For the STK and treasury callbacks, `ResultCode: 0` here means **the callback
was processed**, not necessarily that the payment succeeded. The transaction
outcome is recorded separately:

- Daraja callback `ResultCode: 0` → `COMPLETED`
- Non-zero callback `ResultCode` → `FAILED`
- A timeout callback → `TIMED_OUT`

For an STK callback, the handler checks the transaction, amount, and phone and
queries Daraja before recording a successful result. A failed result description
is stored on the transaction and can be retrieved from
`GET /api/v1/mpesa/transactions/:id`; the acknowledgement still uses
`ResultCode: 0` to confirm callback processing.

`POST /api/v1/mpesa/callbacks/:token/c2b/validation` accepts Daraja's
`BillRefNumber` and `TransAmount` fields. The callback token in the URL is
validated; in production, the request source IP must also be listed in
`MPESA_ALLOWED_IPS`. A matching pending reference and amount returns
`ResultCode: 0` and `ResultDesc: "Accepted"`; otherwise the callback denies the
payment with `ResultCode: "C2B00012"` and
`ResultDesc: "Invalid payment reference or amount"`. A matching C2B
confirmation completes that intent. If a valid confirmation arrives after the
intent was consumed by a concurrent confirmation, the settled transfer is
recorded separately by its receipt so it is not lost. An identical recorded
receipt is acknowledged as a replay; a conflicting reuse of a receipt returns
`409`.

Malformed callback payloads return `400`. Unmatched STK and treasury result
callbacks return `503`; C2B validation instead denies the payment with the
callback result described above. A terminal STK callback with a stored receipt
and an identical previously-recorded C2B confirmation are acknowledged
without applying a new state change.

The Daraja request `ResponseCode` and callback `ResultCode` are provider
fields, not this API's HTTP status. For successful upstream HTTP responses,
provider fields are available in the operation's `data` or query result. A
non-success upstream HTTP response is mapped to local `502`; its full provider
error body is not returned to the client.

## Rate limits

The current M-Pesa router does not install local per-route rate limits. Daraja
quotas and network or deployment-level limits still apply. The provider client
maps upstream non-success HTTP responses, including quota responses, to local
`502`; reconcile the operation before retrying.

## Validation errors

The Zod schemas in `mpesa.schema.ts` define request validation. In particular:

- Kenyan phone numbers are normalized to `2547XXXXXXXX` or `2541XXXXXXXX`.
- STK Push and C2B intent amounts are integers from 1 to 250,000.
- B2C and reversal amounts are integers from 1 to 70,000,000.
- STK account references and C2B references contain 1–12 characters.
- STK transaction descriptions contain 1–13 characters.
- Checkout request IDs contain 1–128 characters.
- Transaction IDs contain 6–40 alphanumeric characters.

For the full request schemas, see
[`src/modules/mpesa/mpesa.schema.ts`](./src/modules/mpesa/mpesa.schema.ts).

## Daraja C2B result codes

The API exposes a C2B validation callback. Its current behavior returns `0`
for a pending intent with a matching reference and amount, and `C2B00012` for
an invalid reference or amount. The other codes below are general Daraja
reference values and are not emitted by this callback implementation.

| `ResultCode` | `ResultDesc`           |
| ------------ | ---------------------- |
| `C2B00011`   | Invalid MSISDN         |
| `C2B00012`   | Invalid Account Number |
| `C2B00013`   | Invalid Amount         |
| `C2B00014`   | Invalid KYC Details    |
| `C2B00015`   | Invalid Short code     |
| `C2B00016`   | Other Error            |

## Daraja Mobile Number Validation codes

The Mobile & KYC Validation flow normalizes Kenyan mobile numbers and may
optionally compare a National ID with Safaricom subscriber KYC records. A
successful phone-number validation and a successful National ID match are
separate outcomes.

| Code             | Outcome                                         | Darasa360 message                                                                              |
| ---------------- | ----------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `0`              | Success                                         | `Valid Kenyan mobile number (<carrier>).`                                                      |
| `0`              | Success with KYC match                          | `Valid <carrier> MSISDN and National ID matched Safaricom subscriber KYC.`                     |
| `MISMATCH`       | Mobile number valid, National ID does not match | `Valid <carrier> MSISDN, but National ID did not match Safaricom KYC records.`                 |
| `INVALID_MSISDN` | Invalid or malformed mobile number              | `INVALID_MSISDN: Enter a valid Kenyan mobile number (for example 0712345678 or 254712345678).` |
| `C2B00014`       | Invalid KYC details                             | Invalid KYC Details                                                                            |

`0` means the phone-number or KYC validation request was accepted in the
project flow. `MISMATCH` means the MSISDN is valid but the optional National ID
did not match; it is not a malformed-phone failure. `INVALID_MSISDN` is
Darasa360's local demo/input validation code, while provider-specific codes such
as `C2B00014` should be confirmed against the current Safaricom Daraja
documentation and enterprise API response for the configured environment.

For live use, restricted enterprise approval may be required for subscriber
KYC matching. The browser-only demo currently performs local validation:
provider-specific success and failure payloads must be replaced or mapped only
when a live Daraja Mobile Number Validation integration is enabled.

## Daraja HTTP error reference

The following provider error references can vary by Daraja product and
environment. The local API maps upstream non-success HTTP responses to `502`,
so these provider details may not be present in the client response. Use the
full Daraja response and Safaricom documentation when diagnosing an error.

| HTTP code | Error code/message                                                                         | Possible cause                                                                                                                          | Mitigation                                                                                                          |
| --------- | ------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `500`     | `500.003.1001` Internal Server Error                                                       | Provider server failure.                                                                                                                | Confirm the request follows the API documentation, the endpoint is correct, and your server is running as expected. |
| `500`     | `500.003.1001` URLs are already registered.                                                | A URL is already registered.                                                                                                            | To change it, request deletion of the existing URL, then register the new URL.                                      |
| `400`     | `400.003.01` Invalid Access Token                                                          | The access token is incorrect or expired.                                                                                               | Generate a new token and use it before it expires. If copying it manually, verify that it was copied correctly.     |
| `400`     | `400.003.02` Bad Request                                                                   | Required request data may be missing.                                                                                                   | Check the request setup and required fields against the API documentation.                                          |
| `500`     | `500.003.03` Error Occurred: Quota Violation                                               | Requests exceed the M-Pesa transactions-per-second limit.                                                                               | Send a reasonable number of test requests, preferably one at a time.                                                |
| `500`     | `500.003.02` Error Occurred: Spike Arrest Violation                                        | Repeated endpoint errors are causing a spike that may affect M-Pesa performance.                                                        | Ensure your server is running, responding as expected, and accessible over the internet.                            |
| `404`     | `404.003.01` Resource not found                                                            | The requested resource could not be found; it may become available later.                                                               | Verify that you are calling the correct M-Pesa API endpoint.                                                        |
| `404`     | `404.001.04` Invalid Authentication Header                                                 | The request may use the wrong HTTP method or misplaced headers. Daraja APIs use `POST`, except the Authorization API, which uses `GET`. | Use the documented method and place the authorization headers correctly.                                            |
| `400`     | `400.002.05` Invalid Request Payload                                                       | The request body is malformed or does not match the expected payload.                                                                   | Match the payload to the sample and API documentation, checking field names and typos.                              |
| `500`     | `500.003.1001` Duplicate notification info (SP ID and correlator included in the message). | URLs are registered on the Aggregator platform (formerly Broker), which uses VPN/MPLS, so they cannot also be registered on Daraja.     | Request deletion of the URLs from the Aggregator platform; after deletion, register them on Daraja.                 |
| `400`     | `400.008.02` Invalid grant type                                                            | The OAuth grant type does not match the endpoint requirements.                                                                          | Use the client-credentials grant for OAuth.                                                                         |
| `400`     | `400.008.01` Invalid authentication type                                                   | The authentication type does not match the endpoint requirements.                                                                       | Use the authentication type required by the Daraja endpoint.                                                        |

## Transaction Status API codes

These provider codes apply to Daraja Transaction Status responses. They are
distinct from this API's HTTP statuses and from callback result codes. Depending
on the upstream response, provider details may not be forwarded to the client.

### Errors

| Error                                               | Possible cause                                                                                                                          | Mitigation                                                                                                         |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `500.003.1001` Internal Server Error                | Provider server failure.                                                                                                                | Confirm your setup follows the API documentation, the endpoint is correct, and your server is running as expected. |
| `400.003.01` Invalid Access Token                   | The access token is incorrect or expired.                                                                                               | Generate a new token and use it before it expires. If copying it manually, verify that it was copied correctly.    |
| `400.003.02` Bad Request                            | Required request data may be missing.                                                                                                   | Check your setup and required fields against the API documentation.                                                |
| `500.003.03` Error Occurred: Quota Violation        | Requests exceed the M-Pesa transactions-per-second limit.                                                                               | Send a reasonable number of test requests, preferably one at a time.                                               |
| `500.003.02` Error Occurred: Spike Arrest Violation | Repeated endpoint errors are causing a spike that may affect M-Pesa performance.                                                        | Ensure your server is running, responding as expected, and accessible over the internet.                           |
| `404.003.01` Resource not found                     | The requested resource could not be found; it may become available later.                                                               | Verify that you are calling the correct M-Pesa API endpoint.                                                       |
| `404.001.04` Invalid Authentication Header          | The request may use the wrong HTTP method or misplaced headers. Daraja APIs use `POST`, except the Authorization API, which uses `GET`. | Use the documented method and place the authorization headers correctly.                                           |
| `400.002.05` Invalid Request Payload                | The request body is malformed or does not match the expected payload.                                                                   | Match the payload to the sample and API documentation, checking field names and typos.                             |

### Response codes

| Response code | Response description |
| ------------- | -------------------- |
| `0`           | Success              |

### Result codes

| Result code  | Result description           |
| ------------ | ---------------------------- |
| `0`          | Success                      |
| `SFC_IC0003` | The operator does not exist. |

## Account Balance API error codes

These are provider error codes for Daraja Account Balance responses. They are
not local HTTP statuses. `ApiResponse` and `ApiResult` identify the message type
in which Daraja reports the error; the exact response can vary by environment.

| Error code    | Description                                                     | Message type  | Details                                                                                                                                                                                                                                                                    |
| ------------- | --------------------------------------------------------------- | ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `15`          | Duplicate Detected                                              | `ApiResult`   | Requests with an originator conversation ID that has already been seen are rejected. This check is performed early by the transaction processor, along with message expiry. The duplicate rule may need reconsideration for multi-stage conversations or multiple callers. |
| `17`          | Internal Failure                                                | `ApiResult`   | A catch-all for failures not identified more specifically. It can occur in `ApiResponse` or `ApiResult`; the intent is to replace it with a more precise error.                                                                                                            |
| `18`          | Initiator Credential Check Failure                              | `ApiResult`   | The initiator password is wrong, or an encryption/decryption step failed. This is issued before a financial transaction is created.                                                                                                                                        |
| `19`          | Message Sequencing Failure                                      | `ApiResult`   | -                                                                                                                                                                                                                                                                          |
| `20`          | Unresolved Initiator                                            | `ApiResult`   | The initiator username in the request cannot be found.                                                                                                                                                                                                                     |
| `21`          | Initiator to Primary Party Permission Failure                   | `ApiResult`   | The initiator does not have permission to issue requests for the specified primary party, as configured for that initiator. This is determined before a financial transaction is issued.                                                                                   |
| `22`          | Initiator to Receiver Party Permission Failure                  | `ApiResult`   | The initiator can receive requests but is not currently active.                                                                                                                                                                                                            |
| `24`          | Missing mandatory fields                                        | `ApiResponse` | Required parameters depend on the operation. Missing parameter names are included in the result parameters field.                                                                                                                                                          |
| `25`          | InvalidRequestParameters                                        | `ApiResponse` | Supplied parameters failed validation or could not be converted to their expected types. Details are included in the result parameters.                                                                                                                                    |
| `26`          | Traffic blocking condition in place                             | `ApiResponse` | `SystemTooBusy`: a traffic blocking condition is in place.                                                                                                                                                                                                                 |
| `29`          | InvalidCommand                                                  | `ApiResponse` | The command in the request is not defined.                                                                                                                                                                                                                                 |
| `100000000`   | Request was cached, waiting for resending                       | `ApiResponse` | -                                                                                                                                                                                                                                                                          |
| `100000001`   | The system is overloaded                                        | `ApiResponse` | -                                                                                                                                                                                                                                                                          |
| `100000002`   | Throttling error                                                | `ApiResponse` | -                                                                                                                                                                                                                                                                          |
| `100000004`   | Internal Server Error                                           | `ApiResponse` | -                                                                                                                                                                                                                                                                          |
| `100000005`   | Invalid input value: `%1`                                       | `ApiResponse` | `%1` indicates the parameter's name.                                                                                                                                                                                                                                       |
| `100000007`   | Service status is abnormal                                      | `ApiResponse` | -                                                                                                                                                                                                                                                                          |
| `100000009`   | API status is abnormal                                          | `ApiResponse` | -                                                                                                                                                                                                                                                                          |
| `100000010`   | Insufficient permissions                                        | `ApiResponse` | -                                                                                                                                                                                                                                                                          |
| `100000011`   | Exceeded the request-rate limit                                 | `ApiResponse` | -                                                                                                                                                                                                                                                                          |
| `00.002.1001` | Service is currently under maintenance. Please try again later. | -             | -                                                                                                                                                                                                                                                                          |

The supplied reference labels codes `24` and `25` as `ApiResponse`, while their
details say the validation result is reported in `ApiResult`. Confirm the
message type against the current Daraja documentation for your environment.

## Retry and reconciliation guidance

1. For `400`, `401`, or `503`, correct the request or configuration before
   retrying.
2. The API does not currently return a local M-Pesa rate-limit `429`. If a
   deployment layer returns `429`, or Daraja quota errors surface as `502`,
   back off and send requests sequentially.
3. For `502`, timeouts, or an operation in `UNKNOWN`, do not create a new
   payment with a new idempotency key until the previous outcome is reconciled.
   For endpoints that require one, reuse the original key for an identical
   retry.
4. For `202`/`PENDING`, reconcile by operation type:
   - **STK Push:** wait for the STK callback or query with the returned
     `CheckoutRequestID` using `POST /stk-query` (send it as
     `checkoutRequestId`). Inspect the local transaction with
     `GET /transactions/:id` using `operationId`.
   - **B2C payout:** wait for `/callbacks/:token/b2c/result` or
     `/callbacks/:token/b2c/timeout`. Correlate the callback using the
     `ConversationID` or `OriginatorConversationID` returned in the Daraja
     acknowledgement; inspect stored state with `GET /transactions/:id`.
     There is no STK checkout ID or B2C query route in this API. If a
     transaction receipt is available, `POST /transaction-status` can query
     that receipt; it does not query a conversation ID.
   - **Reversal:** wait for `/callbacks/:token/reversal/result` or
     `/callbacks/:token/reversal/timeout`, correlating with the returned
     `ConversationID` or `OriginatorConversationID`. Inspect the operation
     using its `operationId`; this API does not expose a reversal-query route.
   - **Transaction-status and account-balance requests:** wait for their
     result or timeout callback, correlate with the returned conversation
     identifier(s), and inspect the operation using `operationId`. For
     transaction-status, `transactionId` in the request is the original
     provider transaction identifier being queried; the callback correlation
     identifiers belong to the newly submitted query operation.

Implementation references:
[`mpesa.routes.ts`](./src/modules/mpesa/mpesa.routes.ts),
[`mpesa.controller.ts`](./src/modules/mpesa/mpesa.controller.ts),
[`mpesa.schema.ts`](./src/modules/mpesa/mpesa.schema.ts),
[`mpesa.service.ts`](./src/modules/mpesa/mpesa.service.ts),
[`mpesa.daraja.ts`](./src/modules/mpesa/mpesa.daraja.ts), and
[`app.ts`](./src/app.ts).

For API payloads, endpoints, credentials, callbacks, and the latest provider
behavior, use the Safaricom Daraja implementation documentation:
<https://developer.safaricom.co.ke/apis>.
