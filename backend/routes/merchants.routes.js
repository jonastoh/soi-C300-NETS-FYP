import { json, Router } from "express";
import { getMerchant, listMerchants, updateMerchant } from "../services/merchants.service.js";
import { positiveInteger, RequestError } from "../validation.js";

const loopback = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);
const localHosts = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

function canWriteProfile(req) {
  const origin = req.get("Origin");
  return process.env.NODE_ENV === "development" &&
    process.env.ALLOW_LOCAL_DEMO_WRITES === "true" &&
    loopback.has(req.socket.localAddress) &&
    loopback.has(req.socket.remoteAddress) &&
    localHosts.has(req.hostname) &&
    (!origin || origin === `${req.protocol}://${req.get("Host")}`);
}

function profileText(value, field, max) {
  if (typeof value !== "string" || !value.isWellFormed() || /\p{Cc}/u.test(value)) {
    throw new RequestError(`${field} must be plain text.`);
  }
  const text = value.trim();
  if (!text || [...text].length > max) {
    throw new RequestError(`${field} must contain 1 to ${max} characters.`);
  }
  return text;
}

function profileFields(body) {
  if (!body || typeof body !== "object" || Array.isArray(body) ||
      Object.keys(body).length !== 2 ||
      !Object.hasOwn(body, "merchant_name") || !Object.hasOwn(body, "business_type")) {
    throw new RequestError("Provide only merchant_name and business_type.");
  }
  return {
    merchantName: profileText(body.merchant_name, "merchant_name", 120),
    businessType: profileText(body.business_type, "business_type", 70)
  };
}

export function merchantsRouter(db) {
  const router = Router();
  router.use((req, res, next) => {
    if (Object.keys(req.query).length) throw new RequestError("Unknown query parameter.");
    res.set("Cache-Control", "no-store");
    next();
  });

  router.get("/", async (req, res) => {
    res.json({ merchants: await listMerchants(db) });
  });
  router.get("/:merchantId", async (req, res) => {
    const merchantId = positiveInteger(req.params.merchantId, "merchantId");
    const merchant = await getMerchant(db, merchantId);
    if (!merchant) throw new RequestError("Merchant not found.", 404);
    res.json({ merchant, profileWritesEnabled: canWriteProfile(req) });
  });

  router.put("/:merchantId", (req, res, next) => {
    if (!canWriteProfile(req)) {
      throw new RequestError("Profile edits require local demo-write mode.", 403, "DEMO_WRITES_DISABLED");
    }
    if (!req.is("application/json")) throw new RequestError("Send an application/json body.", 415);
    next();
  }, json({ limit: "4kb" }), async (req, res) => {
    const merchantId = positiveInteger(req.params.merchantId, "merchantId");
    const merchant = await updateMerchant(db, merchantId, profileFields(req.body));
    if (!merchant) throw new RequestError("Merchant not found.", 404);
    res.json({ merchant, profileWritesEnabled: true });
  });
  return router;
}
