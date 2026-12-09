export const TRANSACTION_STATUSES = ["SUCCESS", "FAILED", "PENDING", "REFUNDED"];
export const PAYMENT_CHANNELS = ["NETS QR", "NETS Click", "eNETS", "Cards", "SGQR"];
export const DEMO_MERCHANT_CODES = ["DEMO-M001", "DEMO-M002"];

export class RequestError extends Error {
  constructor(message, status = 400, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function positiveInteger(value, name, max = 4_294_967_295) {
  if (typeof value !== "string" || !/^[1-9]\d*$/.test(value) || Number(value) > max) {
    throw new RequestError(`${name} must be an integer from 1 to ${max}.`);
  }
  return Number(value);
}

export function calendarDate(value, name) {
  const match = typeof value === "string" && /^[1-9]\d{3}-\d{2}-\d{2}$/.test(value);
  const date = match ? new Date(`${value}T00:00:00Z`) : null;
  if (!date || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new RequestError(`${name} must be a valid date in YYYY-MM-DD format.`);
  }
  return value;
}

export function oneOf(value, name, allowed) {
  if (!allowed.includes(value)) {
    throw new RequestError(`${name} must be one of ${allowed.join(", ")}.`);
  }
  return value;
}

export function merchantQuery(query, extraKeys = []) {
  const allowed = ["merchantId", ...extraKeys];
  if (Object.keys(query).some((key) => !allowed.includes(key))) {
    throw new RequestError("Unknown query parameter.");
  }
  return positiveInteger(query.merchantId, "merchantId");
}
