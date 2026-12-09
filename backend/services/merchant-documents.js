import { PDFDocument } from "pdfkit";
import { buffer } from "node:stream/consumers";

function makePdf(title, writeBody) {
  const pdf = new PDFDocument({ size: "A4", margin: 48, info: { Title: title } });
  pdf.fillColor("#18233a").font("Helvetica-Bold").fontSize(17).text(title).moveDown();
  pdf.fillColor("#263a58").font("Helvetica").fontSize(11);
  writeBody(pdf);
  pdf.end();
  return buffer(pdf);
}

export function invoicePdf(invoice) {
  return makePdf("SYNTHETIC DEMO INVOICE", (pdf) => {
    pdf.text(`Invoice number: ${invoice.invoiceNumber}`);
    pdf.text(`Invoice ID: ${invoice.invoiceId}`);
    pdf.text(`Merchant ID: ${invoice.merchantId}`);
    pdf.text(`Invoice type: ${invoice.invoiceType}`);
    pdf.text(`Billing period: ${invoice.periodStart} to ${invoice.periodEnd}`);
    pdf.text(`Issue date: ${invoice.issueDate}`);
    pdf.text(`Due date: ${invoice.dueDate}`);
    pdf.text(`Status: ${invoice.status}`);
    pdf.moveDown().font("Helvetica-Bold").text(`Amount due: SGD ${invoice.amountDue}`);
  });
}

export function statementPdf(statement) {
  return makePdf("SYNTHETIC DEMO SETTLEMENT STATEMENT", (pdf) => {
    pdf.text(`Statement reference: ${statement.statementReference}`);
    pdf.text(`Statement ID: ${statement.statementId}`);
    pdf.text(`Merchant ID: ${statement.merchantId}`);
    pdf.text(`Reporting period: ${statement.periodStart} to ${statement.periodEnd}`);
    pdf.text(`Issue date: ${statement.issueDate}`).moveDown();
    if (!statement.entries.length) pdf.text("No reported entries.");
    for (const entry of statement.entries) {
      pdf.font("Helvetica-Bold").text(entry.settlementReference);
      pdf.font("Helvetica").text(`Reported gross: SGD ${entry.reportedGrossAmount}`);
      pdf.text(`Reported fees: SGD ${entry.reportedFeesAmount}`);
      pdf.text(`Reported net: SGD ${entry.reportedNetAmount}`);
      if (entry.reportedSettlementDate) pdf.text(`Reported settlement date: ${entry.reportedSettlementDate}`);
      if (entry.fixtureNote) pdf.text(entry.fixtureNote);
      pdf.moveDown();
    }
  });
}
