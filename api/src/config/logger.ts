import pino from "pino";
import { config } from "./env.js";
import { getCurrentOperationId } from "../utils/operation-context.js";

export const logger = pino({
  level: config.logLevel,
  base: {
    service: config.serviceName,
  },
  timestamp: pino.stdTimeFunctions.isoTime,
  mixin: () => {
    const operationId = getCurrentOperationId();
    return operationId ? { operation_id: operationId } : {};
  },
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      "req.headers['x-api-key']",
      "req.headers['x-mpesa-api-key']",
      "req.headers['x-auth-token']",
      "req.headers['x-csrf-token']",
      "res.headers['set-cookie']",
      "password",
      "clientSecret",
      "client_secret",
      "consumerSecret",
      "consumer_secret",
      "passKey",
      "passkey",
      "securityCredential",
      "security_credential",
      "access_token",
      "refresh_token",
    ],
    censor: "[Redacted]",
  },
});
