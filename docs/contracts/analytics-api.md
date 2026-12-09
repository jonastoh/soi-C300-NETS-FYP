# Dashboard and Business Analytics API contract

**Phase 1 design. All routes under `/api/analytics` are PROPOSED — NOT IMPLEMENTED.** The current Overview and Analytics pages display placeholders. The definitions below use the supplied NETS project brief, the Phase 1 handovers, and the checked-in synthetic schema. The proposed accounting labels and response formats describe this FYP prototype.

## 1. Data sources and dependencies

| Data | Database fields | Existing API and availability |
| --- | --- | --- |
| Demo merchant scope | `merchants.merchant_id`, `merchant_code`, `merchant_name`, `business_type` | `GET /api/merchants` returns `{ merchants: [...] }`. `GET /api/merchants/:merchantId` returns `{ merchant, profileWritesEnabled }`. The profiles expose `merchantId`, `merchantCode`, `merchantName`, and `businessType`. The existing selector supplies the demo merchant ID. |
| Transaction identity and amounts | `transactions.transaction_id`, `transaction_reference`, `merchant_id`, `amount`, `status` | `GET /api/transactions?merchantId=…` returns `{ transactions, pagination }`, including `transactionId`, `transactionReference`, `merchantId`, `amount`, and `status`. Pagination metadata is `page`, `pageSize`, `total`, and `totalPages`. |
| Transaction time and channel | `transactions.transaction_time`, `payment_channel`, nullable `settlement_id` | Transaction rows expose `transactionTime` as `YYYY-MM-DD HH:mm:ss`, `paymentChannel`, and nullable `settlementId`. The current list supports channel, status, and inclusive `startDate` and `endDate` filters. `GET /api/transactions/:transactionId?merchantId=…` returns `{ transaction }` with a nullable same-merchant `settlement`. |
| Settlement batches | `settlements.settlement_id`, `merchant_id`, `settlement_reference`, `expected_date`, `settled_date`, `gross_amount`, `fees_amount`, `net_amount`, `status` | `GET /api/settlements?merchantId=…` returns `{ settlements: [...] }` with `settlementId`, `merchantId`, `settlementReference`, `expectedDate`, nullable `settledDate`, `grossAmount`, `feesAmount`, `netAmount`, and `status`. This is a merchant-wide batch listing. |
| Monthly service-fee invoices | `invoices.invoice_id`, `merchant_id`, `invoice_number`, `invoice_type`, `period_start`, `period_end`, `issue_date`, `due_date`, `amount_due`, `status` | `GET /api/invoices?merchantId=…` returns `{ invoices: [...] }`. `GET /api/invoices/:invoiceId?merchantId=…` returns `{ invoice }`, including `invoiceId`, `merchantId`, `invoiceNumber`, `invoiceType`, `periodStart`, `periodEnd`, `issueDate`, `dueDate`, `amountDue`, and `status`. Daniel’s existing download route serves synthetic invoice PDFs. |
| Independent settlement statements | Proposed `settlement_statements` and `settlement_statement_entries` record independent reported amounts, references, and dates. | The statement list, detail and PDF routes are registered. The live list returned HTTP 503 `STATEMENT_SETUP_REQUIRED` during this check. The dashboard design relies on the existing `settlements` table for payout information. |
| Notification records | `notifications.notification_id`, `merchant_id`, `category`, `title`, `message`, `severity`, `is_read`, `created_at` | The checked-in seed has examples. A notification feed API and structured links to analytics records are pending. |
| Stable customer identity and refund events | The transaction schema contains no customer identifier, refund amount, refund timestamp, or link from a refund to its original payment. | Repeat-customer and reliable refund-adjusted revenue require Phase 2 data design. |

Aggregate from merchant-scoped database rows in the future backend. The current transaction API returns at most 100 rows per page. Its list counts and filters are for transaction history, so a single page, a filtered subset, or a browser list cannot supply authoritative dashboard totals. Aggregate transactions, settlements, and invoices independently before combining their results to avoid counting the same amount once per joined row.

[SQL seed](../../database/nets_merchant_portal_seed.sql) · [Transaction foundation](../phase1-hakim-handover.md) · [Merchant, invoice and statement foundation](../phase1-daniel-handover.md) · [Proposed statement migration](../../database/migrations/001_settlement_statements.sql)

## 2. Sales and revenue definitions

Treat `SUCCESS`, `FAILED`, `PENDING`, and `REFUNDED` as distinct values of the current transaction status. Apply the same merchant and time window to every count.

| Metric | Definition |
| --- | --- |
| Successful transaction revenue | Sum `amount` for rows with `status = 'SUCCESS'`. Display as **Successful sales (SGD)**. This is the gross recorded payment amount for successful rows. |
| Successful transaction count | Count `SUCCESS` rows once each by `transaction_id`. A zero-amount success contributes one record and SGD 0.00 revenue. |
| All transaction records | Count every row in the window, independent of status. This equals the sum of the four status counts for the current schema. |
| Failed transaction count | Count `FAILED` rows. They contribute zero to completed sales. |
| Pending transaction count | Count `PENDING` rows. They contribute zero to completed sales until their recorded status is `SUCCESS`. |
| Refunded transaction count | Count `REFUNDED` rows. They contribute zero to successful sales and are excluded from its average. |
| Average successful transaction amount | Divide successful revenue by successful transaction count. Return `null` if the count is zero. |

The status column is a snapshot. A move from `SUCCESS` to `REFUNDED` can change the result for a previously reported window. The schema cannot date refunds, distinguish partial and full refunds, link reversals to original payments, or reconstruct status as of a past date. Keep refund count available and withhold refund-adjusted net revenue, refund amounts, and booked revenue until the required event or ledger data exists.

Store and sum money using MySQL `DECIMAL` or integer cents. The proposed API returns SGD amounts as signed decimal strings with exactly two decimal places. Compute rates, averages, and differences from unrounded values and round once at the response boundary, half away from zero. Counts are integers. Percentages are two-decimal strings or `null` for an undefined rate. The schema has no currency column. SGD is the synthetic portal’s reporting currency, so mixed-currency amounts need currency metadata before they can be aggregated.

## 3. Reporting time and peak metrics

Use `transaction_time` as the time of the transaction. The existing API exposes a wall-clock string without a zone. For this demo, interpret it in `Asia/Singapore`, regardless of browser, server, or database session time zone. Avoid parsing it as UTC or host local time. Construct parameterised local boundaries and compare the stored timestamp with an inclusive lower bound and an exclusive upper bound.

- **Daily sales** group successful amounts and counts into local calendar dates from midnight to midnight.
- **Weekly sales** group by Monday 00:00 through the next Monday 00:00. Use the local Monday date as the week key.
- **Monthly sales** group by the first day of the local month through the first day of the following month.
- **Peak trading hours** group by local clock hour `0` through `23`, combining the same hour across dates. Hour 11 covers 11:00 up to 12:00.
- **Busiest days** rank local calendar dates. The default peak rank for hours and days is successful transaction count descending, then successful revenue descending, then chronological order. Revenue ranking reverses the first two sort keys. Return up to the requested number of ranked buckets for each list. Exclude buckets with no successful transactions from rankings.
- **Weekday versus weekend** groups Monday–Friday and Saturday–Sunday respectively. Include every calendar date in each group’s day count, including dates with no transactions. Report both totals and successful revenue per calendar day for a fair comparison.

Range-based analytics use completed Singapore dates. An `endDateExclusive` equal to today includes data through yesterday. Reject ranges ending after the current Singapore date. Trade within the current day is still in progress and excluded under this contract. For a week or month clipped by a selected date range, return the exact covered dates with `partial: true`. Display the covered dates instead of presenting a partial bucket as a full week or month. A successful query over a date with no recorded sales returns `"0.00"` and a success count of `0`. A date with only non-success records can still have a positive all-record count. An unavailable source produces an error or declared unavailable state, rather than a zero total. Display a null average as unavailable when the denominator is zero.

## 4. Payment channels

Include `NETS QR`, `NETS Click`, `eNETS`, `Cards`, and `SGQR` in the listed order. For each, sum successful amounts, count successful rows, and compute `100 × channel successful revenue ÷ total successful revenue` for the same merchant and range.

A listed channel with no successes is returned with `"0.00"` revenue and a zero success count. A success with a zero amount still counts. When total successful revenue is zero, every share is `null`. When the total is positive, zero channel revenue has share `"0.00"`. Independently rounded shares can sum to 99.99% or 100.01%.

The SQL channel column is `VARCHAR` and the current importer validates the agreed labels. If historical records contain blank or unrecognised labels, retain any successful amount and count in the aggregate with `paymentChannel: null`, displayed as **Other / unspecified**. Include that bucket only if it contains successful records. Keep original labels available for data-quality checks.

## 5. Consolidated dashboard

| Dashboard section | Source and display |
| --- | --- |
| Sales and transactions | Show successful sales, successful transaction count, all-record count, failed/pending/refunded counts, and average successful amount. Use `transaction_time` for the selected period. |
| Settlement schedule | Use `expected_date` to select batches in the dashboard period. Display recorded gross, fees and net separately by `PAID`, `PENDING`, and `DELAYED` status. Show the settlement reference, expected date, and current status for unpaid batches in the window. Display a delayed batch’s stored expected date, even when it is in the past. |
| Payout context | Successful sales can belong to a pending or delayed settlement. A paid-payout metric for a period would use only `PAID` batches with `settled_date` in that period and sum recorded `net_amount`. The proposed summary reports the schedule by expected date, with current settlement status. It does not measure dates of bank deposits. |
| Billing | Show invoices with `issue_date` in the selected period. Display their invoice number, billing period, issue and due dates, status, and amount due. A service-fee invoice covers the dates in its own billing period even when it is issued later. |

Settlement gross, fees, and net describe batches. A service-fee invoice is a separate monthly bill. Keep them in separate sections from successful sales. Treat each source’s date basis and status as independent and preserve the recorded values. Avoid creating a combined total from sales, settlement amounts, and charges.

## 6. Previous-period comparisons

- **This week versus last week** takes `asOfDate` as a Singapore calendar cutoff. Determine Monday of the week containing that date and compare the completed days before `asOfDate` with the same number of days starting on the previous Monday.
- **This month versus last month** takes the same cutoff. Compare from each month’s first day for the same number of completed days. If the previous month has fewer dates, cap both windows at that length and return the actual boundaries.
- **Weekday versus weekend** compares the two groups within the same selected date window. Show total successful revenue and successful count per group, and use average successful revenue per calendar day for the comparison. If either group has no calendar dates, its average is null and the comparison deltas are null.
- The signed absolute change is current minus previous, or weekend average minus weekday average. Its unsigned magnitude is the absolute value of that difference. Percentage change is `100 × signed change ÷ baseline` using exact values before rounding. A zero baseline gives `null` percentage change even when both values are zero. An existing zero baseline still allows an absolute change to be reported.
- The first day of a week or month has zero elapsed closed days for that period. Return both comparison periods and the change as null with reason `NO_ELAPSED_DAYS`. For an explicit question about **last week**, use the full previous Monday–Sunday window and a sales summary.

For Demo Kopitiam with an exclusive cutoff of **10 Dec 2026**, the seed produces the following values.

| Comparison | Current or weekend | Previous or weekday | Signed change | Percentage change |
| --- | --- | --- | --- | --- |
| Week to date | 7–9 Dec, SGD 32.50 | 30 Nov–2 Dec, SGD 148.60 | −SGD 116.10 | −78.13% |
| Month to date | 1–9 Dec, SGD 611.75 | 1–9 Nov, SGD 0.00 in recorded sales | +SGD 611.75 | unavailable |
| Weekend versus weekday, 28 Nov–9 Dec | 4 days, SGD 264.90 total, SGD 66.23 daily average | 8 days, SGD 411.85 total, SGD 51.48 daily average | +SGD 14.74 per day | +28.64% |

The daily average change uses the unrounded averages. Subtracting the displayed averages of SGD 66.23 and SGD 51.48 would give a different result.

## 7. Repeat-customer insights

**Phase 2 data-design dependency requiring agreement.** The checked-in and live transaction schemas have no stable customer identifier. Each `transaction_reference` identifies one payment. Its uniqueness provides no relationship between payments by the same shopper. Payment channel, time, and amount likewise provide no reliable identity signal.

For synthetic fixtures, propose a nullable `customer_token` stable within one merchant. Generate random opaque tokens and assign them consistently to synthetic shoppers. Treat them as pseudonymous identifiers. Keep names, contact details, card numbers, and fingerprints out of this design. The aggregation key is `(merchant_id, customer_token)`. Publish aggregate counts and the share of successful transactions with tokens, keeping individual tokens out of API responses and exports.

Define a **visit day** as a distinct Singapore calendar day with at least one `SUCCESS` transaction for the same merchant and token. A repeat customer has at least two visit days within the selected window. Multiple payments on the same day yield one visit day. A fixture should include the same token on two dates, two payments with the same token on one date, a single-visit token, a row with null token, a failed payment, and a second merchant using the same token value to test isolation. Null-token successes stay in ordinary sales and are counted in coverage, with unavailable customer metrics when no identified data exists. This proposal requires confirming the visit definition and synthetic token lifecycle before implementation.

## 8. Future endpoint contracts

**PROPOSED — NOT IMPLEMENTED.** These are read-only Phase 2 designs. The existing Express app has no analytics routes. Every example uses the fixed synthetic seed for Demo Kopitiam (`merchantId=1`), except the observation timestamp, which is illustrative. The example period ends at the start of **10 Dec 2026** in Singapore.

### Common request and response rules

- Use `GET` and one positive unsigned 32-bit `merchantId`. Resolve it in the same demo merchant scope as the existing data APIs. The shared selector’s value is a dataset choice for the local demo.
- Range endpoints require valid `YYYY-MM-DD` `startDate` and `endDateExclusive`, ordered and non-empty. In Phase 2, cap a range request at 366 dates to bound daily series and payloads. The existing transaction list has a separate **inclusive** `endDate`. When cross-checking against that API, subtract one calendar day from the proposed exclusive end and retrieve every page.
- Comparison requests for `kind=week` or `kind=month` use `asOfDate` in place of the range. The cutoff must be a valid Singapore date no later than today. For `kind=weekdayWeekend` use the same range parameters as the trend endpoint.
- Every response identifies `merchantId`, `currency`, `timeZone`, and the ISO 8601 UTC `observedAt` of the data read. Range responses include `period`. Week and month comparisons return the two actual periods inside `data`. The timestamp describes when the data was read. Historical ranges use statuses available at that read.
- Use `data` for the result. Ranges with no matching records for a known merchant return empty lists, zero aggregates, or null rates as defined for the metric. Proposed errors use `{ "error": "…", "code": "…" }`, with HTTP 400 `INVALID_ANALYTICS_QUERY` for invalid, repeated, or unsupported parameters, 404 `MERCHANT_NOT_FOUND` for an unavailable demo scope, and 503 `ANALYTICS_SOURCE_UNAVAILABLE` for a required source failure. Use one consistent read snapshot for each response that contains multiple aggregates.
- Sales, channel, peak, and comparison outputs use successful sales definitions from sections 2–6. Use stable time ordering for series and deterministic tie-breaking for ranks. Preserve decimal strings through downstream consumers.

### GET /api/analytics/summary

**PROPOSED — NOT IMPLEMENTED.** Consolidated successful sales, transaction counts, expected-date settlement schedule, and invoices issued in the range. `byStatus` includes all three settlement statuses, with zero totals for absent statuses. `unpaidBatches` includes `PENDING` and `DELAYED` batches ordered by expected date and settlement ID ascending. Invoices use the implemented invoice record shape, newest issue date and ID first.

Example request `GET /api/analytics/summary?merchantId=1&startDate=2026-11-28&endDateExclusive=2026-12-10`.

```json
{
  "merchantId": 1,
  "currency": "SGD",
  "timeZone": "Asia/Singapore",
  "observedAt": "2026-12-09T16:00:00Z",
  "period": { "startDate": "2026-11-28", "endDateExclusive": "2026-12-10" },
  "data": {
    "sales": {
      "successfulRevenue": "676.75",
      "successfulTransactionCount": 14,
      "transactionRecordCount": 17,
      "statusCounts": { "SUCCESS": 14, "FAILED": 1, "PENDING": 1, "REFUNDED": 1 },
      "averageSuccessfulAmount": "48.34"
    },
    "settlementSchedule": {
      "dateBasis": "expectedDate",
      "byStatus": [
        { "status": "PAID", "settlementCount": 3, "grossAmount": "431.75", "feesAmount": "6.30", "netAmount": "425.45" },
        { "status": "PENDING", "settlementCount": 1, "grossAmount": "32.50", "feesAmount": "0.50", "netAmount": "32.00" },
        { "status": "DELAYED", "settlementCount": 1, "grossAmount": "75.00", "feesAmount": "1.00", "netAmount": "74.00" }
      ],
      "unpaidBatches": [
        { "settlementId": 1004, "settlementReference": "SET-M001-004", "expectedDate": "2026-12-06", "status": "DELAYED" },
        { "settlementId": 1007, "settlementReference": "SET-M001-007", "expectedDate": "2026-12-09", "status": "PENDING" }
      ]
    },
    "invoices": [
      {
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
    ]
  }
}
```

### GET /api/analytics/sales-trends

**PROPOSED — NOT IMPLEMENTED.** Requires `grain=day|week|month` plus the range. Return every calendar bucket that overlaps the range, ascending. The point’s dates are the covered dates after clipping. Include revenue, successful count, and total records even when one or all are zero.

Example request `GET /api/analytics/sales-trends?merchantId=1&startDate=2026-12-07&endDateExclusive=2026-12-10&grain=day`.

```json
{
  "merchantId": 1,
  "currency": "SGD",
  "timeZone": "Asia/Singapore",
  "observedAt": "2026-12-09T16:00:00Z",
  "period": { "startDate": "2026-12-07", "endDateExclusive": "2026-12-10" },
  "data": {
    "grain": "day",
    "points": [
      { "startDate": "2026-12-07", "endDateExclusive": "2026-12-08", "partial": false, "successfulRevenue": "0.00", "successfulTransactionCount": 0, "transactionRecordCount": 1 },
      { "startDate": "2026-12-08", "endDateExclusive": "2026-12-09", "partial": false, "successfulRevenue": "32.50", "successfulTransactionCount": 2, "transactionRecordCount": 2 },
      { "startDate": "2026-12-09", "endDateExclusive": "2026-12-10", "partial": false, "successfulRevenue": "0.00", "successfulTransactionCount": 0, "transactionRecordCount": 0 }
    ]
  }
}
```

For the same range, both `week` and `month` return one clipped point for 7–9 Dec marked `partial: true`. Its revenue is SGD 32.50 across two successes and three total records.

### GET /api/analytics/payment-channels

**PROPOSED — NOT IMPLEMENTED.** Requires the range. Return the overall successful amount and all five channel rows, followed by the optional unspecified bucket.

Example request `GET /api/analytics/payment-channels?merchantId=1&startDate=2026-11-28&endDateExclusive=2026-12-10`.

```json
{
  "merchantId": 1,
  "currency": "SGD",
  "timeZone": "Asia/Singapore",
  "observedAt": "2026-12-09T16:00:00Z",
  "period": { "startDate": "2026-11-28", "endDateExclusive": "2026-12-10" },
  "data": {
    "successfulRevenue": "676.75",
    "channels": [
      { "paymentChannel": "NETS QR", "successfulRevenue": "190.70", "successfulTransactionCount": 5, "salesSharePct": "28.18" },
      { "paymentChannel": "NETS Click", "successfulRevenue": "120.00", "successfulTransactionCount": 1, "salesSharePct": "17.73" },
      { "paymentChannel": "eNETS", "successfulRevenue": "59.45", "successfulTransactionCount": 2, "salesSharePct": "8.78" },
      { "paymentChannel": "Cards", "successfulRevenue": "195.40", "successfulTransactionCount": 3, "salesSharePct": "28.87" },
      { "paymentChannel": "SGQR", "successfulRevenue": "111.20", "successfulTransactionCount": 3, "salesSharePct": "16.43" }
    ]
  }
}
```

### GET /api/analytics/peak-trading

**PROPOSED — NOT IMPLEMENTED.** Requires the range. Accepts optional `rankBy=successfulTransactionCount|successfulRevenue` (default `successfulTransactionCount`) and optional integer `limit` from 1 to 24 (default 3). Return separately ranked `hours` and `days` arrays, with at most `limit` entries in each.

Example request `GET /api/analytics/peak-trading?merchantId=1&startDate=2026-11-28&endDateExclusive=2026-12-10&limit=1`.

```json
{
  "merchantId": 1,
  "currency": "SGD",
  "timeZone": "Asia/Singapore",
  "observedAt": "2026-12-09T16:00:00Z",
  "period": { "startDate": "2026-11-28", "endDateExclusive": "2026-12-10" },
  "data": {
    "rankBy": "successfulTransactionCount",
    "hours": [{ "hourOfDay": 11, "successfulRevenue": "140.00", "successfulTransactionCount": 2 }],
    "days": [{ "date": "2026-12-02", "successfulRevenue": "148.60", "successfulTransactionCount": 3 }]
  }
}
```

### GET /api/analytics/comparisons

**PROPOSED — NOT IMPLEMENTED.** Requires `kind=week|month|weekdayWeekend`. With week or month, return `asOfDate`, the `comparedDayCount`, `current` and `previous` periods and metrics, and revenue change. If no closed days have elapsed, return `comparedDayCount: 0`, null comparison sides and null changes with `reasonCode: "NO_ELAPSED_DAYS"`. Otherwise `reasonCode` is null. A null percentage with present periods indicates a zero baseline.

Example request `GET /api/analytics/comparisons?merchantId=1&kind=week&asOfDate=2026-12-10`.

```json
{
  "merchantId": 1,
  "currency": "SGD",
  "timeZone": "Asia/Singapore",
  "observedAt": "2026-12-09T16:00:00Z",
  "data": {
    "kind": "week",
    "asOfDate": "2026-12-10",
    "comparedDayCount": 3,
    "current": { "period": { "startDate": "2026-12-07", "endDateExclusive": "2026-12-10" }, "successfulRevenue": "32.50", "successfulTransactionCount": 2 },
    "previous": { "period": { "startDate": "2026-11-30", "endDateExclusive": "2026-12-03" }, "successfulRevenue": "148.60", "successfulTransactionCount": 3 },
    "successfulRevenueChange": { "amount": "-116.10", "pct": "-78.13" },
    "reasonCode": null
  }
}
```

For `kind=weekdayWeekend` and the 28 Nov–9 Dec range, use the range envelope. The `data` object contains the two day groups and the change in revenue per calendar day.

```json
{
  "kind": "weekdayWeekend",
  "weekday": { "dayCount": 8, "successfulRevenue": "411.85", "successfulTransactionCount": 9, "averageDailySuccessfulRevenue": "51.48" },
  "weekend": { "dayCount": 4, "successfulRevenue": "264.90", "successfulTransactionCount": 5, "averageDailySuccessfulRevenue": "66.23" },
  "averageDailySuccessfulRevenueChange": { "amount": "14.74", "pct": "28.64" }
}
```

### GET /api/analytics/repeat-customers

**PROPOSED — NOT IMPLEMENTED.** Requires the range and the agreed customer-token extension. When ready, `availability: "available"` and `reasonCode: null` accompany `data` containing `identifiedCustomerCount`, `repeatCustomerCount`, `identifiedSuccessfulTransactionCount`, `unidentifiedSuccessfulTransactionCount`, `identificationCoveragePct`, and `repeatCustomerSharePct`. Coverage is identified successes divided by all successes. Repeat share is repeat customers divided by identified customers. Multiply both ratios by 100. If the token field exists but the range has no identified successes, return `availability: "unavailable"`, `reasonCode: "NO_IDENTIFIED_CUSTOMERS"` and `data: null`.

The current schema supports only the following illustrative unavailable response shape. No customer counts can be derived from this seed.

```json
{
  "merchantId": 1,
  "currency": "SGD",
  "timeZone": "Asia/Singapore",
  "observedAt": "2026-12-09T16:00:00Z",
  "period": { "startDate": "2026-11-28", "endDateExclusive": "2026-12-10" },
  "availability": "unavailable",
  "reasonCode": "CUSTOMER_IDENTIFIER_REQUIRED",
  "data": null
}
```

## 9. Handoff to Hakim for summaries, reports and notifications

- **Merchant-friendly sales summaries** need the merchant label, period and Singapore date basis, successful revenue/counts, all-record and status counts, and the highest-ranked day and channel with the ranking metric stated. Use wording such as “14 successful transactions recorded SGD 676.75 from 28 Nov to 9 Dec 2026” for the fixture.
- **Period comparisons** need both actual period boundaries, compared day counts, signed amounts, and nullable percentages. Label zero-baseline and no-elapsed-day cases in plain language. Use backend results so different channels render the same calculation.
- **Accounting PDF** needs the merchant, currency, period, source observation time, totals, comparison basis, sales and channel rows, and separately labelled settlement and billing sections if included. Use the same aggregates as the dashboard and distinguish these future reports from Daniel’s invoice and settlement statement PDFs.
- **Accounting Excel** needs the same date boundaries, amount scale, status categories, channel labels, and counts. Keep sales, settlements, and invoices in separate labelled sections or sheets. Define export versioning and retain exact cents, date-only fields, and null rates in the exported data.
- **Notification centre** can use the existing merchant, category, severity, title, message, read state, and creation time. Link analytics alerts to a validated metric, date range, and scoped subject identifier if the team adds structured event fields. Feed, event generation and lifecycle rules remain future work.

For reports generated from multiple calls, carry merchant ID, actual date windows, currency, and observation timestamps into the output. Phase 2 implementation should decide how to capture a single consistent report snapshot so changes between requests cannot produce mismatched totals in one export.

## 10. Phase 3 financial query preparation

| Merchant question | Validated input and source for the future tool |
| --- | --- |
| “How much did I take last week?” | Resolve the full previous Singapore Monday–Sunday interval. Use the proposed summary’s `sales.successfulRevenue` and `successfulTransactionCount`. Include period and currency with the answer. |
| “Which day was my busiest?” | Use proposed peak trading with the selected range. Default to successful count and state that basis. Use revenue ranking when asked for the highest daily sales. |
| “Which payment channel performed best?” | Use the proposed channel breakdown. Rank by exact successful revenue by default, or by successful count when requested. Report the channel, measured value, and date range. Return no leader when no successes are recorded. |
| “What is the settlement status?” | Use the existing merchant-scoped settlement list and the supplied settlement reference, or the existing transaction detail if starting from a transaction ID. Return stored status and expected or settled dates, with the batch reference. Ask for the reference when multiple batches could match. |

Phase 3 financial queries should receive the intended merchant and date scope from validated application inputs. Keep that scope on each lookup. Use the returned validated numbers, statuses, currency and dates to compose responses. Propagate missing data, failures, or ambiguous periods explicitly. No model or chatbot data tools are part of this contract implementation.

## 11. Phase 1 verification

The checked-in seed was read as data and its examples were calculated using integer cents. A fresh read-only Azure check retrieved the two demo merchant identities, paginated all 20 transactions, and matched all seven settlements and two invoices to the seed. Transaction detail and invoice detail shapes also matched the implemented contracts. Azure’s transaction column list contained only the eight checked-in columns. The statement list returned HTTP 503 `STATEMENT_SETUP_REQUIRED`.

| Verified range 28 Nov–9 Dec 2026 | All transaction records | Successful transactions | Successful revenue |
| --- | ---: | ---: | ---: |
| Demo Kopitiam (`DEMO-M001`) | 17 | 14 | SGD 676.75 |
| Demo Boutique (`DEMO-M002`) | 3 | 2 | SGD 350.00 |

The prototype contracts do not establish when external payment feeds are complete or how production source timestamps are encoded. The separate original NETS requirements document was unavailable in the supplied materials and checked repository sources. The supplied Phase 1 brief, schema, and verified demo APIs bound the current design. Future analytics HTTP responses, live statement results after migration, refund events, repeat-customer coverage, and real NETS integration remain unverified.
