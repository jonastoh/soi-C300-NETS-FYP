import { DEMO_MERCHANT_CODES } from "../validation.js";
import { merchantScope } from "./settlements.service.js";

const invoiceSelect = `
  SELECT i.invoice_id AS invoiceId, i.merchant_id AS merchantId, i.invoice_number AS invoiceNumber,
         i.invoice_type AS invoiceType, i.period_start AS periodStart, i.period_end AS periodEnd,
         i.issue_date AS issueDate, i.due_date AS dueDate, i.amount_due AS amountDue, i.status
  FROM invoices AS i
  JOIN merchants AS m ON m.merchant_id = i.merchant_id
  WHERE ${merchantScope}
`;

export async function listInvoices(db, merchantId) {
  const [rows] = await db.execute(
    `${invoiceSelect} ORDER BY i.issue_date DESC, i.invoice_id DESC`,
    [merchantId, ...DEMO_MERCHANT_CODES]
  );
  return rows;
}

export async function getInvoice(db, merchantId, invoiceId) {
  const [rows] = await db.execute(
    `${invoiceSelect} AND i.invoice_id = ?`,
    [merchantId, ...DEMO_MERCHANT_CODES, invoiceId]
  );
  return rows[0] ?? null;
}
