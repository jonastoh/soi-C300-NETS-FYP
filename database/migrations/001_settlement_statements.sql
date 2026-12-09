-- Proposed settlement statements for the NETS Merchant Portal FYP.
-- Run manually after review. The existing demo merchants and settlement batches are prerequisites.
-- This project schema and all fixture values are synthetic.

USE `soi-2026-0504-jonas`;

CREATE TABLE IF NOT EXISTS settlement_statements (
  statement_id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  statement_reference VARCHAR(40) NOT NULL UNIQUE,
  merchant_id INT UNSIGNED NOT NULL,
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  issue_date DATE NOT NULL,
  INDEX idx_statements_merchant_period (merchant_id, period_end, statement_id),
  CONSTRAINT fk_statements_merchant FOREIGN KEY (merchant_id)
    REFERENCES merchants(merchant_id),
  CONSTRAINT chk_statements_period CHECK (period_start <= period_end)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS settlement_statement_entries (
  entry_id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  statement_id INT UNSIGNED NOT NULL,
  settlement_reference VARCHAR(40) NOT NULL,
  reported_gross_amount DECIMAL(12,2) NOT NULL,
  reported_fees_amount DECIMAL(12,2) NOT NULL,
  reported_net_amount DECIMAL(12,2) NOT NULL,
  reported_settlement_date DATE NULL,
  fixture_note VARCHAR(160) NULL,
  UNIQUE KEY uq_statement_settlement_reference (statement_id, settlement_reference),
  CONSTRAINT fk_statement_entries_statement FOREIGN KEY (statement_id)
    REFERENCES settlement_statements(statement_id)
) ENGINE=InnoDB;

-- A settlement reference is independent statement data and may have no matching batch.
-- Natural keys make these fixture inserts repeatable.
START TRANSACTION;

INSERT IGNORE INTO settlement_statements
  (statement_reference, merchant_id, period_start, period_end, issue_date)
SELECT 'STM-DEMO-M001-2026-12-A', merchant_id, '2026-12-01', '2026-12-05', '2026-12-06'
FROM merchants WHERE merchant_code = 'DEMO-M001'
UNION ALL
SELECT 'STM-DEMO-M002-2026-12-A', merchant_id, '2026-12-01', '2026-12-05', '2026-12-06'
FROM merchants WHERE merchant_code = 'DEMO-M002';

INSERT IGNORE INTO settlement_statement_entries
  (statement_id, settlement_reference, reported_gross_amount, reported_fees_amount,
   reported_net_amount, reported_settlement_date, fixture_note)
SELECT h.statement_id, 'SET-M001-001', '148.60', '2.10', '146.50', '2026-12-03', NULL
FROM settlement_statements AS h JOIN merchants AS m ON m.merchant_id = h.merchant_id
WHERE h.statement_reference = 'STM-DEMO-M001-2026-12-A' AND m.merchant_code = 'DEMO-M001'
UNION ALL
-- Intentional mismatch for future reconciliation tests. The batch has fees 3.20 and net 214.95.
SELECT h.statement_id, 'SET-M001-002', '218.15', '4.20', '213.95', '2026-12-05',
       'Synthetic mismatch: reported fees and net differ from the settlement batch.'
FROM settlement_statements AS h JOIN merchants AS m ON m.merchant_id = h.merchant_id
WHERE h.statement_reference = 'STM-DEMO-M001-2026-12-A' AND m.merchant_code = 'DEMO-M001'
UNION ALL
SELECT h.statement_id, 'SET-M002-001', '350.00', '4.00', '346.00', '2026-12-05', NULL
FROM settlement_statements AS h JOIN merchants AS m ON m.merchant_id = h.merchant_id
WHERE h.statement_reference = 'STM-DEMO-M002-2026-12-A' AND m.merchant_code = 'DEMO-M002';

COMMIT;

-- Read-only verification. Expect two headers and three entries on the first application.
SELECT m.merchant_code, h.statement_reference, h.period_start, h.period_end, h.issue_date,
       COUNT(e.entry_id) AS entry_count
FROM settlement_statements AS h
JOIN merchants AS m ON m.merchant_id = h.merchant_id
LEFT JOIN settlement_statement_entries AS e ON e.statement_id = h.statement_id
WHERE h.statement_reference IN ('STM-DEMO-M001-2026-12-A', 'STM-DEMO-M002-2026-12-A')
GROUP BY m.merchant_code, h.statement_reference, h.period_start, h.period_end, h.issue_date
ORDER BY m.merchant_code;

SELECT m.merchant_code, h.statement_reference, e.settlement_reference,
       e.reported_gross_amount, e.reported_fees_amount, e.reported_net_amount,
       e.reported_settlement_date, e.fixture_note
FROM settlement_statement_entries AS e
JOIN settlement_statements AS h ON h.statement_id = e.statement_id
JOIN merchants AS m ON m.merchant_id = h.merchant_id
WHERE h.statement_reference IN ('STM-DEMO-M001-2026-12-A', 'STM-DEMO-M002-2026-12-A')
ORDER BY h.statement_reference, e.entry_id;
