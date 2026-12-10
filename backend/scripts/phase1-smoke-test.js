import { DEMO_MERCHANT_CODES, PAYMENT_CHANNELS, TRANSACTION_STATUSES } from "../validation.js";

const defaultUrl = "http://127.0.0.1:5000";
const date = /^\d{4}-\d{2}-\d{2}$/;
const settlementStatuses = ["PAID", "PENDING", "DELAYED"];

class CheckFailure extends Error {}

class Blocked extends Error {
  constructor(message, expected = false) {
    super(message);
    this.expected = expected;
  }
}

function expect(condition, message) {
  if (!condition) throw new CheckFailure(message);
}

function localOrigin(input) {
  try {
    const url = new URL(input);
    if (url.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) &&
        url.pathname === "/" && !url.username && !url.password && !url.search && !url.hash) {
      return url.origin;
    }
  } catch {
    // Report invalid input without echoing a URL that might contain credentials.
  }
  throw new CheckFailure("Supply an HTTP loopback server URL with an optional port.");
}

function merchantPath(path, merchantId, filters = {}) {
  return `${path}?${new URLSearchParams({ merchantId, ...filters })}`;
}

function scoped(rows, merchantId) {
  return Array.isArray(rows) && rows.every((row) => row?.merchantId === merchantId);
}

function exactAmount(amount) {
  return typeof amount === "string" && /^-?\d+\.\d{2}$/.test(amount);
}

function validProfile(merchant) {
  return Number.isInteger(merchant?.merchantId) && merchant.merchantId > 0 &&
    DEMO_MERCHANT_CODES.includes(merchant.merchantCode) &&
    typeof merchant.merchantName === "string" && merchant.merchantName.trim() &&
    typeof merchant.businessType === "string" && merchant.businessType.trim();
}

function checkError(body, code) {
  expect(typeof body?.error === "string" && Object.keys(body).every((key) => ["error", "code"].includes(key)),
    "Expected a minimal JSON error without internal fields.");
  if (code) expect(body.code === code, `Expected error code ${code}.`);
}

async function run(origin) {
  const totals = { pass: 0, fail: 0, blocked: 0 };
  let requiredBlocked = false;
  let merchants;
  let invoices;
  let statements;

  console.log(`Phase 1 smoke test for ${origin}`);

  async function check(name, test) {
    try {
      await test();
      totals.pass++;
      console.log(`PASS    ${name}`);
    } catch (error) {
      if (error instanceof Blocked) {
        totals.blocked++;
        requiredBlocked ||= !error.expected;
        console.log(`BLOCKED ${name} — ${error.message}`);
        return;
      }
      totals.fail++;
      const detail = error instanceof CheckFailure ? error.message : "Unexpected check error.";
      console.error(`FAIL    ${name} — ${detail}`);
    }
  }

  async function request(path, options) {
    try {
      return await fetch(`${origin}/api${path}`, {
        ...options, redirect: "error", signal: AbortSignal.timeout(8000)
      });
    } catch {
      throw new Blocked("No HTTP response from the local backend. Check that it is running and reachable.");
    }
  }

  async function readJson(path, options) {
    const response = await request(path, options);
    const body = await response.json().catch(() => null);
    if (response.status === 503 && body?.code !== "STATEMENT_SETUP_REQUIRED") {
      throw new Blocked("The backend reported an unavailable data source. Check MySQL separately with test:db.");
    }
    expect(body && typeof body === "object", "Expected a JSON response.");
    return { status: response.status, body };
  }

  async function json(path, expectedStatus = 200, options) {
    const { status, body } = await readJson(path, options);
    expect(status === expectedStatus, `Expected HTTP ${expectedStatus}, received ${status}.`);
    return body;
  }

  async function pdf(path) {
    const response = await request(path);
    if (response.status === 503) {
      await response.body?.cancel();
      throw new Blocked("The PDF data source is unavailable.");
    }
    expect(response.ok && response.headers.get("content-type") === "application/pdf" &&
      response.headers.get("content-disposition")?.startsWith("attachment"), "Expected a downloadable PDF.");
    const prefix = Buffer.from(await response.arrayBuffer()).subarray(0, 5).toString("ascii");
    expect(prefix === "%PDF-", "Expected valid PDF file signature.");
  }

  function demoMerchants() {
    if (!merchants) throw new Blocked("The demo merchant list could not be verified.");
    return merchants;
  }

  await check("Express health (HTTP only)", async () => {
    expect((await json("/health")).status === "ok", "Expected Express health status ok.");
  });

  await check("MySQL-backed demo merchant list", async () => {
    const { merchants: rows } = await json("/merchants");
    expect(Array.isArray(rows) && rows.length === DEMO_MERCHANT_CODES.length && rows.every(validProfile) &&
      DEMO_MERCHANT_CODES.every((code) => rows.some((row) => row.merchantCode === code)) &&
      new Set(rows.map((row) => row.merchantId)).size === rows.length, "Expected two distinct demo merchants.");
    merchants = DEMO_MERCHANT_CODES.map((code) => rows.find((row) => row.merchantCode === code));
  });

  await check("Merchant profiles for both demo merchants", async () => {
    for (const { merchantId, merchantCode } of demoMerchants()) {
      const profile = await json(`/merchants/${merchantId}`);
      expect(validProfile(profile.merchant) && profile.merchant.merchantId === merchantId &&
        profile.merchant.merchantCode === merchantCode && typeof profile.profileWritesEnabled === "boolean",
      "Expected the selected profile and its demo-write capability.");
    }
  });

  await check("Transaction lists for both demo merchants", async () => {
    for (const { merchantId } of demoMerchants()) {
      const { transactions } = await json(merchantPath("/transactions", merchantId));
      expect(scoped(transactions, merchantId) && transactions.length > 0 && transactions.every((row) =>
        exactAmount(row.amount) && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(row.transactionTime) &&
        TRANSACTION_STATUSES.includes(row.status) && PAYMENT_CHANNELS.includes(row.paymentChannel)),
      "Expected scoped synthetic transaction records with exact amounts and stored timestamps.");
    }
  });

  await check("Transaction reference, status, channel and date filters", async () => {
    const [merchant] = demoMerchants();
    const filters = { search: "TXN-M001-001", status: "SUCCESS", channel: "NETS QR",
      startDate: "2026-12-02", endDate: "2026-12-02" };
    const { transactions } = await json(merchantPath("/transactions", merchant.merchantId, filters));
    expect(transactions?.length === 1 && transactions[0].transactionReference === filters.search &&
      transactions[0].status === filters.status && transactions[0].paymentChannel === filters.channel &&
      transactions[0].transactionTime.startsWith(filters.startDate), "Expected the matching seed transaction.");
    const excluded = await json(merchantPath("/transactions", merchant.merchantId, { ...filters, status: "FAILED" }));
    expect(excluded.transactions?.length === 0, "A conflicting status filter should exclude the record.");
  });

  await check("Transaction pagination and newest-first order", async () => {
    const [{ merchantId }] = demoMerchants();
    const first = await json(merchantPath("/transactions", merchantId, { page: 1, pageSize: 1 }));
    const second = await json(merchantPath("/transactions", merchantId, { page: 2, pageSize: 1 }));
    const [a, b] = [first.transactions?.[0], second.transactions?.[0]];
    expect(first.transactions?.length === 1 && second.transactions?.length === 1 &&
      first.pagination?.page === 1 && second.pagination?.page === 2 &&
      first.pagination?.pageSize === 1 && second.pagination?.pageSize === 1 &&
      first.pagination?.total === second.pagination?.total && first.pagination?.totalPages === first.pagination?.total,
    "Pagination did not return consistent page metadata.");
    expect(a.merchantId === merchantId && b.merchantId === merchantId &&
      (a.transactionTime > b.transactionTime || (a.transactionTime === b.transactionTime && a.transactionId > b.transactionId)),
    "Expected distinct transactions in newest-first order.");
  });

  await check("Transaction detail, linked settlement and merchant isolation", async () => {
    const [owner, other] = demoMerchants();
    const { transactions } = await json(merchantPath("/transactions", owner.merchantId, { search: "TXN-M001-001" }));
    const id = transactions?.[0]?.transactionId;
    expect(Number.isInteger(id) && id > 0, "The known seed transaction was not returned.");
    const { transaction } = await json(merchantPath(`/transactions/${id}`, owner.merchantId));
    expect(transaction?.merchantId === owner.merchantId && transaction.transactionId === id &&
      transaction.status === "SUCCESS" && transaction.settlement?.merchantId === owner.merchantId &&
      transaction.settlement?.settlementId === transaction.settlementId && transaction.settlement?.status === "PAID",
    "Expected the scoped transaction and its independent settlement status.");
    checkError(await json(merchantPath(`/transactions/${id}`, other.merchantId), 404));
  });

  await check("Settlement retrieval for both demo merchants", async () => {
    for (const { merchantId } of demoMerchants()) {
      const { settlements } = await json(merchantPath("/settlements", merchantId));
      expect(scoped(settlements, merchantId) && settlements.length > 0 && settlements.every((row) =>
        settlementStatuses.includes(row.status) && date.test(row.expectedDate) &&
        (row.settledDate === null || date.test(row.settledDate)) &&
        [row.grossAmount, row.feesAmount, row.netAmount].every(exactAmount)),
      "Expected scoped settlement batches with exact amounts and dates.");
    }
  });

  await check("Invoice listings, details and merchant isolation", async () => {
    const profiles = demoMerchants();
    const records = [];
    for (const { merchantId } of profiles) {
      const { invoices: rows } = await json(merchantPath("/invoices", merchantId));
      expect(scoped(rows, merchantId) && rows.length > 0 && rows.every((row) =>
        Number.isInteger(row.invoiceId) && row.invoiceId > 0 && exactAmount(row.amountDue) && date.test(row.periodStart) &&
        date.test(row.periodEnd) && date.test(row.issueDate) && date.test(row.dueDate)), "Expected scoped stored invoices.");
      const { invoice } = await json(merchantPath(`/invoices/${rows[0].invoiceId}`, merchantId));
      expect(invoice?.merchantId === merchantId && invoice.invoiceId === rows[0].invoiceId &&
        invoice.invoiceNumber === rows[0].invoiceNumber && invoice.amountDue === rows[0].amountDue,
      "Invoice detail did not match the listing.");
      records.push(invoice);
    }
    checkError(await json(merchantPath(`/invoices/${records[0].invoiceId}`, profiles[1].merchantId), 404));
    invoices = records;
  });

  await check("Synthetic invoice PDF responses", async () => {
    if (!invoices) throw new Blocked("Invoice records could not be verified.");
    for (const { invoiceId, merchantId } of invoices) {
      await pdf(merchantPath(`/invoices/${invoiceId}/download`, merchantId));
    }
  });

  await check("Statement listing or structured setup-required response", async () => {
    const lists = [];
    for (const { merchantId } of demoMerchants()) {
      const { status, body } = await readJson(merchantPath("/statements", merchantId));
      if (status === 503) {
        checkError(body, "STATEMENT_SETUP_REQUIRED");
        checkError(await json(merchantPath("/statements/1", merchantId), 503), "STATEMENT_SETUP_REQUIRED");
        checkError(await json(merchantPath("/statements/1/download", merchantId), 503), "STATEMENT_SETUP_REQUIRED");
        lists.push(null);
      } else {
        expect(status === 200 && scoped(body.statements, merchantId) && body.statements.every((row) =>
          Number.isInteger(row.statementId) && row.statementId > 0 && Number.isInteger(row.entryCount) &&
          row.entryCount >= 0 && date.test(row.periodStart) && date.test(row.periodEnd) && date.test(row.issueDate)),
        "Expected scoped statement headers or the documented HTTP 503 setup response.");
        lists.push(body.statements);
      }
    }
    expect(lists.every((rows) => rows === null) || lists.every(Array.isArray), "Statement table availability differed by merchant.");
    statements = lists;
  });

  await check("Installed statement details and PDF responses", async () => {
    if (!statements) throw new Blocked("The statement list could not be verified.");
    if (statements[0] === null) {
      throw new Blocked("STATEMENT_SETUP_REQUIRED. Apply the reviewed statement migration manually before live verification.", true);
    }
    if (statements.some((rows) => rows.length === 0)) {
      throw new Blocked("Statement tables are available, but a demo merchant has no statement to verify.");
    }
    for (const [header] of statements) {
      const path = `/statements/${header.statementId}`;
      const { statement } = await json(merchantPath(path, header.merchantId));
      expect(statement?.merchantId === header.merchantId && statement.statementId === header.statementId &&
        statement.statementReference === header.statementReference && Array.isArray(statement.entries) &&
        statement.entries.length === header.entryCount && statement.entries.every((entry) =>
          [entry.reportedGrossAmount, entry.reportedFeesAmount, entry.reportedNetAmount].every(exactAmount)),
      "Expected the scoped statement and its independently reported entry amounts.");
      await pdf(merchantPath(path + "/download", header.merchantId));
    }
    const [first, second] = statements;
    checkError(await json(merchantPath(`/statements/${first[0].statementId}`, second[0].merchantId), 404));
  });

  await check("Disabled profile write gate (no update payload)", async () => {
    const merchantId = merchants?.[0]?.merchantId ?? 1;
    // Non-JSON and bodyless, so the API cannot apply an update even if writes are enabled.
    const { status, body } = await readJson(`/merchants/${merchantId}`, {
      method: "PUT", headers: { "Content-Type": "text/plain" }
    });
    if (status === 415) throw new Blocked("Demo writes are enabled. Restart the backend with the write flag disabled.");
    expect(status === 403, `Expected HTTP 403, received ${status}.`);
    checkError(body, "DEMO_WRITES_DISABLED");
  });

  await check("HTTP validation errors and unknown route", async () => {
    checkError(await json("/transactions", 400));
    checkError(await json("/transactions?merchantId=1&startDate=2026-11-31", 400));
    checkError(await json("/transactions?merchantId=1&pageSize=101", 400));
    checkError(await json("/settlements?merchantId=0", 400));
    checkError(await json("/unregistered-phase1-route", 404));
  });

  console.log(`Total ${totals.pass} passed, ${totals.fail} failed, ${totals.blocked} blocked.`);
  if (totals.fail || requiredBlocked) process.exitCode = 1;
}

try {
  expect(process.argv.length <= 3, "Usage: node backend/scripts/phase1-smoke-test.js [loopback URL]");
  await run(localOrigin(process.argv[2] ?? defaultUrl));
} catch (error) {
  console.error(error instanceof CheckFailure ? error.message : "Unable to complete the smoke test.");
  process.exitCode = 1;
}
