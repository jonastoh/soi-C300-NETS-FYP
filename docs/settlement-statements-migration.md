# Manual settlement statement setup

The statement schema is a proposed extension for the school prototype. The table layout, fields, and PDF labels serve the synthetic demonstration. Actual NETS statement formatting would require a separate authorised source.

1. Review the migration file. It creates `settlement_statements` and `settlement_statement_entries`, inserts demo fixtures, and ends with read-only checks. The fixture for `SET-M001-002` intentionally reports fees of `4.20` and net of `213.95` while the existing settlement has fees of `3.20` and net of `214.95`. [Migration 001](../database/migrations/001_settlement_statements.sql)
2. Get the school's approval to apply the migration. In the school's approved MySQL client, open the existing Azure connection with TLS verification enabled and select `soi-2026-0504-jonas`. Use the existing credentials through the client.
3. In a SQL editor attached to that connection, execute the following read-only checks. Confirm that the first result is `soi-2026-0504-jonas`. The second result should contain both demo merchant codes. The third query should return the three listed settlement references for their expected merchants.

   ```sql
   SELECT DATABASE();
   SELECT merchant_id, merchant_code
   FROM merchants
   WHERE merchant_code IN ('DEMO-M001', 'DEMO-M002')
   ORDER BY merchant_code;

   SELECT m.merchant_code, s.settlement_reference, s.gross_amount, s.fees_amount, s.net_amount
   FROM settlements AS s
   JOIN merchants AS m ON m.merchant_id = s.merchant_id
   WHERE (m.merchant_code = 'DEMO-M001' AND s.settlement_reference IN ('SET-M001-001', 'SET-M001-002'))
      OR (m.merchant_code = 'DEMO-M002' AND s.settlement_reference = 'SET-M002-001')
   ORDER BY m.merchant_code, s.settlement_reference;
   ```

4. Open `database/migrations/001_settlement_statements.sql` as a script in the same connection. Use the client's command to execute the whole script in order. Stop and inspect any errors or unexpected warnings. The `CREATE TABLE` statements are additive and commit independently. The following transaction groups the sample inserts. The reference keys keep the same fixture rows from being inserted again on a rerun.
5. Inspect the two verification result sets at the end of the script. Expect one header with two entries for `DEMO-M001` and one header with one entry for `DEMO-M002`. The `SET-M001-002` entry should carry the synthetic mismatch note. Compare the other two entries with the preflight settlement values.
6. With Express running locally, use the read-only API checks below. The list returns the generated `statementId` values. Open **Invoices & Reports** and select each demo merchant to verify the statements, entry values, and PDF downloads.

   ```powershell
   $first = Invoke-RestMethod 'http://127.0.0.1:5000/api/statements?merchantId=1'
   $second = Invoke-RestMethod 'http://127.0.0.1:5000/api/statements?merchantId=2'
   $statement = $first.statements | Where-Object statementReference -eq 'STM-DEMO-M001-2026-12-A'
   $statementId = $statement.statementId
   Invoke-RestMethod "http://127.0.0.1:5000/api/statements/${statementId}?merchantId=1"
   Invoke-WebRequest "http://127.0.0.1:5000/api/statements/${statementId}/download?merchantId=1" -UseBasicParsing -OutFile (Join-Path $env:TEMP "synthetic-statement-${statementId}.pdf")
   $second.statements
   ```

Application startup and the test suite leave shared database schema and records untouched. Before installation, the statement endpoints return HTTP 503 with code `STATEMENT_SETUP_REQUIRED`. Invoice, merchant, and transaction reads remain available.
