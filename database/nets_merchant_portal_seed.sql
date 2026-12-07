-- NETS Merchant Portal Enhanced | synthetic data starter | 2026-12-08
-- Student prototype only. NOT real NETS merchant data.
-- Safe to rerun: CREATE IF NOT EXISTS + INSERT IGNORE; never drops tables.
-- Built for MySQL 8.x. Dates are fixed to Nov/Dec 2026 for reproducible testing.
-- Financial note: monthly service-fee invoices are NOT transaction totals.
-- Channels below are simplified demo labels; verify actual NETS channel taxonomy later.

USE `soi-2026-0504-jonas`;

CREATE TABLE IF NOT EXISTS merchants (
  merchant_id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  merchant_code VARCHAR(30) NOT NULL UNIQUE,
  merchant_name VARCHAR(120) NOT NULL,
  business_type VARCHAR(70) NOT NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS settlements (
  settlement_id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  merchant_id INT UNSIGNED NOT NULL,
  settlement_reference VARCHAR(40) NOT NULL UNIQUE,
  expected_date DATE NOT NULL,
  settled_date DATE NULL,
  gross_amount DECIMAL(12,2) NOT NULL,
  fees_amount DECIMAL(12,2) NOT NULL,
  net_amount DECIMAL(12,2) NOT NULL,
  status ENUM('PAID', 'PENDING', 'DELAYED') NOT NULL,
  CONSTRAINT fk_settlements_merchant FOREIGN KEY (merchant_id)
    REFERENCES merchants(merchant_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS transactions (
  transaction_id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  merchant_id INT UNSIGNED NOT NULL,
  settlement_id INT UNSIGNED NULL,
  transaction_reference VARCHAR(40) NOT NULL UNIQUE,
  transaction_time DATETIME NOT NULL,
  payment_channel VARCHAR(30) NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  status ENUM('SUCCESS','FAILED','PENDING','REFUNDED') NOT NULL,
  INDEX idx_transactions_merchant_time (merchant_id, transaction_time),
  CONSTRAINT fk_transactions_merchant FOREIGN KEY (merchant_id)
    REFERENCES merchants(merchant_id),
  CONSTRAINT fk_transactions_settlement FOREIGN KEY (settlement_id)
    REFERENCES settlements(settlement_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS invoices (
  invoice_id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  merchant_id INT UNSIGNED NOT NULL,
  invoice_number VARCHAR(40) NOT NULL UNIQUE,
  invoice_type VARCHAR(40) NOT NULL,
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  issue_date DATE NOT NULL,
  due_date DATE NOT NULL,
  amount_due DECIMAL(12,2) NOT NULL,
  status ENUM('ISSUED','PAID','OVERDUE','DRAFT') NOT NULL,
  CONSTRAINT fk_invoices_merchant FOREIGN KEY (merchant_id)
    REFERENCES merchants(merchant_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS notifications (
  notification_id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  merchant_id INT UNSIGNED NOT NULL,
  category VARCHAR(30) NOT NULL,
  title VARCHAR(120) NOT NULL,
  message VARCHAR(300) NOT NULL,
  severity ENUM('INFO','WARNING','CRITICAL') NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at DATETIME NOT NULL,
  CONSTRAINT fk_notifications_merchant FOREIGN KEY (merchant_id)
    REFERENCES merchants(merchant_id)
) ENGINE=InnoDB;

-- Separate synthetic businesses let us test merchant data isolation later.
INSERT IGNORE INTO merchants (merchant_id, merchant_code, merchant_name, business_type)
VALUES
  (1, 'DEMO-M001', 'Demo Kopitiam', 'Food & Beverage'),
  (2, 'DEMO-M002', 'Demo Boutique', 'Retail');

-- A settlement is a batch of transactions, not a monthly NETS invoice.
INSERT IGNORE INTO settlements
  (settlement_id, merchant_id, settlement_reference, expected_date,
   settled_date, gross_amount, fees_amount, net_amount, status)
VALUES
  (1001, 1, 'SET-M001-001', '2026-12-03', '2026-12-03', '148.60', '2.10', '146.50', 'PAID'),
  (1002, 1, 'SET-M001-002', '2026-12-05', '2026-12-05', '218.15', '3.20', '214.95', 'PAID'),
  (1003, 1, 'SET-M001-003', '2026-12-10', NULL, '137.50', '2.00', '135.50', 'PENDING'),
  (1004, 1, 'SET-M001-004', '2026-12-06', NULL, '75.00', '1.00', '74.00', 'DELAYED'),
  (1005, 1, 'SET-M001-005', '2026-11-30', '2026-11-30', '65.00', '1.00', '64.00', 'PAID'),
  (1006, 2, 'SET-M002-001', '2026-12-05', '2026-12-05', '350.00', '4.00', '346.00', 'PAID'),
  (1007, 1, 'SET-M001-007', '2026-12-09', NULL, '32.50', '0.50', '32.00', 'PENDING');

-- Successful demo transactions are assigned to settlement batches.
-- Failed, pending-payment and refunded records have no settlement batch here.
INSERT IGNORE INTO transactions
  (transaction_id, merchant_id, settlement_id, transaction_reference,
   transaction_time, payment_channel, amount, status)
VALUES
  (1, 1, 1001, 'TXN-M001-001', '2026-12-02 09:15:00', 'NETS QR', '25.50', 'SUCCESS'),
  (2, 1, 1001, 'TXN-M001-002', '2026-12-02 12:40:00', 'SGQR', '43.20', 'SUCCESS'),
  (3, 1, 1001, 'TXN-M001-003', '2026-12-02 18:30:00', 'Cards', '79.90', 'SUCCESS'),
  (4, 1, 1002, 'TXN-M001-004', '2026-12-04 11:00:00', 'NETS Click', '120.00', 'SUCCESS'),
  (5, 1, 1002, 'TXN-M001-005', '2026-12-04 12:15:00', 'eNETS', '35.75', 'SUCCESS'),
  (6, 1, 1002, 'TXN-M001-006', '2026-12-05 20:10:00', 'NETS QR', '62.40', 'SUCCESS'),
  (7, 1, 1003, 'TXN-M001-007', '2026-12-06 10:00:00', 'SGQR', '48.00', 'SUCCESS'),
  (8, 1, 1003, 'TXN-M001-008', '2026-12-06 19:20:00', 'Cards', '89.50', 'SUCCESS'),
  (9, 1, 1004, 'TXN-M001-009', '2026-12-03 18:05:00', 'NETS QR', '51.30', 'SUCCESS'),
  (10, 1, 1004, 'TXN-M001-010', '2026-12-03 20:40:00', 'eNETS', '23.70', 'SUCCESS'),
  (11, 1, NULL, 'TXN-M001-011', '2026-12-05 21:30:00', 'Cards', '15.25', 'FAILED'),
  (12, 1, NULL, 'TXN-M001-012', '2026-12-07 10:40:00', 'NETS Click', '72.10', 'PENDING'),
  (13, 1, NULL, 'TXN-M001-013', '2026-12-06 14:00:00', 'eNETS', '18.80', 'REFUNDED'),
  (14, 1, 1005, 'TXN-M001-014', '2026-11-28 10:00:00', 'Cards', '26.00', 'SUCCESS'),
  (15, 1, 1005, 'TXN-M001-015', '2026-11-28 15:00:00', 'NETS QR', '39.00', 'SUCCESS'),
  (16, 2, 1006, 'TXN-M002-001', '2026-12-05 09:10:00', 'Cards', '150.00', 'SUCCESS'),
  (17, 2, 1006, 'TXN-M002-002', '2026-12-05 12:55:00', 'NETS Click', '200.00', 'SUCCESS'),
  (18, 2, NULL, 'TXN-M002-003', '2026-12-05 17:00:00', 'eNETS', '45.00', 'FAILED'),
  (19, 1, 1007, 'TXN-M001-019', '2026-12-08 08:15:00', 'NETS QR', '12.50', 'SUCCESS'),
  (20, 1, 1007, 'TXN-M001-020', '2026-12-08 11:05:00', 'SGQR', '20.00', 'SUCCESS');

-- Monthly service-fee invoices are illustrative separate billing documents.
INSERT IGNORE INTO invoices
  (invoice_id, merchant_id, invoice_number, invoice_type, period_start,
   period_end, issue_date, due_date, amount_due, status)
VALUES
  (1, 1, 'INV-DEMO-2026-11-M001', 'MONTHLY_SERVICE_FEES',
   '2026-11-01', '2026-11-30', '2026-12-03', '2026-12-17', 16.80, 'ISSUED'),
  (2, 2, 'INV-DEMO-2026-11-M002', 'MONTHLY_SERVICE_FEES',
   '2026-11-01', '2026-11-30', '2026-12-03', '2026-12-17', 24.60, 'ISSUED');

INSERT IGNORE INTO notifications
  (notification_id, merchant_id, category, title, message,
   severity, is_read, created_at)
VALUES
  (1, 1, 'SETTLEMENT', 'Delayed settlement',
   'Demo settlement SET-M001-004 is past its expected date.',
   'WARNING', FALSE, '2026-12-07 09:00:00'),
  (2, 1, 'PAYMENT', 'Failed transaction',
   'Demo transaction TXN-M001-011 has status FAILED.',
   'WARNING', FALSE, '2026-12-05 21:31:00'),
  (3, 1, 'INVOICE', 'November invoice available',
   'Synthetic November service-fee invoice is available.',
   'INFO', FALSE, '2026-12-03 10:00:00'),
  (4, 2, 'PAYMENT', 'Failed transaction',
   'Demo transaction TXN-M002-003 has status FAILED.',
   'WARNING', FALSE, '2026-12-05 17:01:00');

-- VERIFICATION QUERIES. These should return: 2, 20, 7, 2, 4.
SELECT 'merchants' AS table_name, COUNT(*) AS row_count FROM merchants
UNION ALL SELECT 'transactions', COUNT(*) FROM transactions
UNION ALL SELECT 'settlements', COUNT(*) FROM settlements
UNION ALL SELECT 'invoices', COUNT(*) FROM invoices
UNION ALL SELECT 'notifications', COUNT(*) FROM notifications;

-- Example: only Demo Kopitiam transactions. Failed/pending/refunded excluded from gross sales.
SELECT merchant_id,
       COUNT(*) AS all_transaction_records,
       SUM(CASE WHEN status = 'SUCCESS' THEN amount ELSE 0 END) AS successful_gross_sales
FROM transactions
WHERE merchant_id = 1
GROUP BY merchant_id;

-- Audit: each batch gross equals linked successful transactions (in this demo).
SELECT s.settlement_reference, s.status, s.gross_amount,
       COALESCE(SUM(CASE WHEN t.status = 'SUCCESS' THEN t.amount ELSE 0 END), 0) AS linked_gross
FROM settlements AS s
LEFT JOIN transactions AS t ON t.settlement_id = s.settlement_id
GROUP BY s.settlement_id, s.settlement_reference, s.status, s.gross_amount
ORDER BY s.settlement_id;
