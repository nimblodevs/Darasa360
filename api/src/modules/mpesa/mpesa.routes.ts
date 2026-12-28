import { Router } from "express";
import {
  createMpesaController,
  mpesaErrorHandler,
  type MpesaRouterOptions,
} from "./mpesa.controller.js";

export { mpesaErrorHandler };
export type { MpesaRouterOptions };

export function createMpesaRouter(options: MpesaRouterOptions = {}): Router {
  const router = Router();
  const controller = createMpesaController(options);

  router.post("/callbacks/:token/stk", controller.stkCallback);
  router.post("/callbacks/:token/c2b/validation", controller.c2bValidation);
  router.post("/callbacks/:token/c2b/confirmation", controller.c2bConfirmation);
  router.post("/callbacks/:token/b2c/result", controller.b2cResult);
  router.post("/callbacks/:token/b2c/timeout", controller.b2cTimeout);
  router.post(
    "/callbacks/:token/transaction/result",
    controller.transactionResult,
  );
  router.post(
    "/callbacks/:token/transaction/timeout",
    controller.transactionTimeout,
  );
  router.post("/callbacks/:token/reversal/result", controller.reversalResult);
  router.post("/callbacks/:token/reversal/timeout", controller.reversalTimeout);

  router.use(controller.requireApiKey);

  router.post("/stk-push", controller.stkPush);
  router.post("/stkpush", controller.stkPush);
  router.post("/stk-query", controller.stkQuery);
  router.post("/stkquery", controller.stkQuery);
  router.post("/c2b/intents", controller.c2bIntent);
  router.post("/c2b/register-urls", controller.c2bRegisterUrls);
  router.post("/b2c", controller.b2c);
  router.post("/transaction-status", controller.transactionStatus);
  router.post("/reversal", controller.reversal);
  router.post("/account-balance", controller.accountBalance);
  router.get("/transactions/:id", controller.transactionById);

  return router;
}
