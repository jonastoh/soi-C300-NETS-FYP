# Brayden’s Phase 1 handover

Phase 1 defines the data, calculations, and response shapes for Dashboard and Business Analytics. Overview and Analytics currently display placeholders. The six future analytics routes are **PROPOSED — NOT IMPLEMENTED**. [Analytics API contract](contracts/analytics-api.md)

## What Phase 2 can use

| Dependency | Handover |
| --- | --- |
| Merchant scope | Use the current demo merchant selector and the ID from `GET /api/merchants`. The existing `useDemoMerchant()` hook and `MerchantPage` wrapper are available when Overview and Analytics are wired up in Phase 2. Scope each backend query to the selected demo merchant. |
| Transactions | Use `transactions` fields `merchant_id`, `transaction_id`, `transaction_time`, `payment_channel`, `amount`, and `status`. Existing `GET /api/transactions` and transaction detail support fixture cross-checks. The list is paginated and its date bounds are inclusive. |
| Settlement context | `GET /api/settlements?merchantId=…` returns batch amounts, status, and dates. Use expected date for schedules and settled date for dated paid settlement totals. Independent statements are separate and their live API reports setup required. |
| Billing context | `GET /api/invoices?merchantId=…` and the invoice detail endpoint expose monthly service-fee invoice fields. Group dashboard billing context by issue date and display its own billing period. |
| Notifications | The seed defines per-merchant category, severity, title, message, read state, and creation timestamp. The notification feed, event lifecycle, and structured metric links are pending. |

Phase 2 can build merchant-scoped server aggregates and then connect the pages to these response envelopes. The proposed `summary`, `sales-trends`, `payment-channels`, `peak-trading`, `comparisons`, and `repeat-customers` routes all live under `/api/analytics`. Each range response carries its merchant, SGD currency, Singapore time zone, covered dates, and observation time. Read the contract for request parameters, precise string amounts, empty and unavailable responses, and fixture-backed JSON examples.

## Calculation decisions and risks

- Successful gross payment revenue and completed transaction count use `SUCCESS` rows only. Failed, pending, and refunded rows still count separately and in the all-record total. The current status snapshot cannot reconstruct earlier status or support reliable refund-adjusted revenue. That needs a linked payment and refund event design.
- Singapore’s business calendar is the demo reporting policy for the stored wall-clock timestamps. Use half-open ranges of completed dates, Monday-start weeks, and exact date bounds for clipped buckets. Compare aligned elapsed days for this week and month, and average per calendar day for weekday versus weekend. A zero denominator gives a null rate.
- Cover all five seed channels exactly. Preserve total successful revenue if an unrecognised label appears by placing it in an unspecified bucket. Peak trading ranking defaults to successful count. Report which metric is used when presenting a peak.
- Maintain exact decimal or integer-cent arithmetic, aggregate once at source, and round derived values once. Independently rounded shares may differ from 100%. Aggregate each source separately so joins cannot amplify totals. Settlement gross, fees and net describe batches, and monthly invoice amounts describe service charges.
- Empty dates mean no matching records were observed. The schema has no ingestion-completeness marker. For comparisons, later CSV imports or status changes may revise earlier periods. The observation timestamp identifies the read, with no historical status reconstruction.
- **Repeat-customer data is missing.** Transaction references identify individual payments. Phase 2 needs agreement on a merchant-scoped, optional synthetic customer token, countable visit days, token coverage, and synthetic fixtures before making this metric available. Current customer figures are unavailable.

## Verification and Phase 2 acceptance

The checked-in SQL was inspected and parsed as data. A fresh read-only Azure check verified the same two demo merchant identities and matched all 20 transaction rows, seven settlement rows, and two invoice rows to the seed through the existing API. Transaction and invoice details and the live transaction column list were also checked. Azure statement reads returned `STATEMENT_SETUP_REQUIRED`. The contract examples derive from the fixed November and December 2026 fixtures.

| Merchant | Records | Successful transactions | Successful sales |
| --- | ---: | ---: | ---: |
| Demo Kopitiam (`DEMO-M001`) | 17 | 14 | SGD 676.75 |
| Demo Boutique (`DEMO-M002`) | 3 | 2 | SGD 350.00 |

To cross-check these totals, run this read-only query in the configured demo schema.

```sql
SELECT m.merchant_code,
       COUNT(*) AS transaction_records,
       SUM(CASE WHEN t.status = 'SUCCESS' THEN 1 ELSE 0 END) AS successful_transactions,
       SUM(CASE WHEN t.status = 'SUCCESS' THEN t.amount ELSE 0.00 END) AS successful_revenue
FROM transactions AS t
JOIN merchants AS m ON m.merchant_id = t.merchant_id
WHERE m.merchant_code IN ('DEMO-M001', 'DEMO-M002')
  AND t.transaction_time >= '2026-11-28 00:00:00'
  AND t.transaction_time < '2026-12-10 00:00:00'
GROUP BY m.merchant_code
ORDER BY m.merchant_code;
```

For Phase 2 acceptance, test both demo merchants, the four statuses, all five channels, dates containing only a pending payment, dates with no records, Monday and month boundaries, clipped calendar buckets, hour ties, exact rounding, and a zero comparison baseline. Also test merchant isolation and source failure. Live statement results after migration, future analytics HTTP responses, customer metrics, and external NETS feeds remain unverified. The separate original requirements document was unavailable in the supplied materials and checked repo sources, so the supplied brief and prototype were the requirements basis for this pass.

## Handoff

- **Hakim** can use the proposed summary, trend, channel, and comparison responses for consistent plain-language reporting and future PDF and Excel exports. Preserve exact cents, date bounds, merchant scope, currency, observed time, and the distinction between payment revenue, settlement batches, and invoices. For notifications, agree structured metric links and lifecycle rules for the existing notification records.
- **Jonas** can use the same-merchant scope and typed money, date, rank, and status fields for later merchant-data AI integration. Existing settlement reads can supply recorded status and dates. Brayden’s Phase 3 financial query tools will need validated analytics results and explicit handling for ambiguity and unavailable data.
- **Brayden** can use the fixture totals and response examples as Phase 2 acceptance criteria. The remaining product decisions are customer token/visit semantics and any later need for refund event data, intraday totals, or a shared export snapshot.
