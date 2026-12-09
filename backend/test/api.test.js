import assert from "node:assert/strict";
import { once } from "node:events";
import { DatabaseSync } from "node:sqlite";
import { after, before, test } from "node:test";
import { getPool } from "../config/db.js";
import { createApp } from "../server.js";

const live = process.env.TEST_LIVE_DB === "true";
let db;
let server;
let baseUrl;

function fixtureDatabase() {
  const fixture = new DatabaseSync(":memory:");
  fixture.exec(`
    CREATE TABLE merchants (merchant_id INTEGER, merchant_code TEXT);
    CREATE TABLE transactions (
      transaction_id INTEGER, merchant_id INTEGER, settlement_id INTEGER,
      transaction_reference TEXT, transaction_time TEXT, payment_channel TEXT, amount TEXT, status TEXT
    );
    CREATE TABLE settlements (
      settlement_id INTEGER, merchant_id INTEGER, settlement_reference TEXT, expected_date TEXT,
      settled_date TEXT, gross_amount TEXT, fees_amount TEXT, net_amount TEXT, status TEXT
    );
    INSERT INTO merchants VALUES (1, 'DEMO-M001'), (2, 'DEMO-M002'), (3, 'OUTSIDE-DEMO');
    INSERT INTO transactions VALUES
      (1, 1, 1001, 'TXN-M001-001', '2026-12-02 09:15:00', 'NETS QR', '25.50', 'SUCCESS'),
      (11, 1, NULL, 'TXN-M001-011', '2026-12-05 21:30:00', 'Cards', '15.25', 'FAILED'),
      (16, 2, 1006, 'TXN-M002-001', '2026-12-05 09:10:00', 'Cards', '150.00', 'SUCCESS'),
      (90, 1, 1006, 'TXN-M001-090', '2026-11-01 09:00:00', 'Cards', '1.00', 'SUCCESS'),
      (91, 3, NULL, 'TXN-FIXTURE-091', '2026-12-05 09:10:00', 'Cards', '1.00', 'SUCCESS');
    INSERT INTO settlements VALUES
      (1001, 1, 'SET-M001-001', '2026-12-03', '2026-12-03', '148.60', '2.10', '146.50', 'PAID'),
      (1003, 1, 'SET-M001-003', '2026-12-10', NULL, '137.50', '2.00', '135.50', 'PENDING'),
      (1006, 2, 'SET-M002-001', '2026-12-05', '2026-12-05', '350.00', '4.00', '346.00', 'PAID'),
      (1091, 3, 'SET-FIXTURE-091', '2026-12-05', NULL, '1.00', '0.00', '1.00', 'PENDING');
  `);
  return {
    execute: (sql, params) => [fixture.prepare(sql).all(...params)],
    end: () => fixture.close()
  };
}

before(async () => {
  db = live ? getPool() : fixtureDatabase();
  server = createApp(db).listen(0, "127.0.0.1");
  await once(server, "listening");
  baseUrl = `http://127.0.0.1:${server.address().port}/api`;
});

after(async () => {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
  await db?.end();
});

async function get(path, expectedStatus = 200) {
  const response = await fetch(baseUrl + path);
  const body = await response.json();
  assert.equal(response.status, expectedStatus, JSON.stringify(body));
  return body;
}

test("Express health check responds", async () => {
  assert.equal((await get("/health")).status, "ok");
});

test("transaction listing is merchant-scoped and keeps dates and amounts as strings", async () => {
  const { transactions } = await get("/transactions?merchantId=2");
  assert.ok(transactions.length > 0);
  assert.ok(transactions.every((row) => row.merchantId === 2));
  const row = transactions.find((record) => record.transactionId === 16);
  assert.equal(row.amount, "150.00");
  assert.equal(row.transactionTime, "2026-12-05 09:10:00");
});

test("combines reference, status, channel and inclusive date filters", async () => {
  const result = await get("/transactions?merchantId=1&search=M001-001&status=SUCCESS&channel=NETS+QR&startDate=2026-12-02&endDate=2026-12-02");
  assert.deepEqual(result.transactions.map((row) => row.transactionId), [1]);
  for (const filter of ["status=FAILED", "channel=Cards", "startDate=2026-12-03", "endDate=2026-12-01"]) {
    const { transactions } = await get(`/transactions?merchantId=1&search=M001-001&${filter}`);
    assert.deepEqual(transactions, [], filter);
  }
});

test("paginates newest first and preserves the total on out-of-range pages", async () => {
  const first = await get("/transactions?merchantId=1&pageSize=1");
  const second = await get("/transactions?merchantId=1&pageSize=1&page=2");
  const empty = await get("/transactions?merchantId=1&pageSize=1&page=4294967295");
  assert.equal(first.transactions.length, 1);
  assert.equal(second.transactions.length, 1);
  const [newest, next] = [first.transactions[0], second.transactions[0]];
  assert.ok(newest.transactionTime > next.transactionTime ||
    (newest.transactionTime === next.transactionTime && newest.transactionId > next.transactionId));
  assert.deepEqual(second.pagination, { ...first.pagination, page: 2 });
  assert.deepEqual(empty.transactions, []);
  assert.deepEqual(empty.pagination, { ...first.pagination, page: 4_294_967_295 });
  assert.equal(first.pagination.totalPages, first.pagination.total);
});

test("rejects invalid merchant IDs on all three reads", async () => {
  for (const route of ["/transactions", "/transactions/1", "/settlements"]) {
    for (const query of ["", "?merchantId=0", "?merchantId=-1", "?merchantId=1.2",
      "?merchantId=4294967296", "?merchantId=1&merchantId=2"]) {
      await get(route + query, 400);
    }
  }
});

test("rejects invalid list options", async () => {
  for (const filter of ["startDate=2026-11-31", "endDate=2026-02-29", "endDate=2026-01-01&startDate=2026-01-02",
    "page=0", "page=2.5", "pageSize=101", "pageSize=1&pageSize=2", "status=PAID", "channel=Cash", "sort=amount"]) {
    await get(`/transactions?merchantId=1&${filter}`, 400);
  }
});

test("treats SQL-like text and LIKE wildcards as literal search input", async () => {
  for (const input of ["' OR '1'='1", "%", "_", "!"]) {
    const result = await get(`/transactions?merchantId=1&search=${encodeURIComponent(input)}`);
    assert.deepEqual(result.transactions, []);
  }
});

test("returns transaction detail with separate payment and settlement statuses", async () => {
  const { transaction } = await get("/transactions/1?merchantId=1");
  assert.equal(transaction.status, "SUCCESS");
  assert.equal(transaction.settlement.status, "PAID");
  assert.equal(transaction.settlement.settlementId, transaction.settlementId);
  assert.equal(transaction.settlement.netAmount, "146.50");
  assert.equal((await get("/transactions/11?merchantId=1")).transaction.settlement, null);
});

test("invalid, missing and cross-merchant transaction IDs have the correct errors", async () => {
  await get("/transactions/no?merchantId=1", 400);
  await get("/transactions/4294967296?merchantId=1", 400);
  await get("/transactions/4294967295?merchantId=1", 404);
  await get("/transactions/1?merchantId=2", 404);
});

test("settlements are scoped and retain exact amounts and calendar dates", async () => {
  for (const merchantId of [1, 2]) {
    const { settlements } = await get(`/settlements?merchantId=${merchantId}`);
    assert.ok(settlements.length > 0);
    assert.ok(settlements.every((row) => row.merchantId === merchantId));
    assert.ok(settlements.every((row) => /^\d+\.\d{2}$/.test(row.netAmount)));
    assert.ok(settlements.every((row) => /^\d{4}-\d{2}-\d{2}$/.test(row.expectedDate)));
  }
  const { settlements } = await get("/settlements?merchantId=1");
  assert.equal(settlements.find((row) => row.settlementId === 1003).settledDate, null);
});

test("data outside the two demo merchant codes stays out of reads", { skip: live }, async () => {
  assert.deepEqual((await get("/transactions?merchantId=3")).transactions, []);
  assert.deepEqual((await get("/settlements?merchantId=3")).settlements, []);
  await get("/transactions/91?merchantId=3", 404);
  const list = await get("/transactions?merchantId=1&search=M001-090");
  assert.equal(list.transactions[0].settlementId, null);
  const { transaction } = await get("/transactions/90?merchantId=1");
  assert.equal(transaction.settlementId, null);
  assert.equal(transaction.settlement, null);
});
