import { DatabaseSync } from "node:sqlite";

export function portalFixture({ statementsInstalled = true } = {}) {
  const db = new DatabaseSync(":memory:");
  db.exec(`
    CREATE TABLE merchants (
      merchant_id INTEGER PRIMARY KEY, merchant_code TEXT, merchant_name TEXT, business_type TEXT
    );
    CREATE TABLE invoices (
      invoice_id INTEGER PRIMARY KEY, merchant_id INTEGER, invoice_number TEXT, invoice_type TEXT,
      period_start TEXT, period_end TEXT, issue_date TEXT, due_date TEXT, amount_due TEXT, status TEXT
    );
    CREATE TABLE settlements (
      settlement_id INTEGER PRIMARY KEY, merchant_id INTEGER, settlement_reference TEXT, expected_date TEXT,
      settled_date TEXT, gross_amount TEXT, fees_amount TEXT, net_amount TEXT, status TEXT
    );
    CREATE TABLE transactions (
      transaction_id INTEGER PRIMARY KEY, merchant_id INTEGER, settlement_id INTEGER,
      transaction_reference TEXT, transaction_time TEXT, payment_channel TEXT, amount TEXT, status TEXT
    );
    INSERT INTO merchants VALUES
      (1, 'DEMO-M001', 'Demo Kopitiam', 'Food & Beverage'),
      (2, 'DEMO-M002', 'Demo Boutique', 'Retail'),
      (3, 'OUTSIDE-DEMO', 'Outside Fixture Scope', 'Retail');
    INSERT INTO invoices VALUES
      (1, 1, 'INV-DEMO-2026-11-M001', 'MONTHLY_SERVICE_FEES',
       '2026-11-01', '2026-11-30', '2026-12-03', '2026-12-17', '16.80', 'ISSUED'),
      (2, 2, 'INV-DEMO-2026-11-M002', 'MONTHLY_SERVICE_FEES',
       '2026-11-01', '2026-11-30', '2026-12-03', '2026-12-17', '24.60', 'ISSUED'),
      (3, 3, 'INV-FIXTURE-3', 'MONTHLY_SERVICE_FEES',
       '2026-11-01', '2026-11-30', '2026-12-03', '2026-12-17', '2.00', 'ISSUED');
    INSERT INTO transactions VALUES
      (1, 1, NULL, 'TXN-M001-001', '2026-12-02 09:15:00', 'NETS QR', '25.50', 'SUCCESS'),
      (16, 2, NULL, 'TXN-M002-001', '2026-12-05 09:10:00', 'Cards', '150.00', 'SUCCESS');
  `);

  if (statementsInstalled) {
    db.exec(`
      CREATE TABLE settlement_statements (
        statement_id INTEGER PRIMARY KEY, statement_reference TEXT, merchant_id INTEGER,
        period_start TEXT, period_end TEXT, issue_date TEXT
      );
      CREATE TABLE settlement_statement_entries (
        entry_id INTEGER PRIMARY KEY, statement_id INTEGER, settlement_reference TEXT,
        reported_gross_amount TEXT, reported_fees_amount TEXT, reported_net_amount TEXT,
        reported_settlement_date TEXT, fixture_note TEXT
      );
      INSERT INTO settlement_statements VALUES
        (1, 'STM-DEMO-M001-2026-12-A', 1, '2026-12-01', '2026-12-05', '2026-12-06'),
        (2, 'STM-DEMO-M002-2026-12-A', 2, '2026-12-01', '2026-12-05', '2026-12-06'),
        (3, 'STM-FIXTURE-3', 3, '2026-12-01', '2026-12-05', '2026-12-06'),
        (4, 'STM-FIXTURE-EMPTY', 1, '2026-11-01', '2026-11-30', '2026-12-01');
      INSERT INTO settlement_statement_entries VALUES
        (1, 1, 'SET-M001-001', '148.60', '2.10', '146.50', '2026-12-03', NULL),
        (2, 1, 'SET-M001-002', '218.15', '4.20', '213.95', '2026-12-05', 'Synthetic mismatch: fees and net.'),
        (3, 2, 'SET-M002-001', '350.00', '4.00', '346.00', '2026-12-05', NULL);
    `);
  }

  function execute(sql, params) {
    try {
      const statement = db.prepare(sql);
      return [/^\s*UPDATE\b/.test(sql) ? statement.run(...params) : statement.all(...params)];
    } catch (error) {
      if (/no such table: settlement_statement/.test(error.message)) {
        throw Object.assign(new Error("Missing statement table."), { code: "ER_NO_SUCH_TABLE" });
      }
      throw error;
    }
  }

  const conn = {
    execute,
    beginTransaction: () => db.exec("BEGIN"),
    commit: () => db.exec("COMMIT"),
    rollback: () => db.exec("ROLLBACK"),
    release: () => {}
  };
  return { execute, getConnection: () => conn, end: () => db.close() };
}
