# NETS Merchant Portal Enhanced — Phase 1 handover

Phase 1 provides a local synthetic-data portal backed by Azure MySQL schema `soi-2026-0504-jonas`. The final check found both proposed statement tables absent in Azure. Statement viewing and statement PDF generation passed against an isolated in-memory fixture. Their Azure acceptance checks remain blocked until the reviewed migration is applied manually.

## 1. Member deliverables

| Owner | Delivered and reviewed |
| --- | --- |
| Hakim | Azure MySQL connection and separate readiness check, paginated Transactions page with search and filters, transaction details with same-merchant settlement, read-only settlement list, and controlled synthetic CSV importer. [Hakim’s handover](phase1-hakim-handover.md) |
| Daniel | Invoice history, detail and synthetic PDF downloads, statement list, detail and synthetic PDF routes, additive statement migration, merchant profiles and local demo write gate, shared merchant selector across Transactions, Reports, and Settings. [Daniel’s handover](phase1-daniel-handover.md) |
| Brayden | Analytics data requirements, exact financial and time definitions, source verification, proposed API contracts and future reporting/AI handoff. [Brayden’s handover](phase1-brayden-handover.md) · [Analytics contract](contracts/analytics-api.md) |
| Jonas | Reconciliation data and API proposal, phase-specific matching and alert scenarios, read-only HTTP smoke script, integrated verification and this handover. [Reconciliation contract](contracts/reconciliation-data.md) · [Smoke script](../backend/scripts/phase1-smoke-test.js) |

The portal retains eight pages at `/`, `/analytics`, `/reconciliation`, `/transactions`, `/reports`, `/alerts`, `/settings`, and `/support`. The existing layout, mobile navigation and floating assistant indicator were checked in Chrome.

## 2. Implemented HTTP APIs

| Endpoint | Inputs | Success response |
| --- | --- | --- |
| `GET /api/health` | None | `{ status, message }`. Express health only. |
| `GET /api/transactions` | Required `merchantId`. Optional `search`, `status`, `channel`, inclusive `startDate` and `endDate`, `page` and `pageSize`. | `{ transactions, pagination }`, newest first. Defaults to page 1 and size 10. Maximum size 100. |
| `GET /api/transactions/:transactionId` | Path ID and required `merchantId`. | `{ transaction }` with nullable nested `settlement`. |
| `GET /api/settlements` | Required `merchantId`. | `{ settlements }`, all selected demo merchant batches ordered by expected date and ID descending. |
| `GET /api/invoices` | Required `merchantId`. | `{ invoices }`. |
| `GET /api/invoices/:invoiceId` | Path ID and required `merchantId`. | `{ invoice }`. |
| `GET /api/invoices/:invoiceId/download` | Path ID and required `merchantId`. | PDF attachment labelled **SYNTHETIC DEMO INVOICE**. |
| `GET /api/statements` | Required `merchantId`. | `{ statements }` with reporting periods, issue dates and entry counts when tables are installed. |
| `GET /api/statements/:statementId` | Path ID and required `merchantId`. | `{ statement }` with independently stored `entries` when tables are installed. |
| `GET /api/statements/:statementId/download` | Path ID and required `merchantId`. | PDF attachment labelled **SYNTHETIC DEMO SETTLEMENT STATEMENT** when tables are installed. |
| `GET /api/merchants` | None. | `{ merchants }` with the two demo profiles. |
| `GET /api/merchants/:merchantId` | Path ID. | `{ merchant, profileWritesEnabled }`. |
| `PUT /api/merchants/:merchantId` | Path ID, JSON fields `merchant_name` and `business_type`, local demo write mode. | `{ merchant, profileWritesEnabled: true }`. |

IDs are positive unsigned 32-bit integers. Current demo codes are `DEMO-M001` and `DEMO-M002` at IDs 1 and 2. The profile PUT requires `NODE_ENV=development`, `ALLOW_LOCAL_DEMO_WRITES=true`, loopback and a local Host. When supplied, the Origin must match the Host. The invoice and statement endpoints generate PDFs from stored fields. Dashboard analytics, reconciliation, notification feed, AI, and authentication API routes are future work.

Transaction reference search takes up to 40 characters. Date filters use `YYYY-MM-DD`. Allowed payment statuses are `SUCCESS`, `FAILED`, `PENDING`, and `REFUNDED`. Allowed channels are `NETS QR`, `NETS Click`, `eNETS`, `Cards`, and `SGQR`. Profile updates require both supported fields and trim values before validation. The merchant name allows 1–120 characters and the business type allows 1–70.

### Response examples

Health responds independently of MySQL.

```json
{
  "status": "ok",
  "message": "NETS Merchant Portal backend is running"
}
```

A transaction search for `M001-001` under merchant 1 yields the following seed record. Its detail route wraps the same record in `transaction` and adds nested `settlement` when a same-merchant batch is available.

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

The settlement list for merchant 2 uses the batch record shape also used in transaction detail.

```json
{
  "settlements": [
    {
      "settlementId": 1006, "merchantId": 2, "settlementReference": "SET-M002-001",
      "grossAmount": "350.00", "feesAmount": "4.00", "netAmount": "346.00",
      "status": "PAID", "expectedDate": "2026-12-05", "settledDate": "2026-12-05"
    }
  ]
}
```

The merchant 1 invoice detail shows a service-fee bill with its own billing dates.

```json
{
  "invoice": {
    "invoiceId": 1, "merchantId": 1, "invoiceNumber": "INV-DEMO-2026-11-M001",
    "invoiceType": "MONTHLY_SERVICE_FEES", "periodStart": "2026-11-01", "periodEnd": "2026-11-30",
    "issueDate": "2026-12-03", "dueDate": "2026-12-17", "amountDue": "16.80", "status": "ISSUED"
  }
}
```

The profile returns the four merchant attributes and write capability. The following example shows writes disabled.

```json
{
  "merchant": {
    "merchantId": 1,
    "merchantCode": "DEMO-M001",
    "merchantName": "Demo Kopitiam",
    "businessType": "Food & Beverage"
  },
  "profileWritesEnabled": false
}
```

The following statement detail is illustrative using the merchant 2 fixture. Azure assigns statement and entry IDs when the migration is applied.

```json
{
  "statement": {
    "statementId": 2, "merchantId": 2, "statementReference": "STM-DEMO-M002-2026-12-A",
    "periodStart": "2026-12-01", "periodEnd": "2026-12-05", "issueDate": "2026-12-06",
    "entries": [
      {
        "entryId": 3, "settlementReference": "SET-M002-001",
        "reportedGrossAmount": "350.00", "reportedFeesAmount": "4.00", "reportedNetAmount": "346.00",
        "reportedSettlementDate": "2026-12-05", "fixtureNote": null
      }
    ]
  }
}
```

Invalid inputs return HTTP 400 with an `error` string. Details for a missing or other-merchant record return HTTP 404. The disabled profile gate returns HTTP 403 with `DEMO_WRITES_DISABLED`. A missing statement table returns HTTP 503 with the following structured error.

```json
{
  "error": "Settlement statements require migration 001_settlement_statements.sql.",
  "code": "STATEMENT_SETUP_REQUIRED"
}
```

Other unavailable database reads use a generic HTTP 503 message. Financial amounts are two-decimal strings. The dates are actual stored dates, and `transactionTime` is wall-clock text without a time-zone suffix.

## 3. Database and manual statement setup

| Table | Records and ownership |
| --- | --- |
| `merchants` | Demo profiles and unique merchant codes. |
| `transactions` | Individual payments. A merchant foreign key scopes each row. A nullable settlement foreign key links it to a batch. Compare both merchant and settlement IDs for a valid relationship. |
| `settlements` | Merchant-owned batches with gross, fees, net, status and expected/settled dates. |
| `invoices` | Merchant-owned monthly service-fee bills and billing dates. |
| `notifications` | Merchant-owned seeded notice content, severity, category, read state and creation time. |
| Proposed `settlement_statements` | Merchant-owned statement header with reference, reporting period and issue date. |
| Proposed `settlement_statement_entries` | Entry belongs to a header. The logical settlement reference can be unmatched. Reported amounts are stored independently of the batch. |

Azure reported two demo merchants, 20 transactions, seven settlements, two invoices, and four notifications. The proposed migration adds two statement tables and three synthetic entries. The table design serves this project’s demo. Confirm requirements separately before making claims about NETS statement formatting.

1. Review `database/migrations/001_settlement_statements.sql` and obtain the school’s approval. Use the approved MySQL client with TLS verification and the existing connection. Select `soi-2026-0504-jonas`.
2. Run the read-only preflight in the manual guide. Verify the database name, `DEMO-M001` and `DEMO-M002`, and the seeded settlement references.
3. Execute the reviewed script in that connection. It creates both tables if needed and adds fixtures with unique keys. Use the final two `SELECT` queries to verify one statement per demo merchant, two entries for Demo Kopitiam and one for Demo Boutique. The `SET-M001-002` entry intentionally differs in fees and net.
4. Run the smoke script again, then open **Invoices & Reports**, switch merchant, open a statement and download its synthetic PDF.

[Migration SQL and verification queries](../database/migrations/001_settlement_statements.sql) · [Detailed manual instructions](settlement-statements-migration.md)

The following read-only query checks installation independently of Express. It returned zero rows in the final Azure verification.

```sql
SELECT TABLE_NAME
FROM INFORMATION_SCHEMA.TABLES
WHERE TABLE_SCHEMA = 'soi-2026-0504-jonas'
  AND TABLE_NAME IN ('settlement_statements', 'settlement_statement_entries')
ORDER BY TABLE_NAME;
```

Until manual installation, merchant, transaction, settlement, and invoice APIs still work, and Reports shows the statement setup message. Later schema decisions include a merchant-scoped pseudonymous customer token, linked refund events for historical adjustments, and durable alert deduplication/subject references. Reconciliation run history, alert preferences, and detailed logs are additional team features for agreement.

## 4. Run and test in PowerShell

Run from the repository root. Node.js 22.15.0 was used for the checks. Keep the existing Azure connection settings in the ignored backend environment file or process environment. Express listens on loopback and Vite proxies `/api` to `127.0.0.1:5000`.

Install dependencies if needed and verify MySQL with the separate read check.

```powershell
npm.cmd --prefix backend ci
npm.cmd --prefix frontend ci
npm.cmd --prefix backend run test:db
```

Start the backend in one terminal with writes disabled.

```powershell
$env:PORT = '5000'
$env:NODE_ENV = 'development'
$env:ALLOW_LOCAL_DEMO_WRITES = 'false'
npm.cmd --prefix backend run dev
```

Start Vite in another terminal and open its printed URL.

```powershell
npm.cmd --prefix frontend run dev
```

Run verification in a third terminal while Express is running.

```powershell
node backend/scripts/phase1-smoke-test.js http://127.0.0.1:5000
npm.cmd --prefix backend test
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend run build
```

The smoke script accepts only an HTTP loopback origin. The single profile PUT probe is bodyless with a non-JSON content type, so it cannot update a profile even if the write flag is enabled. Data source or backend outages are marked blocked and cause a nonzero exit. The expected setup-required statement branch is reported separately and allows the remaining checks to complete with exit 0. The smoke test checks response types and PDF signatures. Backend tests verify the PDF text labels.

Set `TEST_LIVE_DB` in the terminal to rerun the two Azure integration test suites in read-only mode.

```powershell
$env:TEST_LIVE_DB = 'true'
try {
  node --test backend/test/api.test.js backend/test/merchant-reports.test.js
} finally {
  Remove-Item Env:TEST_LIVE_DB
}
```

The verified build used a fresh temporary output directory.

```powershell
$phase1BuildDir = Join-Path $env:TEMP ('nets-phase1-build-' + [guid]::NewGuid().ToString('N'))
npm.cmd --prefix frontend run build -- --outDir $phase1BuildDir --emptyOutDir=false
```

## 5. Controlled synthetic CSV import

Preview checks the file and database references using reads only.

```powershell
npm.cmd --prefix backend run import:synthetic -- --dry-run scripts/examples/synthetic-transactions.csv
```

**Apply inserts records into the configured database, which is the shared school database in the current Azure setup. Get school approval before using apply.** After a successful dry run and approval, use the explicit mode and write flag in a separate local terminal.

```powershell
$env:ALLOW_LOCAL_DEMO_WRITES = 'true'
try {
  npm.cmd --prefix backend run import:synthetic -- --apply scripts/examples/synthetic-transactions.csv
} finally {
  Remove-Item Env:ALLOW_LOCAL_DEMO_WRITES
}
```

The importer allows only the synthetic merchant scope and validates channel, status, amount, date, references, and duplicates. Apply is atomic and rolls back on a validation or insert failure. If the connection is lost during commit, verify the referenced transactions with another dry run before retrying. The final verification used dry run only. [Sample CSV](../backend/scripts/examples/synthetic-transactions.csv) · [Importer details](phase1-hakim-handover.md#synthetic-csv-import)

## 6. Handoff to later phases

- **Brayden’s Dashboard** can use current merchant-scoped transactions, settlements, invoice context, and the shared selector. Implement server-side analytics from the sales, time, channel, comparison and peak definitions. Repeat-customer insights require Phase 2 agreement on a synthetic customer token and visit semantics. [Analytics contract](contracts/analytics-api.md)
- **Hakim’s Reporting** can use the future analytics responses for merchant-friendly figures and accounting PDF/Excel reports, and use current invoice records for billing context. The notification centre will need scoped records plus agreed alert subject, deduplication and lifecycle fields. [Analytics reporting handoff](contracts/analytics-api.md#9-handoff-to-hakim-for-summaries-reports-and-notifications)
- **Jonas’s Reconciliation** can use same-merchant payment/batch links and batch references, then compare independent statement entries after migration. The contract defines gross and net checks, exception codes, time references, fixture gaps and alert deduplication. [Reconciliation contract](contracts/reconciliation-data.md)
- **AI development** can retrieve validated, merchant-scoped API results with amount, currency, actual date range and status. Later financial questions about revenue and peaks depend on the proposed analytics endpoints. Settlement status can use the existing scoped batch records. Missing or ambiguous inputs need clear feedback. Use source values when forming answers.
- **Authentication** requires server-side identity and merchant-access enforcement on all data, downloads and writes in Phase 4. The current selector chooses synthetic data within a local unauthenticated demo.

## 7. Known limits

Overview, Analytics and Reconciliation are still placeholders. The floating assistant is a visual indicator. Full accounting PDF/Excel reporting, AI interactions, authentication, real NETS payment-network integration and automatic alerts are future work. Keep the current unauthenticated APIs and development proxy local and use synthetic data only. The statement migration remains a manual step, and customer insights remain blocked by missing stable synthetic identifiers.

## 8. Final verification

| Check | Status | Evidence |
| --- | --- | --- |
| Backend startup and Express health | PASS | Normal server started on `127.0.0.1:5000`. Health returned HTTP 200. |
| Azure connection and data | PASS | Dedicated read check reported merchant 1 with 17 transactions, six settlements, one invoice and three notices. Merchant 2 had three transactions, one settlement, one invoice and one notice. All seven batches balanced against linked successful gross and recorded gross minus fees. |
| Live HTTP smoke | PASS with one blocked check | 13 passed, 0 failed, 1 blocked, exit 0. The blocked check was installed statement details and PDF. Statement list, detail and download each returned expected setup-required errors. |
| Isolated installed-statement smoke | PASS | 14 passed, 0 failed, 0 blocked, exit 0. Statement details and PDF attachment passed for both fixture merchants. |
| Smoke safety and outage handling | PASS | Enabled-write mode produced 13 passed, 0 failed, 1 blocked, exit 1, without opening a write connection. An unavailable backend produced 0 passed, 0 failed, 14 blocked, exit 1. |
| Offline backend suite | PASS | 27 passed, 0 failed, 0 skipped. Includes profile validation and allowed writes in memory, import guard and rollback, and both demo PDF labels. |
| Optional Azure API suites | PASS with skips | 15 passed, 0 failed, 5 skipped. Two need installed statement tables. Three exercise fixture-only merchant or write cases. |
| Chrome mobile and API integration | PASS | All eight routes, sidebar, floating indicator, selector loading/retry and switching, live transaction list, search, filters, details, pagination and empty/error states. Fixture mode covered invoice/statement details and downloads and profile save/cancel/validation. Azure mode confirmed actual invoices, statement setup feedback and real read-only profiles. An injected database failure returned only the generic public error. |
| Frontend lint and production build | PASS | ESLint exit 0. Vite transformed 47 modules and built into a fresh temporary directory. |
| Secret exposure checks | PASS | Checked existing Git refs for tracked environment files and configured password marker, and scanned frontend source and production bundle for backend credential markers. Checked browser-visible error payloads. No credential values were printed. |
| CSV preview | PASS | Five rows validated across the agreed channels. Offline tests cover permission checks, duplicates and rollback. |
| Live statement reads/downloads after migration | BLOCKED | Neither statement table was present. The migration remains manual. |
| Live profile edits and CSV apply | NOT RUN | Controlled write behaviour was checked in fixtures. Shared Azure records were read only. |

## 9. Phase 1 acceptance checklist

| Required item | Status | Basis |
| --- | --- | --- |
| Portal layout and all eight routes | PASS | Mobile Chrome navigation, floating assistant and layout smoke. |
| Backend reads actual synthetic MySQL records | PASS | Independent connection check and live API reads. |
| Transaction retrieval | PASS | Rows from both demo merchants. |
| Transaction filters | PASS | Reference, status, channel and dates checked in API and Chrome. |
| Transaction details | PASS | Same-merchant transaction and linked batch verified. |
| Pagination | PASS | API page metadata and Chrome 10/7 page split verified. |
| Both demo merchants | PASS | Selected data changed across Transactions, Reports and Settings. |
| Settlement retrieval | PASS | Both merchants’ batch records, financial strings and dates verified. |
| Invoice viewing | PASS | Invoice lists/details in API and Reports browser flow. |
| Synthetic invoice PDFs | PASS | Azure-backed PDF and label tests, plus Chrome download. |
| Statement viewing with migration installed | BLOCKED | Isolated fixture passed. Azure has neither statement table. |
| Synthetic statement PDFs with migration installed | BLOCKED | PDF label and browser download passed in isolated fixture. Azure path awaits manual setup. |
| Missing statement tables give correct error | PASS | Live list, detail and download returned HTTP 503 `STATEMENT_SETUP_REQUIRED`. |
| Merchant profiles displayed correctly | PASS | Verified supported fields and read-only state backed by Azure. |
| Profile editing restricted to local demo mode | PASS | Live disabled gate, local fixture save and offline origin/Host checks. |
| Synthetic CSV import controlled and documented | PASS | Live dry run and offline guard/validation/rollback tests. |
| Analytics contract | PASS | Linked and reviewed with the existing schema and APIs. |
| Reconciliation contract | PASS | Matching, dates, exception fixtures, proposed APIs and alert rules documented. |
| Phase 1 handover | PASS | Consolidated here with owner handoffs, setup and test evidence. |
| Frontend lint/build results recorded | PASS | Both commands passed. |
| No secrets committed or exposed | PASS | Scoped checks of Git history, browser source, built assets and error responses found no exposed credential markers. |

On **10 Dec 2026 (Singapore)**, 19 acceptance checks passed, 0 failed, and 2 were blocked. Apply the reviewed statement migration manually and rerun its two Azure acceptance checks before closing Phase 1 integration.
