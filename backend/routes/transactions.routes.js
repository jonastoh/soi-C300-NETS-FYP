import { Router } from "express";
import { getTransaction, listTransactions } from "../services/transactions.service.js";
import {
  calendarDate, merchantQuery, oneOf, PAYMENT_CHANNELS, positiveInteger,
  RequestError, TRANSACTION_STATUSES
} from "../validation.js";

const listKeys = ["search", "status", "channel", "startDate", "endDate", "page", "pageSize"];

function listOptions(query) {
  const merchantId = merchantQuery(query, listKeys);
  const { search = "", status, channel, startDate, endDate, page = "1", pageSize = "10" } = query;

  if (typeof search !== "string" || search.length > 40 || /[\u0000-\u001f\u007f]/.test(search)) {
    throw new RequestError("search must be text up to 40 characters.");
  }
  if (status !== undefined) oneOf(status, "status", TRANSACTION_STATUSES);
  if (channel !== undefined) oneOf(channel, "channel", PAYMENT_CHANNELS);
  if (startDate !== undefined) calendarDate(startDate, "startDate");
  if (endDate !== undefined) calendarDate(endDate, "endDate");
  if (startDate && endDate && startDate > endDate) {
    throw new RequestError("startDate must be on or before endDate.");
  }

  return {
    merchantId, search: search.trim(), status, channel, startDate, endDate,
    page: positiveInteger(page, "page"),
    pageSize: positiveInteger(pageSize, "pageSize", 100)
  };
}

export function transactionsRouter(db) {
  const router = Router();

  router.get("/", async (req, res) => {
    res.json(await listTransactions(db, listOptions(req.query)));
  });

  router.get("/:transactionId", async (req, res) => {
    const merchantId = merchantQuery(req.query);
    const transactionId = positiveInteger(req.params.transactionId, "transactionId");
    const transaction = await getTransaction(db, merchantId, transactionId);
    if (!transaction) throw new RequestError("Transaction not found.", 404);
    res.json({ transaction });
  });

  return router;
}
