import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { getPool } from "../config/db.js";
import {
  calendarDate, DEMO_MERCHANT_CODES, oneOf, PAYMENT_CHANNELS, positiveInteger,
  RequestError, TRANSACTION_STATUSES
} from "../validation.js";

const requiredColumns = [
  "merchant_id", "transaction_reference", "transaction_time",
  "payment_channel", "amount", "status"
];
const optionalColumn = "settlement_reference";
const maxRows = 1000;

function csvFields(line) {
  // Every field in this import has a single-line format.
  const field = /"((?:[^"]|"")*)"|([^",]*)/y;
  const values = [];
  while (true) {
    const match = field.exec(line);
    if (!match) throw new RequestError("Malformed CSV field.");

    values.push(match[1]?.replace(/""/g, '"') ?? match[2]);
    if (field.lastIndex === line.length) return values;
    if (line[field.lastIndex] !== ",") throw new RequestError("Malformed CSV field.");
    field.lastIndex++;
  }
}

function transactionTime(value) {
  const match = /^([1-9]\d{3}-\d{2}-\d{2}) (?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.exec(value);
  if (!match) throw new RequestError("transaction_time must use YYYY-MM-DD HH:mm:ss.");
  calendarDate(match[1], "transaction_time");
  return value;
}

function transactionAmount(value) {
  const match = /^(0|[1-9]\d{0,9})(?:\.(\d{1,2}))?$/.exec(value);
  if (!match || /^0(?:\.0{1,2})?$/.test(value)) {
    throw new RequestError("amount must be positive with up to 10 integer and 2 decimal digits.");
  }
  return `${match[1]}.${(match[2] ?? "").padEnd(2, "0")}`;
}

export function parseSyntheticCsv(csv) {
  const lines = csv.replace(/^\uFEFF/, "").replace(/\r?\n$/, "").split(/\r?\n/);
  const columns = csvFields(lines[0]);
  if (new Set(columns).size !== columns.length ||
      requiredColumns.some((column) => !columns.includes(column)) ||
      columns.some((column) => column !== optionalColumn && !requiredColumns.includes(column))) {
    throw new RequestError(`CSV requires ${requiredColumns.join(", ")}. ${optionalColumn} is optional.`);
  }
  if (lines.length < 2 || lines.length > maxRows + 1) {
    throw new RequestError(`CSV must contain 1 to ${maxRows} data rows.`);
  }

  const seen = new Set();
  return lines.slice(1).map((line, index) => {
    try {
      const fields = csvFields(line);
      if (fields.length !== columns.length) throw new RequestError("Incorrect number of CSV fields.");
      const row = Object.fromEntries(columns.map((name, column) => [name, fields[column]]));
      const reference = row.transaction_reference;
      if (!/^TXN-DEMO-[A-Z0-9][A-Z0-9-]{0,30}$/.test(reference)) {
        throw new RequestError("transaction_reference must start with TXN-DEMO- and use uppercase letters, digits or hyphens.");
      }
      if (seen.has(reference)) throw new RequestError(`Duplicate transaction reference ${reference}.`);
      seen.add(reference);

      const settlementReference = row.settlement_reference || null;
      if (settlementReference && !/^[A-Z0-9][A-Z0-9-]{0,39}$/.test(settlementReference)) {
        throw new RequestError("settlement_reference must use uppercase letters, digits or hyphens.");
      }
      return {
        merchantId: positiveInteger(row.merchant_id, "merchant_id"),
        transactionReference: reference,
        transactionTime: transactionTime(row.transaction_time),
        paymentChannel: oneOf(row.payment_channel, "payment_channel", PAYMENT_CHANNELS),
        amount: transactionAmount(row.amount),
        status: oneOf(row.status, "status", TRANSACTION_STATUSES),
        settlementReference
      };
    } catch (error) {
      if (!(error instanceof RequestError)) throw error;
      throw new RequestError(`CSV row ${index + 2}. ${error.message}`);
    }
  });
}

function placeholders(values) {
  return values.map(() => "?").join(", ");
}

async function checkDatabase(db, rows, apply) {
  const lock = apply ? "FOR SHARE" : "";
  const merchantIds = [...new Set(rows.map((row) => row.merchantId))];
  const [merchants] = await db.execute(`
    SELECT merchant_id AS merchantId FROM merchants
    WHERE merchant_id IN (${placeholders(merchantIds)}) AND merchant_code IN (?, ?)
    ${lock}
  `, [...merchantIds, ...DEMO_MERCHANT_CODES]);
  const foundMerchants = new Set(merchants.map((row) => row.merchantId));

  const references = rows.map((row) => row.transactionReference);
  const [duplicates] = await db.execute(`
    SELECT transaction_id FROM transactions
    WHERE transaction_reference IN (${placeholders(references)})
    LIMIT 1
  `, references);
  if (duplicates.length) throw new RequestError("A transaction reference already exists in the database.");

  const settlementReferences = [...new Set(rows.map((row) => row.settlementReference).filter(Boolean))];
  const settlementsByReference = new Map();
  if (settlementReferences.length) {
    const [settlements] = await db.execute(`
      SELECT settlement_id AS settlementId, merchant_id AS merchantId, settlement_reference AS reference
      FROM settlements WHERE settlement_reference IN (${placeholders(settlementReferences)})
      ${lock}
    `, settlementReferences);
    for (const settlement of settlements) {
      settlementsByReference.set(settlement.reference.toUpperCase(), settlement);
    }
  }

  return rows.map((row, index) => {
    if (!foundMerchants.has(row.merchantId)) {
      throw new RequestError(`CSV row ${index + 2}. merchant_id must identify a seeded demo merchant.`);
    }
    const settlement = settlementsByReference.get(row.settlementReference);
    if (row.settlementReference && settlement?.merchantId !== row.merchantId) {
      throw new RequestError(`CSV row ${index + 2}. Settlement reference must belong to the selected demo merchant.`);
    }
    return { ...row, settlementId: settlement?.settlementId ?? null };
  });
}

function checkMode(mode, env) {
  if (mode !== "--dry-run" && mode !== "--apply") {
    throw new RequestError("Use --dry-run or --apply and supply a CSV path.");
  }
  if (env.NODE_ENV === "production" ||
      (mode === "--apply" && env.ALLOW_LOCAL_DEMO_WRITES !== "true")) {
    throw new RequestError("Use local development and set ALLOW_LOCAL_DEMO_WRITES=true for --apply.");
  }
}

export async function importSyntheticTransactions(db, csv, mode, env = process.env) {
  checkMode(mode, env);
  const rows = parseSyntheticCsv(csv);
  if (mode === "--dry-run") return checkDatabase(db, rows, false);

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const validated = await checkDatabase(conn, rows, true);
    await conn.execute(`
      INSERT INTO transactions
        (merchant_id, settlement_id, transaction_reference, transaction_time, payment_channel, amount, status)
      VALUES ${validated.map(() => "(?, ?, ?, ?, ?, ?, ?)").join(", ")}
    `, validated.flatMap((row) => [
      row.merchantId, row.settlementId, row.transactionReference, row.transactionTime,
      row.paymentChannel, row.amount, row.status
    ]));
    await conn.commit();
    return validated;
  } catch (error) {
    await conn.rollback();
    if (error.code === "ER_DUP_ENTRY") {
      throw new RequestError("A transaction reference already exists in the database.");
    }
    throw error;
  } finally {
    conn.release();
  }
}

async function main() {
  let pool;
  try {
    const [mode, file, ...extra] = process.argv.slice(2);
    if (!file || extra.length) throw new RequestError("Use --dry-run or --apply and supply one CSV path.");
    checkMode(mode, process.env);

    const csv = await readFile(file, "utf8");
    pool = getPool();
    const rows = await importSyntheticTransactions(pool, csv, mode);
    if (mode === "--dry-run") {
      console.table(rows);
      console.log(`Dry run validated ${rows.length} synthetic transactions without inserting any rows.`);
    } else {
      console.log(`Imported ${rows.length} synthetic transactions.`);
    }
  } catch (error) {
    if (error instanceof RequestError) {
      console.error(error.message);
    } else {
      const code = /^[A-Z][A-Z0-9_]*$/.test(error.code) ? error.code : "UNKNOWN";
      console.error(`Import failed (${code}). Verify the CSV and database readiness before retrying.`);
    }
    process.exitCode = 1;
  } finally {
    if (pool) await pool.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
