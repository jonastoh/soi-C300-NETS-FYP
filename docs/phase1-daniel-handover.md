# Daniel’s Phase 1 handover

The portal uses `soi-2026-0504-jonas` for synthetic transactions, service-fee invoices, and merchant profiles. Settlement statements use the two proposed statement tables. **The statement schema and generated PDFs are project examples. Confirm actual NETS statement formatting through an authorised source before making any compatibility claims.**

## Start the portal

Use Node.js 22.13 or later in the 22.x series, or a newer supported LTS. Run from the repository root. Keep the existing backend Azure MySQL configuration in the backend environment or its ignored `.env` file. [Hakim’s database setup](phase1-hakim-handover.md#start-the-portal)

```powershell
npm.cmd --prefix backend ci
npm.cmd --prefix frontend ci
npm.cmd --prefix backend run test:db
```

Start these commands in separate terminals.

```powershell
npm.cmd --prefix backend run dev
npm.cmd --prefix frontend run dev
```

Open the Vite URL printed in the terminal. Vite forwards relative `/api` calls to Express on `127.0.0.1:5000`, preserving the browser's Host header so Express can check same-origin profile writes.

## API contracts

| Method and path | Query | Successful response |
| --- | --- | --- |
| `GET /api/invoices` | `merchantId` | `{ "invoices": [invoice, …] }` |
| `GET /api/invoices/:invoiceId` | `merchantId` | `{ "invoice": invoice }` |
| `GET /api/invoices/:invoiceId/download` | `merchantId` | `application/pdf` attachment |
| `GET /api/statements` | `merchantId` | `{ "statements": [headerWithEntryCount, …] }` |
| `GET /api/statements/:statementId` | `merchantId` | `{ "statement": headerWithEntries }` |
| `GET /api/statements/:statementId/download` | `merchantId` | `application/pdf` attachment |
| `GET /api/merchants` | None | `{ "merchants": [merchant, …] }` |
| `GET /api/merchants/:merchantId` | None | `{ "merchant": merchant, "profileWritesEnabled": boolean }` |
| `PUT /api/merchants/:merchantId` | None | Same shape as the merchant detail response |

IDs accept integers from 1 to 4,294,967,295. The demo scope is `DEMO-M001` and `DEMO-M002`, currently IDs 1 and 2. List queries return an empty array if there are no scoped records. Missing or cross-merchant detail and download requests return HTTP 404. Invalid input returns HTTP 400 with an `error` string. The statement endpoints return HTTP 503 with `code: "STATEMENT_SETUP_REQUIRED"` when the proposed tables are absent. The Reports page displays a setup message and keeps invoices available.

### Invoices

The list sorts by descending issue date and invoice ID. Invoice amounts are monthly service fees. The following example shows invoice 1 for merchant 1.

```json
{
  "invoice": {
    "invoiceId": 1,
    "merchantId": 1,
    "invoiceNumber": "INV-DEMO-2026-11-M001",
    "invoiceType": "MONTHLY_SERVICE_FEES",
    "periodStart": "2026-11-01",
    "periodEnd": "2026-11-30",
    "issueDate": "2026-12-03",
    "dueDate": "2026-12-17",
    "amountDue": "16.80",
    "status": "ISSUED"
  }
}
```

### Settlement statements

The list supplies `statementId`, `statementReference`, `merchantId`, `periodStart`, `periodEnd`, `issueDate`, and numeric `entryCount`. It sorts by descending period end and statement ID. The detail supplies the same header fields with `entries` in place of `entryCount`. Entry IDs and statement IDs are assigned when the SQL inserts the fixtures. The following example uses the proposed Demo Boutique fixture.

```json
{
  "statement": {
    "statementId": 2,
    "statementReference": "STM-DEMO-M002-2026-12-A",
    "merchantId": 2,
    "periodStart": "2026-12-01",
    "periodEnd": "2026-12-05",
    "issueDate": "2026-12-06",
    "entries": [
      {
        "entryId": 3,
        "settlementReference": "SET-M002-001",
        "reportedGrossAmount": "350.00",
        "reportedFeesAmount": "4.00",
        "reportedNetAmount": "346.00",
        "reportedSettlementDate": "2026-12-05",
        "fixtureNote": null
      }
    ]
  }
}
```

Dates are stored date strings, and amounts are exact two-decimal strings. `reportedSettlementDate` and `fixtureNote` may be null. A statement can have an empty `entries` array. The response below indicates that the statement tables are missing.

```json
{
  "error": "Settlement statements require migration 001_settlement_statements.sql.",
  "code": "STATEMENT_SETUP_REQUIRED"
}
```

The migration creates a header with a unique reference, a merchant foreign key, reporting period and issue date. Each entry belongs to a header and records its own settlement reference, reported amounts, optional settlement date and optional synthetic fixture note. The statement reference and each statement's settlement references are unique. Settlement references can be unmatched because the entry table has no foreign key to `settlements`. The migration provides two headers, two matching entries, and one explicitly labelled mismatch, with read-only verification queries. Azure still needs the manual setup. [Manual migration steps](settlement-statements-migration.md)

### Merchants and demo-write mode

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

A profile PUT requires `Content-Type: application/json` and exactly these two fields. Values are trimmed and must contain 1–120 and 1–70 characters respectively. Merchant IDs and codes are read-only.

```json
{
  "merchant_name": "Demo Kopitiam",
  "business_type": "Food & Beverage"
}
```

Profile editing requires both `NODE_ENV=development` and `ALLOW_LOCAL_DEMO_WRITES=true` in the backend process. Express checks the loopback connection and local Host, and requires the Origin to match Host when the request includes Origin. Disabled writes return HTTP 403 with `code: "DEMO_WRITES_DISABLED"`. The same explicit write flag is used by Hakim’s CSV importer.

For a safe manual save test, first stop the normal backend. Start a separate in-memory fixture backend in one PowerShell terminal.

```powershell
$env:NODE_ENV = 'development'
$env:ALLOW_LOCAL_DEMO_WRITES = 'true'
try {
  node --input-type=module -e "import { createApp } from './backend/server.js'; import { portalFixture } from './backend/test/portalFixture.js'; createApp(portalFixture()).listen(5000, '127.0.0.1')"
} finally {
  Remove-Item Env:ALLOW_LOCAL_DEMO_WRITES
}
```

With Vite running, open **Merchant Settings**, edit the two fields, save, and check the success message and selector label. Switch merchants and back to confirm that the change belongs to the edited profile. Cancel discards the draft. The fixture data resets when its process exits.

### PDF downloads

PDFKit 0.21.0 generates the documents in the backend from the authorised database record. The invoice PDF is labelled **SYNTHETIC DEMO INVOICE** and includes the stored billing fields. The statement PDF is labelled **SYNTHETIC DEMO SETTLEMENT STATEMENT** and includes the stored header and each reported entry. Downloads use numeric IDs in the filenames. The documents use stored amounts and dates, so distinct invoice and statement values remain distinct in the output. [PDFKit documentation](https://pdfkit.org/docs/getting_started.html)

## Shared merchant selector

The header loads the two profiles from `GET /api/merchants` and defaults to merchant 1 when present. The choice persists across portal navigation until the page reloads. Transactions, Invoices & Reports, and Merchant Settings receive the shared ID and remount on a change. Pending reads are cancelled and the old merchant’s rows are cleared. Settings updates the selector label after a confirmed save. The selector chooses the dataset for this local synthetic demo.

## Verification

```powershell
npm.cmd --prefix backend test
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend run build
```

Set `TEST_LIVE_DB` in the terminal to repeat the read-only Azure checks.

```powershell
$env:TEST_LIVE_DB = 'true'
try {
  node --test backend/test/api.test.js backend/test/merchant-reports.test.js
} finally {
  Remove-Item Env:TEST_LIVE_DB
}
```

- **Offline** 27 backend tests passed, including Hakim’s regression suite, both statement states, invoice and statement PDF content, profile validation, the write gate, and a permitted profile save in memory.
- **Azure** 15 read-only checks passed. They covered transaction and settlement regression, invoices for both merchants, invoice PDF content, merchant profiles, and the setup-required response. Five fixture-only or unavailable checks were skipped on Azure. The statement migration, post-install Azure statement listing/details/PDF, and live profile writes remain unverified.
- **Browser** Chrome at mobile width verified the selector loading and retry states, merchant switching across all three pages, invoice and statement detail views and downloads, profile validation/cancel/save on the in-memory backend, all eight routes, and the floating assistant. The Azure browser run verified actual invoices, statement setup feedback, a read-only profile, and transactions for the selected merchant.
- **Build** Frontend lint and the Vite production build passed. The build used a fresh temporary output directory.

## Files and next work

- **Backend** Updated `server.js`, `validation.js`, `package.json`, and `package-lock.json`. Added matching route and service files for invoices, statements, and merchants, plus `services/merchant-documents.js` and the two test files under `backend/test/`.
- **Frontend** Updated `src/App.jsx`, `src/components/layout/Header.jsx`, `src/api/client.js`, `src/api/useApiQuery.js`, `src/pages/Reports.jsx`, `src/pages/Settings.jsx`, and `vite.config.js`. Added the shared selector under `src/merchant/` and `src/pages/merchant-records.css`.
- **Database and docs** Added `database/migrations/001_settlement_statements.sql`, the manual migration instructions, and this handover. The existing seed and Hakim’s handover were preserved.
- **Brayden** can consume `useDemoMerchant()` from `frontend/src/merchant/demoMerchantContext.js`, or use the same `MerchantPage` route wrapper for a merchant-scoped page. Base sales on payment records and their statuses. Use invoice amounts only for billing metrics.
- **Jonas** can compare independent statement values from `GET /api/statements/:statementId` with same-merchant batches from `GET /api/settlements` by `settlementReference`. The supplied fixture intentionally differs on fees and net for `SET-M001-002`. Preserve unmatched references and exact monetary strings.
