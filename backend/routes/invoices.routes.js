import { Router } from "express";
import { getInvoice, listInvoices } from "../services/invoices.service.js";
import { invoicePdf } from "../services/merchant-documents.js";
import { merchantQuery, positiveInteger, RequestError } from "../validation.js";

export function invoicesRouter(db) {
  const router = Router();

  async function invoiceFor(req) {
    const merchantId = merchantQuery(req.query);
    const invoiceId = positiveInteger(req.params.invoiceId, "invoiceId");
    const invoice = await getInvoice(db, merchantId, invoiceId);
    if (!invoice) throw new RequestError("Invoice not found.", 404);
    return invoice;
  }

  router.get("/", async (req, res) => {
    const merchantId = merchantQuery(req.query);
    res.json({ invoices: await listInvoices(db, merchantId) });
  });
  router.get("/:invoiceId", async (req, res) => {
    res.json({ invoice: await invoiceFor(req) });
  });
  router.get("/:invoiceId/download", async (req, res) => {
    const invoice = await invoiceFor(req);
    const pdf = await invoicePdf(invoice);
    res.set("Cache-Control", "no-store").attachment(`synthetic-invoice-${invoice.invoiceId}.pdf`).send(pdf);
  });

  return router;
}
