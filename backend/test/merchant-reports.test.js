import assert from "node:assert/strict";
import { once } from "node:events";
import { request as httpRequest } from "node:http";
import { after, before, test } from "node:test";
import { inflateSync } from "node:zlib";
import { getPool } from "../config/db.js";
import { createApp } from "../server.js";
import { portalFixture } from "./portalFixture.js";

const live = process.env.TEST_LIVE_DB === "true";
let db;
let api;
let missingTablesApi;
let missingTablesFixture;
let liveStatementsInstalled;

async function start(database) {
  const server = createApp(database).listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}/api`;
  return {
    base,
    request: (path, options) => fetch(base + path, options),
    close: () => new Promise((resolve) => server.close(resolve))
  };
}

before(async () => {
  db = live ? getPool() : portalFixture();
  api = await start(db);
  if (live) {
    const response = await api.request("/statements?merchantId=1");
    liveStatementsInstalled = response.ok;
    await response.json();
  } else {
    missingTablesFixture = portalFixture({ statementsInstalled: false });
    missingTablesApi = await start(missingTablesFixture);
  }
});
after(async () => {
  await missingTablesApi?.close();
  missingTablesFixture?.end();
  await api?.close();
  await db?.end();
});

async function json(path, expectedStatus = 200, options, source = api) {
  const response = await source.request(path, options);
  const body = await response.json();
  assert.equal(response.status, expectedStatus, JSON.stringify(body));
  return body;
}

const draft = { merchant_name: "Updated in fixture", business_type: "Demo retail" };
function put(body, headers = {}) {
  return {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body)
  };
}

function pdfText(pdf) {
  const content = pdf.toString("latin1");
  const lines = [];
  for (const stream of content.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) {
    const decoded = inflateSync(Buffer.from(stream[1], "latin1")).toString("ascii");
    for (const line of decoded.matchAll(/\[([^\]]+)\]\s*TJ/g)) {
      lines.push([...line[1].matchAll(/<([a-f\d]+)>/gi)]
        .map((token) => Buffer.from(token[1], "hex").toString("latin1")).join(""));
    }
  }
  return lines.join("\n");
}

async function download(path, filename) {
  const response = await api.request(path);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "application/pdf");
  assert.equal(response.headers.get("content-disposition").replaceAll('"', ""), `attachment; filename=${filename}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  assert.match(bytes.toString("ascii", 0, 8), /^%PDF-/);
  return pdfText(bytes);
}

test("invoice lists and details retain merchant scope, original dates and exact amounts", async () => {
  for (const [merchantId, amountDue] of [[1, "16.80"], [2, "24.60"]]) {
    const { invoices } = await json(`/invoices?merchantId=${merchantId}`);
    assert.ok(invoices.every((invoice) => invoice.merchantId === merchantId));
    const invoice = invoices.find((row) => row.invoiceId === merchantId);
    assert.equal(invoice.amountDue, amountDue);
    assert.equal(invoice.periodStart, "2026-11-01");
    assert.equal(invoice.dueDate, "2026-12-17");
    assert.deepEqual(await json(`/invoices/${merchantId}?merchantId=${merchantId}`), { invoice });
  }
});

test("invoice endpoints reject invalid IDs and cross-merchant details and downloads", async () => {
  await json("/invoices", 400);
  await json("/invoices?merchantId=1&merchantId=2", 400);
  await json("/invoices/0?merchantId=1", 400);
  await json("/invoices/4294967296/download?merchantId=1", 400);
  await json("/invoices/1?merchantId=2", 404);
  await json("/invoices/2/download?merchantId=1", 404);
  await json("/invoices/4294967295?merchantId=1", 404);
});

test("invoice PDF has the synthetic label and stored invoice values", async () => {
  const text = await download("/invoices/1/download?merchantId=1", "synthetic-invoice-1.pdf");
  assert.match(text, /SYNTHETIC DEMO INVOICE/);
  assert.match(text, /INV-DEMO-2026-11-M001/);
  assert.match(text, /SGD 16\.80/);
  assert.match(text, /2026-12-17/);
});

test("merchant list exposes the two demo profiles and supports detail lookup", async () => {
  const { merchants } = await json("/merchants");
  assert.deepEqual(merchants.map((merchant) => merchant.merchantCode), ["DEMO-M001", "DEMO-M002"]);
  for (const merchant of merchants) {
    assert.ok(merchant.merchantName && merchant.businessType);
    const detail = await json(`/merchants/${merchant.merchantId}`);
    assert.deepEqual(detail.merchant, merchant);
    assert.equal(typeof detail.profileWritesEnabled, "boolean");
  }
  await json("/merchants/foo", 400);
  await json("/merchants/1?merchantId=2", 400);
  await json("/merchants/3", 404);
});

test("statement routes return setup-required if missing and leave invoices available", async (t) => {
  if (liveStatementsInstalled) return t.skip("Statement tables are already installed.");
  const source = live ? api : missingTablesApi;
  const response = await source.request("/statements?merchantId=1");
  assert.equal(response.status, 503);
  assert.equal((await response.json()).code, "STATEMENT_SETUP_REQUIRED");
  for (const path of ["/statements/1?merchantId=1", "/statements/1/download?merchantId=1"]) {
    assert.equal((await json(path, 503, undefined, source)).code, "STATEMENT_SETUP_REQUIRED");
  }
  assert.equal((await json("/invoices/1?merchantId=1", 200, undefined, source)).invoice.amountDue, "16.80");
  await json("/statements?merchantId=0", 400, undefined, source);
});

test("installed statement data is independent and merchant-scoped", async (t) => {
  if (live && !liveStatementsInstalled) return t.skip("Statement tables are not installed.");
  const { statements } = await json("/statements?merchantId=1");
  const first = statements.find((row) => row.statementReference === "STM-DEMO-M001-2026-12-A");
  assert.equal(first.entryCount, 2);
  assert.ok(statements.every((row) => row.merchantId === 1));
  const { statement } = await json(`/statements/${first.statementId}?merchantId=1`);
  assert.equal(statement.periodEnd, "2026-12-05");
  assert.deepEqual(statement.entries.map((entry) => entry.reportedFeesAmount), ["2.10", "4.20"]);
  assert.match(statement.entries[1].fixtureNote, /Synthetic mismatch/);
  if (!live) assert.deepEqual((await json("/statements/4?merchantId=1")).statement.entries, []);
  const second = (await json("/statements?merchantId=2")).statements
    .find((row) => row.statementReference === "STM-DEMO-M002-2026-12-A");
  assert.equal((await json(`/statements/${second.statementId}?merchantId=2`)).statement.entries[0].reportedNetAmount, "346.00");
  assert.deepEqual((await json("/statements?merchantId=3")).statements, []);
  await json("/statements/0?merchantId=1", 400);
  await json(`/statements/${first.statementId}?merchantId=2`, 404);
  await json(`/statements/${first.statementId}/download?merchantId=2`, 404);
});

test("statement PDF contains the synthetic label and reported values", async (t) => {
  if (live && !liveStatementsInstalled) return t.skip("Statement tables are not installed.");
  const { statements } = await json("/statements?merchantId=1");
  const { statementId } = statements.find((row) => row.statementReference === "STM-DEMO-M001-2026-12-A");
  const text = await download(`/statements/${statementId}/download?merchantId=1`, `synthetic-statement-${statementId}.pdf`);
  assert.match(text, /SYNTHETIC DEMO SETTLEMENT STATEMENT/);
  assert.match(text, /SET-M001-002/);
  assert.match(text, /SGD 4\.20/);
  assert.match(text, /SGD 213\.95/);
  assert.match(text, /Synthetic mismatch/);
});

test("profile writes require development, an explicit flag and a local origin", { skip: live }, async (t) => {
  const { NODE_ENV, ALLOW_LOCAL_DEMO_WRITES } = process.env;
  t.after(() => {
    if (NODE_ENV === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = NODE_ENV;
    if (ALLOW_LOCAL_DEMO_WRITES === undefined) delete process.env.ALLOW_LOCAL_DEMO_WRITES;
    else process.env.ALLOW_LOCAL_DEMO_WRITES = ALLOW_LOCAL_DEMO_WRITES;
  });
  process.env.NODE_ENV = "development";
  process.env.ALLOW_LOCAL_DEMO_WRITES = "false";
  assert.equal((await json("/merchants/1")).profileWritesEnabled, false);
  assert.equal((await json("/merchants/1", 403, put(draft))).code, "DEMO_WRITES_DISABLED");
  process.env.NODE_ENV = "production";
  process.env.ALLOW_LOCAL_DEMO_WRITES = "true";
  await json("/merchants/1", 403, put(draft));
  process.env.NODE_ENV = "development";
  await json("/merchants/1", 403, put(draft, { Origin: "http://outside.example" }));
  const nonLocalHostStatus = await new Promise((resolve, reject) => {
    const req = httpRequest(api.base + "/merchants/1", put(draft, { Host: "outside.example" }), (response) => {
      response.resume();
      resolve(response.statusCode);
    });
    req.on("error", reject);
    req.end(JSON.stringify(draft));
  });
  assert.equal(nonLocalHostStatus, 403);
  assert.equal((await json("/merchants/1")).merchant.merchantName, "Demo Kopitiam");
});

test("local demo mode validates profile fields and saves only a demo merchant fixture", { skip: live }, async (t) => {
  const { NODE_ENV, ALLOW_LOCAL_DEMO_WRITES } = process.env;
  t.after(() => {
    if (NODE_ENV === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = NODE_ENV;
    if (ALLOW_LOCAL_DEMO_WRITES === undefined) delete process.env.ALLOW_LOCAL_DEMO_WRITES;
    else process.env.ALLOW_LOCAL_DEMO_WRITES = ALLOW_LOCAL_DEMO_WRITES;
  });
  process.env.NODE_ENV = "development";
  process.env.ALLOW_LOCAL_DEMO_WRITES = "true";
  assert.equal((await json("/merchants/1")).profileWritesEnabled, true);
  for (const body of [{ ...draft, merchant_id: 2 }, { ...draft, merchant_code: "DEMO-M002" },
    { ...draft, contact: "invalid" }, { ...draft, merchant_name: " " }, { ...draft, merchant_name: "x".repeat(121) },
    { ...draft, business_type: "x".repeat(71) }, { ...draft, business_type: "a\nb" }, { business_type: "Demo" }]) {
    await json("/merchants/1", 400, put(body));
  }
  await json("/merchants/1", 400, { ...put(draft), body: "{" });
  await json("/merchants/1", 415, put(draft, { "Content-Type": "text/plain" }));
  await json("/merchants/3", 404, put(draft));
  const { merchant } = await json("/merchants/1", 200, put({ ...draft, merchant_name: "  Updated in fixture  " }));
  assert.deepEqual(merchant, {
    merchantId: 1, merchantCode: "DEMO-M001", merchantName: "Updated in fixture", businessType: "Demo retail"
  });
  assert.deepEqual((await json("/merchants/1")).merchant, merchant);
  assert.equal((await json("/merchants/2")).merchant.merchantName, "Demo Boutique");
});
