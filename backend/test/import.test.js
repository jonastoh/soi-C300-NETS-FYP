import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { importSyntheticTransactions, parseSyntheticCsv } from "../scripts/import-synthetic-transactions.js";

const header = "merchant_id,transaction_reference,transaction_time,payment_channel,amount,status,settlement_reference";
const first = '1,TXN-DEMO-TEST-001,2026-12-09 09:00:00,"NETS QR",12.5,SUCCESS,';
const second = "2,TXN-DEMO-TEST-002,2026-12-09 10:15:00,NETS Click,34.90,PENDING,";
const csv = `${header}\r\n${first}\r\n${second}\r\n`;
const writesEnabled = { NODE_ENV: "development", ALLOW_LOCAL_DEMO_WRITES: "true" };

function databaseStub({ merchantIds = [1, 2], duplicates = [], settlements = [], insertError } = {}) {
  const calls = [];
  const statements = [];
  function execute(sql, params) {
    statements.push({ sql, params });
    const statement = sql.trim();
    if (statement.startsWith("INSERT INTO transactions")) {
      calls.push("insert");
      if (insertError) throw insertError;
      return [{}];
    }
    if (statement.includes("FROM merchants")) return [merchantIds.map((merchantId) => ({ merchantId }))];
    if (statement.includes("FROM transactions")) return [duplicates];
    if (statement.includes("FROM settlements")) return [settlements];
    assert.fail("Unexpected database query");
  }
  return {
    calls, statements, execute,
    getConnection: () => {
      calls.push("connect");
      return {
        execute,
        beginTransaction: () => calls.push("begin"),
        commit: () => calls.push("commit"),
        rollback: () => calls.push("rollback"),
        release: () => calls.push("release")
      };
    }
  };
}

test("parses the example and preserves two decimal places across all five demo channels", async () => {
  const example = await readFile(new URL("../scripts/examples/synthetic-transactions.csv", import.meta.url), "utf8");
  assert.deepEqual(parseSyntheticCsv(example).map((row) => row.paymentChannel),
    ["NETS QR", "NETS Click", "eNETS", "Cards", "SGQR"]);
  assert.equal(parseSyntheticCsv(`\uFEFF${csv}`)[0].amount, "12.50");
  const withoutSettlement = `${header.replace(",settlement_reference", "")}\n${first.slice(0, -1)}`;
  assert.equal(parseSyntheticCsv(withoutSettlement)[0].settlementReference, null);
});

test("rejects bad headers, extra fields and invalid transaction values", () => {
  assert.throws(() => parseSyntheticCsv(`merchant_id,amount\n1,12.5`), /CSV requires/);
  assert.throws(() => parseSyntheticCsv(`${header}\n${first},extra`), /number of CSV fields/);
  for (const [from, to, message] of [
    ["1,", "1.1,", /merchant_id/],
    ["TXN-DEMO-TEST-001", "TXN-M001-001", /transaction_reference/],
    ["2026-12-09", "2026-02-29", /valid date/],
    ["09:00:00", "24:00:00", /transaction_time/],
    ['"NETS QR"', '"NETS QR', /Malformed CSV/],
    ['"NETS QR"', "Cash", /payment_channel/],
    ["12.5", "0", /amount/],
    ["12.5", "9.999", /amount/],
    ["12.5", "10000000000.00", /amount/],
    ["SUCCESS", "PAID", /status/],
    ["SUCCESS,", "SUCCESS,invalid/refer", /settlement_reference/]
  ]) {
    assert.throws(() => parseSyntheticCsv(`${header}\n${first.replace(from, to)}`), message);
  }
});

test("rejects duplicate references in the same CSV and in the database", async () => {
  assert.throws(() => parseSyntheticCsv(`${header}\n${first}\n${first}`), /CSV row 3.*Duplicate/);
  const db = databaseStub({ duplicates: [{ transaction_id: 55 }] });
  await assert.rejects(importSyntheticTransactions(db, csv, "--dry-run", {}), /already exists in the database/);
  assert.deepEqual(db.calls, []);
});

test("dry run validates database ownership without opening a write transaction", async () => {
  const db = databaseStub({ settlements: [{ settlementId: 1001, merchantId: 1, reference: "SET-M001-001" }] });
  const rows = await importSyntheticTransactions(db, `${header}\n${first}SET-M001-001`, "--dry-run", {});
  assert.equal(rows[0].settlementId, 1001);
  assert.ok(db.statements.every(({ sql }) => sql.trim().startsWith("SELECT") && !sql.includes("FOR SHARE")));
  assert.deepEqual(db.calls, []);

  await assert.rejects(importSyntheticTransactions(db, `${header}\n${second}SET-M001-001`, "--dry-run", {}), /Settlement reference/);
  await assert.rejects(importSyntheticTransactions(db, `${header}\n${second}SET-M002-999`, "--dry-run", {}), /Settlement reference/);
  await assert.rejects(importSyntheticTransactions(databaseStub({ merchantIds: [1] }), csv, "--dry-run", {}), /seeded demo merchant/);
});

test("apply requires the explicit write permission and refuses production mode", async () => {
  const db = databaseStub();
  await assert.rejects(importSyntheticTransactions(db, csv, "--apply", {}), /ALLOW_LOCAL_DEMO_WRITES/);
  await assert.rejects(importSyntheticTransactions(db, csv, "--apply", { ...writesEnabled, NODE_ENV: "production" }), /local development/);
  await assert.rejects(importSyntheticTransactions(db, csv, undefined, writesEnabled), /--dry-run or --apply/);
  assert.deepEqual(db.calls, []);
  assert.deepEqual(db.statements, []);
});

test("explicit apply binds one insert batch and commits once", async () => {
  const db = databaseStub();
  await importSyntheticTransactions(db, csv, "--apply", writesEnabled);
  assert.deepEqual(db.calls, ["connect", "begin", "insert", "commit", "release"]);
  const { sql, params } = db.statements.at(-1);
  assert.equal(sql.match(/\?/g).length, 14);
  assert.deepEqual(params.slice(0, 7), [1, null, "TXN-DEMO-TEST-001", "2026-12-09 09:00:00", "NETS QR", "12.50", "SUCCESS"]);
});

test("an insert failure rolls back the batch and releases the connection", async () => {
  const insertError = Object.assign(new Error("Duplicate"), { code: "ER_DUP_ENTRY" });
  const db = databaseStub({ insertError });
  await assert.rejects(importSyntheticTransactions(db, csv, "--apply", writesEnabled), /already exists in the database/);
  assert.deepEqual(db.calls, ["connect", "begin", "insert", "rollback", "release"]);
});
