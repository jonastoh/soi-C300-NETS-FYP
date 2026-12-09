# Hakim's Phase 1 handover

The Transactions page reads synthetic data from the existing Azure MySQL schema `soi-2026-0504-jonas`. Express and Vite bind to loopback for local development. The transaction and settlement APIs recognise merchant codes `DEMO-M001` and `DEMO-M002`, which were verified at IDs 1 and 2. The selected merchant ID scopes reads in this unauthenticated demo.

## Start the portal

Use Node.js 22.13 or later in the 22.x series, or a newer supported LTS. The checks used Node.js 22.15.0. Run the following PowerShell commands from the repository root.

```powershell
npm.cmd --prefix backend ci
npm.cmd --prefix frontend ci
npm.cmd --prefix backend run test:db
```

Keep the Azure DB configuration in the ignored `backend/.env` file or the backend process environment. The configuration reads `DB_HOST`, `DB_USER`, `DB_PASSWORD`, and optional `DB_PORT` (default 3306). If you set `DB_NAME`, use the schema named above. The MySQL driver verifies the TLS certificate and server identity. `test:db` checks the five existing tables and reports counts for the demo merchants with read-only SQL.

Start the backend and frontend in separate terminals.

```powershell
npm.cmd --prefix backend run dev
```

```powershell
npm.cmd --prefix frontend run dev
```

Open the Vite URL shown in the terminal and select **Transactions & Data**. Vite proxies relative `/api` requests to `http://127.0.0.1:5000`. Leave the backend on port 5000 for the default proxy.

```powershell
Invoke-RestMethod 'http://127.0.0.1:5000/api/health'
Invoke-RestMethod 'http://127.0.0.1:5000/api/transactions?merchantId=1&status=SUCCESS&page=1&pageSize=10'
Invoke-RestMethod 'http://127.0.0.1:5000/api/transactions/16?merchantId=2'
Invoke-RestMethod 'http://127.0.0.1:5000/api/settlements?merchantId=2'
```

## API contracts

`GET /api/health` checks Express and returns `{"status":"ok","message":"NETS Merchant Portal backend is running"}`. Use `test:db` for MySQL readiness.

### GET /api/transactions

| Parameter | Rules |
| --- | --- |
| `merchantId` | Required. Use a positive unsigned 32-bit integer. Demo IDs are 1 and 2. |
| `search` | Optional reference substring, up to 40 characters. Spaces at the ends are trimmed. SQL wildcard characters are matched literally. |
| `status` | Optional. `SUCCESS`, `FAILED`, `PENDING`, or `REFUNDED`. |
| `channel` | Optional. `NETS QR`, `NETS Click`, `eNETS`, `Cards`, or `SGQR`. |
| `startDate`, `endDate` | Optional inclusive calendar dates in `YYYY-MM-DD` format. Either may be supplied independently. When both are supplied, the start must be on or before the end. |
| `page` | Optional integer from 1 to 4,294,967,295. Defaults to 1. |
| `pageSize` | Optional integer from 1 to 100. Defaults to 10. |

The query sorts newest first by `transactionTime`, then by descending `transactionId`. The count and page are read in one query. `total` counts all matches within the selected demo merchant. A page past the end returns an empty array and the actual total. Zero matches returns `totalPages: 0`.

Example response from `/api/transactions?merchantId=1&search=M001-001`

```json
{
  "transactions": [
    {
      "transactionId": 1,
      "merchantId": 1,
      "settlementId": 1001,
      "transactionReference": "TXN-M001-001",
      "transactionTime": "2026-12-02 09:15:00",
      "paymentChannel": "NETS QR",
      "amount": "25.50",
      "status": "SUCCESS"
    }
  ],
  "pagination": { "page": 1, "pageSize": 10, "total": 1, "totalPages": 1 }
}
```

### GET /api/transactions/:transactionId

Requires `merchantId` and a positive unsigned 32-bit `transactionId`. The following response is from `/api/transactions/1?merchantId=1`.

```json
{
  "transaction": {
    "transactionId": 1,
    "merchantId": 1,
    "settlementId": 1001,
    "transactionReference": "TXN-M001-001",
    "transactionTime": "2026-12-02 09:15:00",
    "paymentChannel": "NETS QR",
    "amount": "25.50",
    "status": "SUCCESS",
    "settlement": {
      "settlementId": 1001,
      "merchantId": 1,
      "settlementReference": "SET-M001-001",
      "grossAmount": "148.60",
      "feesAmount": "2.10",
      "netAmount": "146.50",
      "status": "PAID",
      "expectedDate": "2026-12-03",
      "settledDate": "2026-12-03"
    }
  }
}
```

Both `settlementId` and `settlement` are null when there is no available same-merchant settlement. A missing or out-of-scope transaction returns HTTP 404.

### GET /api/settlements

Requires `merchantId`. Returns the merchant's settlements ordered by descending `expectedDate` and `settlementId`. The following response is from `/api/settlements?merchantId=2`.

```json
{
  "settlements": [
    {
      "settlementId": 1006,
      "merchantId": 2,
      "settlementReference": "SET-M002-001",
      "grossAmount": "350.00",
      "feesAmount": "4.00",
      "netAmount": "346.00",
      "status": "PAID",
      "expectedDate": "2026-12-05",
      "settledDate": "2026-12-05"
    }
  ]
}
```

Settlement status is `PAID`, `PENDING`, or `DELAYED`. An unsettled batch can have `settledDate: null`.

The APIs return MySQL `DECIMAL(12,2)` as two-decimal strings, `DATETIME` as wall-clock text, and `DATE` as calendar text. Interpret these values in the demo's business calendar. Use decimal arithmetic or integer cents for financial calculations.

Invalid, repeated, or unknown query parameters return HTTP 400 with an `{"error":"…"}` body. Lists return empty arrays for a valid merchant ID outside the demo scope. Failed database requests return HTTP 503 with a generic error.

## Synthetic CSV import

The sample covers all five payment channels. [Example CSV](../backend/scripts/examples/synthetic-transactions.csv)

Run the read-only preview first.

```powershell
npm.cmd --prefix backend run import:synthetic -- --dry-run scripts/examples/synthetic-transactions.csv
```

Preview shows the validated rows and checks reference uniqueness, the demo merchant, and optional settlement ownership using SELECT queries. The command requires an explicit mode and path. Writes default to disabled.

For a deliberate insert into an approved synthetic demo database, set the permission only for the apply command.

```powershell
$env:ALLOW_LOCAL_DEMO_WRITES = 'true'
try {
  npm.cmd --prefix backend run import:synthetic -- --apply scripts/examples/synthetic-transactions.csv
} finally {
  Remove-Item Env:ALLOW_LOCAL_DEMO_WRITES
}
```

- Required CSV columns are `merchant_id`, `transaction_reference`, `transaction_time`, `payment_channel`, `amount`, and `status`. The optional `settlement_reference` column may be blank. The parser supports UTF-8 with an optional BOM, LF or CRLF, and standard quoting for single-line fields. Each file may contain 1 to 1,000 data rows.
- References must begin with `TXN-DEMO-` and use uppercase letters, digits, or hyphens, with a total length of at most 40 characters. The importer accepts valid calendar times in `YYYY-MM-DD HH:mm:ss` and positive decimal amounts with up to ten whole digits and two fractional digits. Amounts are normalised to two decimals. Status and channel use the transaction API's allowed values.
- Supplied settlement references must match an existing settlement of that demo merchant. The importer checks duplicates within the file and against the database. The database's unique transaction reference constraint also prevents a duplicate if another import commits after validation.
- Apply validates the rows, inserts the batch in an InnoDB transaction, and commits once. A validation or insert error rolls back the batch. If the connection is lost during commit, check the outcome with a new dry run before retrying. Existing records and settlement amounts are preserved, even if an imported row links to a settlement.

The command consumes local synthetic CSV files. Keep the portal and its Vite proxy on the local development machine. The backend and importer refuse production mode.

## Database tables and next steps

| Table | Role in Phase 1 |
| --- | --- |
| `merchants` | Merchant ownership and demo-code allowlist. |
| `transactions` | Payment history and synthetic import target. `transaction_reference` is globally unique. |
| `settlements` | Settlement retrieval and optional transaction links. |
| `invoices` | Existing service-fee billing data for Daniel. |
| `notifications` | Existing notification data checked for readiness. |

- **Daniel** can add the shared Demo Merchant Selector and `GET /api/merchants`, using the same demo codes. Pass the selected ID as the `merchantId` prop of `<Transactions />`. The page defaults to 1 and resets filters, pagination, and details when the ID changes. Reuse the relative API client under `frontend/src/api/` for merchant and invoice requests. Service-fee invoices and payment totals are distinct data.
- **Brayden** can build merchant-scoped aggregates from `transactions` using the same status, channel, date and amount semantics. The seed's example gross-sales query sums `SUCCESS` rows.
- **Jonas** can use `GET /api/settlements?merchantId=…` and each transaction's `settlementId` to inspect batches. Keep settlement status distinct from payment status, and use exact amounts for matching.

The sample dates are in November and December 2026. The settlement endpoint returns the full demo merchant list. The Transactions page initially uses merchant 1 and exposes a prop for selection by later work. The browser preview requires the running Vite development proxy and Express server.

## Verification

- `npm.cmd --prefix backend test` passed all 18 offline checks. API tests use an in-memory fixture. Import tests use a database stub for dry-run, duplicate and ownership checks, write permission, batch commit, and rollback.
- `npm.cmd --prefix backend run test:db` passed against Azure. Merchant 1 had 17 transactions and six settlements. Merchant 2 had three transactions and one settlement. The check also counted two invoices and four notifications.
- `$env:TEST_LIVE_DB = 'true'; node --test backend/test/api.test.js` passed 10 read-only checks against Azure, including API health, filters, pagination, validation, dates, amounts, transaction details, merchant scoping, and settlement reads. The check that creates out-of-scope fixture rows ran only in the offline suite.
- The Azure CSV dry run validated five rows. The CLI rejected apply with demo writes disabled. Live apply, live commit and live rollback were intentionally untested to preserve shared school data.
- `npm.cmd --prefix frontend run lint` passed. The Vite build passed with a fresh temporary output directory after the sandbox rejected writes to the existing `frontend/dist` directory.
- Headless Chrome at mobile width passed navigation to all eight pages and verified the floating assistant, table scrolling, live history, pagination, filters, clearing, transaction and settlement details, invalid date feedback, and empty results.

## Files

- **Updated** `backend/config/db.js`, `backend/server.js`, `backend/test-db.js`, `backend/package.json`, `frontend/vite.config.js`, and `frontend/src/pages/Transactions.jsx`.
- **Added** `backend/routes/transactions.routes.js`, `backend/routes/settlements.routes.js`, `backend/services/transactions.service.js`, `backend/services/settlements.service.js`, and `backend/validation.js`.
- **Added** `backend/scripts/import-synthetic-transactions.js`, `backend/scripts/examples/synthetic-transactions.csv`, `backend/test/api.test.js`, and `backend/test/import.test.js`.
- **Added** `frontend/src/api/client.js`, `frontend/src/api/useApiQuery.js`, `frontend/src/pages/TransactionDetails.jsx`, `frontend/src/pages/transactionFormat.js`, and `frontend/src/pages/transactions.css`.
- **Added** this handover. Package dependencies and the SQL seed required no changes.
