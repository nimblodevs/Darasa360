import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { type Request, type RequestHandler, type Response } from "express";
import { z } from "zod";
import {
  createMpesaStore,
  createDarajaClient,
  createStkPassword,
  getMpesaCredentials,
  MpesaProviderError,
  normalizeMpesaPhone,
  type MpesaPayment,
  type MpesaStore,
} from "./mpesa.service.js";
import {
  b2cSchema,
  c2bConfirmationSchema,
  c2bIntentSchema,
  c2bPaymentFieldsSchema,
  c2bRegisterSchema,
  darajaResponseCodeSchema,
  emptySchema,
  reversalSchema,
  statusSchema,
  stkPushAcceptedResponseSchema,
  stkPushSchema,
  stkQueryResponseSchema,
  stkQuerySchema,
  treasuryAcceptedResponseSchema,
} from "./mpesa.schema.js";

export type MpesaRouterOptions = {
  store?: MpesaStore;
  getApiKey?: () => string | undefined;
  fetchImpl?: typeof fetch;
};

export type MpesaController = {
  stkCallback: RequestHandler;
  c2bValidation: RequestHandler;
  c2bConfirmation: RequestHandler;
  b2cResult: RequestHandler;
  b2cTimeout: RequestHandler;
  transactionResult: RequestHandler;
  transactionTimeout: RequestHandler;
  reversalResult: RequestHandler;
  reversalTimeout: RequestHandler;
  requireApiKey: RequestHandler;
  stkPush: RequestHandler;
  stkQuery: RequestHandler;
  c2bIntent: RequestHandler;
  c2bRegisterUrls: RequestHandler;
  b2c: RequestHandler;
  transactionStatus: RequestHandler;
  reversal: RequestHandler;
  accountBalance: RequestHandler;
  transactionById: RequestHandler;
};

type CallbackMetadataItem = {
  Name?: unknown;
  Value?: unknown;
};

export function createMpesaController(
  options: MpesaRouterOptions = {},
): MpesaController {
  const getStore = () => options.store ?? createMpesaStore();
  let darajaClient: ReturnType<typeof createDarajaClient> | undefined;
  const getClient = () => {
    if (!darajaClient) {
      darajaClient = createDarajaClient(
        getMpesaCredentials(),
        options.fetchImpl,
      );
    }
    return darajaClient;
  };

  const stkCallback: RequestHandler = async (request, response) => {
    assertCallbackToken(request);
    assertCallbackIp(request);
    const callback = parseStkCallback(request.body);
    const store = getStore();
    const payment = await store.findPaymentByCheckoutRequestId(
      callback.checkoutRequestId,
    );

    if (!payment) {
      throw new MpesaProviderError(
        "STK callback has no matching transaction yet; retry after the request is registered.",
        503,
      );
    }
    if (
      ["FAILED", "TIMED_OUT", "CANCELED"].includes(payment.status) ||
      ((payment.status === "COMPLETED" || payment.status === "SUCCEEDED") &&
        payment.mpesa_receipt)
    ) {
      response.json(callbackAcknowledgement());
      return;
    }

    const metadata = new Map(
      callback.items.map((item) => [String(item.Name ?? ""), item.Value]),
    );
    const amount = Number(metadata.get("Amount"));
    const phoneValue = metadata.get("PhoneNumber");
    const phone =
      typeof phoneValue === "string" || typeof phoneValue === "number"
        ? String(phoneValue)
        : undefined;

    if (
      callback.resultCode === 0 &&
      amount === Number(payment.amount) &&
      phone &&
      normalizeMpesaPhone(phone) === payment.phone
    ) {
      const client = getClient();
      const timestamp = getDarajaTimestamp();
      const query = await client.stkQuery({
        BusinessShortCode: client.credentials.shortCode,
        Password: createStkPassword(
          client.credentials.shortCode,
          client.credentials.passKey,
          timestamp,
        ),
        Timestamp: timestamp,
        CheckoutRequestID: callback.checkoutRequestId,
      });
      const parsedQuery = stkQueryResponseSchema.safeParse(query);
      const resultCode = parsedQuery.success
        ? parsedQuery.data.ResultCode
        : undefined;
      const queryMatches =
        parsedQuery.success &&
        parsedQuery.data.CheckoutRequestID === callback.checkoutRequestId;
      const confirmed = queryMatches && String(resultCode) === "0";
      const conclusivelyFailed =
        queryMatches && resultCode !== undefined && String(resultCode) !== "0";
      await store.updatePayment(payment.id, {
        status: confirmed
          ? "COMPLETED"
          : conclusivelyFailed
            ? "FAILED"
            : "UNKNOWN",
        mpesaReceipt: confirmed
          ? readString(metadata.get("MpesaReceiptNumber"))
          : undefined,
        resultCode: resultCode === undefined ? undefined : String(resultCode),
        resultDescription: parsedQuery.success
          ? (parsedQuery.data.ResultDesc ?? callback.resultDescription)
          : callback.resultDescription,
      });
    } else {
      await store.updatePayment(payment.id, {
        status: "FAILED",
        resultCode: String(callback.resultCode),
        resultDescription: callback.resultDescription,
      });
    }

    response.json(callbackAcknowledgement());
  };

  const c2bValidation: RequestHandler = async (request, response) => {
    assertCallbackToken(request);
    assertCallbackIp(request);
    const callback = parseBody(c2bPaymentFieldsSchema, request.body);
    const intent = await getStore().findC2bIntent(callback.BillRefNumber);
    const accepted = Boolean(
      intent && Number(intent.amount) === callback.TransAmount,
    );

    response.json({
      ResultCode: accepted ? 0 : "C2B00012",
      ResultDesc: accepted ? "Accepted" : "Invalid payment reference or amount",
    });
  };

  const c2bConfirmation: RequestHandler = async (request, response) => {
    assertCallbackToken(request);
    assertCallbackIp(request);
    const callback = parseBody(c2bConfirmationSchema, request.body);
    const normalizedPhone = normalizeMpesaPhone(callback.MSISDN);
    const recorded = await getStore().completeC2bIntent(
      callback.BillRefNumber,
      {
        receipt: callback.TransID,
        amount: callback.TransAmount,
        phone: normalizedPhone,
      },
    );
    if (!recorded) {
      throw new MpesaProviderError(
        "C2B confirmation did not match a pending reference and amount.",
        409,
      );
    }

    response.json(callbackAcknowledgement());
  };

  const b2cResult: RequestHandler = async (request, response) => {
    assertCallbackToken(request);
    assertCallbackIp(request);
    await updateTreasuryCallback(getStore(), request.body, false);
    response.json(callbackAcknowledgement());
  };

  const b2cTimeout: RequestHandler = async (request, response) => {
    assertCallbackToken(request);
    assertCallbackIp(request);
    await updateTreasuryCallback(getStore(), request.body, true);
    response.json(callbackAcknowledgement());
  };

  const transactionResult: RequestHandler = async (request, response) => {
    assertCallbackToken(request);
    assertCallbackIp(request);
    await updateTreasuryCallback(getStore(), request.body, false);
    response.json(callbackAcknowledgement());
  };

  const transactionTimeout: RequestHandler = async (request, response) => {
    assertCallbackToken(request);
    assertCallbackIp(request);
    await updateTreasuryCallback(getStore(), request.body, true);
    response.json(callbackAcknowledgement());
  };

  const reversalResult: RequestHandler = async (request, response) => {
    assertCallbackToken(request);
    assertCallbackIp(request);
    await updateTreasuryCallback(getStore(), request.body, false);
    response.json(callbackAcknowledgement());
  };

  const reversalTimeout: RequestHandler = async (request, response) => {
    assertCallbackToken(request);
    assertCallbackIp(request);
    await updateTreasuryCallback(getStore(), request.body, true);
    response.json(callbackAcknowledgement());
  };

  const requireApiKey: RequestHandler = (request, _response, next) => {
    const expected = options.getApiKey?.() ?? process.env.MPESA_API_KEY;
    const authorization = request.get("authorization");
    const supplied =
      request.get("x-mpesa-api-key") ??
      authorization?.replace(/^Bearer\s+/i, "");

    if (!expected || expected.length < 32) {
      next(
        new MpesaProviderError(
          "M-Pesa API is disabled until MPESA_API_KEY is configured with at least 32 characters.",
          503,
        ),
      );
      return;
    }

    if (!supplied || !secureStringEqual(supplied, expected)) {
      next(new MpesaProviderError("Unauthorized.", 401));
      return;
    }

    next();
  };

  const stkPush: RequestHandler = async (request, response) => {
    const body = parseBody(stkPushSchema, request.body);
    const idempotencyKey = requireIdempotencyKey(request);
    const client = getClient();
    const store = getStore();
    const phone = normalizeMpesaPhone(body.phone);
    const created = await store.createPayment({
      operation: "STK_PUSH",
      status: "PENDING",
      amount: body.amount,
      phone,
      externalReference: body.accountReference,
      idempotencyKey,
      fingerprint: fingerprint("STK_PUSH", { ...body, phone }),
    });
    let retryingKnownNotSent = false;

    if (!created.created) {
      if (created.payment.operation !== "STK_PUSH") {
        throw new MpesaProviderError(
          "This Idempotency-Key was already used for a different operation.",
          409,
        );
      }
      if (created.payment.status === "NOT_SENT") {
        retryingKnownNotSent = await store.claimNotSentRetry(
          created.payment.id,
        );
        if (!retryingKnownNotSent) {
          const current = await store.findPaymentById(created.payment.id);
          if (current?.checkout_request_id) {
            response.status(200).json(publicPayment(current));
            return;
          }
          throw new MpesaProviderError(
            "The earlier STK request is already being retried; reconcile its transaction before another attempt.",
            409,
          );
        }
      } else {
        if (!created.payment.checkout_request_id) {
          throw new MpesaProviderError(
            "The earlier STK request has no provider reference yet; query its transaction record before retrying.",
            409,
          );
        }
        response.status(200).json(publicPayment(created.payment));
        return;
      }
    }

    try {
      const timestamp = getDarajaTimestamp();
      const result = await client.stkPush({
        BusinessShortCode: client.credentials.shortCode,
        Password: createStkPassword(
          client.credentials.shortCode,
          client.credentials.passKey,
          timestamp,
        ),
        Timestamp: timestamp,
        TransactionType: "CustomerPayBillOnline",
        Amount: body.amount,
        PartyA: phone,
        PartyB: client.credentials.shortCode,
        PhoneNumber: phone,
        CallBackURL: client.callbackUrl("stk"),
        AccountReference: body.accountReference,
        TransactionDesc: body.transactionDesc,
      });
      const acceptedResponse = stkPushAcceptedResponseSchema.safeParse(result);
      const status = getProviderAcknowledgementStatus(
        result,
        acceptedResponse.success,
      );
      await store.updatePayment(created.payment.id, {
        merchantRequestId: acceptedResponse.success
          ? acceptedResponse.data.MerchantRequestID
          : undefined,
        checkoutRequestId: acceptedResponse.success
          ? acceptedResponse.data.CheckoutRequestID
          : undefined,
        resultCode: readString(result.ResponseCode),
        resultDescription: readString(result.ResponseDescription),
        status,
      });
      response.status(202).json({
        operationId: created.payment.id,
        reference: body.accountReference,
        status,
        data: result,
        transactionId: created.payment.id,
        ...result,
      });
    } catch (error) {
      if (error instanceof MpesaProviderError) {
        await store.updatePayment(created.payment.id, {
          status: error.requestMayHaveBeenSent
            ? error.statusCode < 500
              ? "FAILED"
              : "UNKNOWN"
            : retryingKnownNotSent
              ? "FAILED"
              : "NOT_SENT",
          resultDescription: error.message,
        });
      }
      throw error;
    }
  };
  const stkQuery: RequestHandler = async (request, response) => {
    const body = parseBody(stkQuerySchema, request.body);
    const client = getClient();
    const store = getStore();
    const timestamp = getDarajaTimestamp();
    const result = await client.stkQuery({
      BusinessShortCode: client.credentials.shortCode,
      Password: createStkPassword(
        client.credentials.shortCode,
        client.credentials.passKey,
        timestamp,
      ),
      Timestamp: timestamp,
      CheckoutRequestID: body.checkoutRequestId,
    });
    const parsedResult = stkQueryResponseSchema.safeParse(result);
    const payment = await store.findPaymentByCheckoutRequestId(
      body.checkoutRequestId,
    );
    if (
      payment &&
      payment.status !== "COMPLETED" &&
      payment.status !== "SUCCEEDED" &&
      parsedResult.success &&
      parsedResult.data.CheckoutRequestID === body.checkoutRequestId &&
      parsedResult.data.ResultCode !== undefined
    ) {
      const succeeded = String(parsedResult.data.ResultCode) === "0";
      await store.updatePayment(payment.id, {
        status: succeeded ? "COMPLETED" : "FAILED",
        resultCode: String(parsedResult.data.ResultCode),
        resultDescription: readString(parsedResult.data.ResultDesc),
      });
    }
    response.json(result);
  };
  const c2bIntent: RequestHandler = async (request, response) => {
    const body = parseBody(c2bIntentSchema, request.body);
    const result = await getStore().createPayment({
      operation: "C2B_INTENT",
      amount: body.amount,
      externalReference: body.reference,
      idempotencyKey: requireIdempotencyKey(request),
      fingerprint: fingerprint("C2B_INTENT", body),
    });
    response
      .status(result.created ? 201 : 200)
      .json(publicPayment(result.payment));
  };

  const c2bRegisterUrls: RequestHandler = async (request, response) => {
    const body = parseBody(c2bRegisterSchema, request.body);
    const client = getClient();
    const result = await client.registerC2bUrls({
      ShortCode: client.credentials.shortCode,
      ResponseType: body.responseType,
      ConfirmationURL: client.callbackUrl("c2b/confirmation"),
      ValidationURL: client.callbackUrl("c2b/validation"),
    });
    response.json(result);
  };

  const b2c: RequestHandler = async (request, response) => {
    const body = parseBody(b2cSchema, request.body);
    const idempotencyKey = requireIdempotencyKey(request);
    const client = getClient();
    const store = getStore();
    const phone = normalizeMpesaPhone(body.phone);
    const created = await store.createPayment({
      operation: "B2C_PAYOUT",
      amount: body.amount,
      phone,
      idempotencyKey,
      fingerprint: fingerprint("B2C_PAYOUT", { ...body, phone }),
    });
    let retryingKnownNotSent = false;

    if (!created.created) {
      if (created.payment.status === "NOT_SENT") {
        retryingKnownNotSent = await store.claimNotSentRetry(
          created.payment.id,
        );
        if (!retryingKnownNotSent) {
          const current = await store.findPaymentById(created.payment.id);
          response.status(200).json(publicPayment(current ?? created.payment));
          return;
        }
      } else {
        response.status(200).json(publicPayment(created.payment));
        return;
      }
    }

    try {
      const result = await client.b2cPayment({
        InitiatorName: client.credentials.initiatorName,
        SecurityCredential: client.credentials.securityCredential,
        CommandID: body.commandId,
        Amount: body.amount,
        PartyA: client.credentials.shortCode,
        PartyB: phone,
        Remarks: body.remarks,
        QueueTimeOutURL: client.callbackUrl("b2c/timeout"),
        ResultURL: client.callbackUrl("b2c/result"),
        Occasion: body.occasion,
      });
      const acceptedResponse = treasuryAcceptedResponseSchema.safeParse(result);
      const status = getProviderAcknowledgementStatus(
        result,
        acceptedResponse.success,
      );
      await store.updatePayment(created.payment.id, {
        conversationId: acceptedResponse.success
          ? acceptedResponse.data.ConversationID
          : undefined,
        originatorConversationId: acceptedResponse.success
          ? acceptedResponse.data.OriginatorConversationID
          : undefined,
        resultCode: readString(result.ResponseCode),
        resultDescription: readString(result.ResponseDescription),
        status,
      });
      response.status(202).json({
        operationId: created.payment.id,
        reference: phone,
        status,
        data: result,
        transactionId: created.payment.id,
        ...result,
      });
    } catch (error) {
      if (error instanceof MpesaProviderError) {
        await store.updatePayment(created.payment.id, {
          status: error.requestMayHaveBeenSent
            ? error.statusCode < 500
              ? "FAILED"
              : "UNKNOWN"
            : retryingKnownNotSent
              ? "FAILED"
              : "NOT_SENT",
          resultDescription: error.message,
        });
      }
      throw error;
    }
  };

  const transactionStatus: RequestHandler = async (request, response) => {
    const body = parseBody(statusSchema, request.body);
    const client = getClient();
    const store = getStore();
    const operationId = randomUUID();
    const saved = await store.createPayment({
      operation: "TRANSACTION_STATUS",
      idempotencyKey: operationId,
      fingerprint: fingerprint("TRANSACTION_STATUS", body),
    });
    const result = await client.transactionStatus({
      Initiator: client.credentials.initiatorName,
      SecurityCredential: client.credentials.securityCredential,
      CommandID: "TransactionStatusQuery",
      TransactionID: body.transactionId,
      PartyA: client.credentials.shortCode,
      IdentifierType: body.identifierType,
      ResultURL: client.callbackUrl("transaction/result"),
      QueueTimeOutURL: client.callbackUrl("transaction/timeout"),
      Remarks: body.remarks,
      Occasion: body.occasion,
    });
    const acceptedResponse = treasuryAcceptedResponseSchema.safeParse(result);
    const status = getProviderAcknowledgementStatus(
      result,
      acceptedResponse.success,
    );
    await store.updatePayment(saved.payment.id, {
      conversationId: acceptedResponse.success
        ? acceptedResponse.data.ConversationID
        : undefined,
      originatorConversationId: acceptedResponse.success
        ? acceptedResponse.data.OriginatorConversationID
        : undefined,
      resultCode: readString(result.ResponseCode),
      resultDescription: readString(result.ResponseDescription),
      status,
    });
    response.status(202).json({
      operationId: saved.payment.id,
      reference: body.transactionId,
      status,
      data: result,
      transactionId: saved.payment.id,
      ...result,
    });
  };

  const reversal: RequestHandler = async (request, response) => {
    const body = parseBody(reversalSchema, request.body);
    const idempotencyKey = requireIdempotencyKey(request);
    const client = getClient();
    const store = getStore();
    const created = await store.createPayment({
      operation: "REVERSAL",
      amount: body.amount,
      externalReference: body.transactionId,
      idempotencyKey,
      fingerprint: fingerprint("REVERSAL", body),
    });
    let retryingKnownNotSent = false;

    if (!created.created) {
      if (created.payment.status === "NOT_SENT") {
        retryingKnownNotSent = await store.claimNotSentRetry(
          created.payment.id,
        );
        if (!retryingKnownNotSent) {
          const current = await store.findPaymentById(created.payment.id);
          response.status(200).json(publicPayment(current ?? created.payment));
          return;
        }
      } else {
        response.status(200).json(publicPayment(created.payment));
        return;
      }
    }

    try {
      const result = await client.reversal({
        Initiator: client.credentials.initiatorName,
        SecurityCredential: client.credentials.securityCredential,
        CommandID: "TransactionReversal",
        TransactionID: body.transactionId,
        Amount: body.amount,
        ReceiverParty: body.receiverParty,
        RecieverIdentifierType: body.receiverIdentifierType,
        ResultURL: client.callbackUrl("reversal/result"),
        QueueTimeOutURL: client.callbackUrl("reversal/timeout"),
        Remarks: body.remarks,
        Occasion: body.occasion,
      });
      const acceptedResponse = treasuryAcceptedResponseSchema.safeParse(result);
      const status = getProviderAcknowledgementStatus(
        result,
        acceptedResponse.success,
      );
      await store.updatePayment(created.payment.id, {
        conversationId: acceptedResponse.success
          ? acceptedResponse.data.ConversationID
          : undefined,
        originatorConversationId: acceptedResponse.success
          ? acceptedResponse.data.OriginatorConversationID
          : undefined,
        resultCode: readString(result.ResponseCode),
        resultDescription: readString(result.ResponseDescription),
        status,
      });
      response.status(202).json({
        operationId: created.payment.id,
        reference: body.transactionId,
        status,
        data: result,
        transactionId: created.payment.id,
        ...result,
      });
    } catch (error) {
      if (error instanceof MpesaProviderError) {
        await store.updatePayment(created.payment.id, {
          status: error.requestMayHaveBeenSent
            ? error.statusCode < 500
              ? "FAILED"
              : "UNKNOWN"
            : retryingKnownNotSent
              ? "FAILED"
              : "NOT_SENT",
          resultDescription: error.message,
        });
      }
      throw error;
    }
  };

  const accountBalance: RequestHandler = async (request, response) => {
    parseBody(emptySchema, request.body);
    const client = getClient();
    const store = getStore();
    const saved = await store.createPayment({
      operation: "ACCOUNT_BALANCE",
      idempotencyKey: randomUUID(),
      fingerprint: fingerprint("ACCOUNT_BALANCE", {}),
    });
    const result = await client.accountBalance({
      Initiator: client.credentials.initiatorName,
      SecurityCredential: client.credentials.securityCredential,
      CommandID: "AccountBalance",
      PartyA: client.credentials.shortCode,
      IdentifierType: "4",
      Remarks: "Darasa360 M-Pesa balance query",
      QueueTimeOutURL: client.callbackUrl("transaction/timeout"),
      ResultURL: client.callbackUrl("transaction/result"),
    });
    const acceptedResponse = treasuryAcceptedResponseSchema.safeParse(result);
    const status = getProviderAcknowledgementStatus(
      result,
      acceptedResponse.success,
    );
    await store.updatePayment(saved.payment.id, {
      conversationId: acceptedResponse.success
        ? acceptedResponse.data.ConversationID
        : undefined,
      originatorConversationId: acceptedResponse.success
        ? acceptedResponse.data.OriginatorConversationID
        : undefined,
      resultCode: readString(result.ResponseCode),
      resultDescription: readString(result.ResponseDescription),
      status,
    });
    response.status(202).json({
      operationId: saved.payment.id,
      reference: client.credentials.shortCode,
      status,
      data: result,
      transactionId: saved.payment.id,
      ...result,
    });
  };

  const transactionById: RequestHandler = async (request, response) => {
    const id = z.string().uuid().safeParse(request.params.id);
    if (!id.success) {
      throw new MpesaProviderError("Transaction ID must be a UUID.", 400);
    }
    const payment = await getStore().findPaymentById(id.data);
    if (!payment) {
      throw new MpesaProviderError("M-Pesa transaction not found.", 404);
    }
    response.json(publicPayment(payment));
  };

  return {
    stkCallback,
    c2bValidation,
    c2bConfirmation,
    b2cResult,
    b2cTimeout,
    transactionResult,
    transactionTimeout,
    reversalResult,
    reversalTimeout,
    requireApiKey,
    stkPush,
    stkQuery,
    c2bIntent,
    c2bRegisterUrls,
    b2c,
    transactionStatus,
    reversal,
    accountBalance,
    transactionById,
  };
}

export function mpesaErrorHandler(
  error: unknown,
  _request: Request,
  response: Response,
  next: (error?: unknown) => void,
): void {
  if (!(error instanceof MpesaProviderError)) {
    next(error);
    return;
  }

  response.status(error.statusCode).json({
    error: {
      code: error.statusCode === 400 ? "INVALID_REQUEST" : "MPESA_ERROR",
      message: error.message,
    },
  });
}

function assertCallbackToken(request: Request): void {
  const credentials = getMpesaCredentials();
  const tokenParam = request.params.token;
  const supplied = typeof tokenParam === "string" ? tokenParam : "";
  if (!secureStringEqual(supplied, credentials.callbackToken)) {
    throw new MpesaProviderError("Invalid callback token.", 401);
  }
}

function assertCallbackIp(request: Request): void {
  if (getMpesaCredentials().environment !== "production") {
    return;
  }
  const allowed = process.env.MPESA_ALLOWED_IPS?.split(",")
    .map((ip) => ip.trim())
    .filter(Boolean);
  if (!allowed?.length) {
    throw new MpesaProviderError(
      "M-Pesa callback IP allowlist is not configured.",
      503,
    );
  }
  if (!request.ip || !allowed.includes(request.ip)) {
    throw new MpesaProviderError("Callback source IP is not allowed.", 403);
  }
}

function secureStringEqual(supplied: string, expected: string): boolean {
  const suppliedBytes = Buffer.from(supplied);
  const expectedBytes = Buffer.from(expected);
  return (
    suppliedBytes.length === expectedBytes.length &&
    timingSafeEqual(suppliedBytes, expectedBytes)
  );
}

function parseBody<T extends z.ZodType>(schema: T, body: unknown): z.infer<T> {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new MpesaProviderError(
      parsed.error.issues.map((issue) => issue.message).join("; "),
      400,
    );
  }
  return parsed.data;
}

function requireIdempotencyKey(request: Request): string {
  const key = request.get("idempotency-key")?.trim();
  if (
    !key ||
    key.length < 8 ||
    key.length > 128 ||
    !/^[A-Za-z0-9._:-]+$/.test(key)
  ) {
    throw new MpesaProviderError(
      "Provide an Idempotency-Key header containing 8-128 characters from letters, numbers, '.', '_', ':', or '-'.",
      400,
    );
  }
  return key;
}

function fingerprint(operation: string, payload: object): string {
  return createHash("sha256")
    .update(JSON.stringify({ operation, payload }))
    .digest("hex");
}

function getDarajaTimestamp(date = new Date()): string {
  const localTime = new Date(date.getTime() + 3 * 60 * 60 * 1000);
  return localTime
    .toISOString()
    .replace(/[-:TZ.]/g, "")
    .slice(0, 14);
}

function readString(value: unknown): string | undefined {
  if (typeof value === "string" && value.trim()) {
    return value;
  }
  if (typeof value === "number") {
    return String(value);
  }
  return undefined;
}

function callbackAcknowledgement() {
  return { ResultCode: 0, ResultDesc: "Accepted" };
}

function publicPayment(payment: MpesaPayment) {
  return {
    id: payment.id,
    operation: payment.operation,
    status: payment.status,
    amount: payment.amount,
    phone: payment.phone,
    external_reference: payment.external_reference,
    merchant_request_id: payment.merchant_request_id,
    checkout_request_id: payment.checkout_request_id,
    conversation_id: payment.conversation_id,
    originator_conversation_id: payment.originator_conversation_id,
    mpesa_receipt: payment.mpesa_receipt,
    result_code: payment.result_code,
    result_description: payment.result_description,
    ...(payment.operation === "ACCOUNT_BALANCE"
      ? { balance_details: payment.balance_details }
      : {}),
  };
}

function parseStkCallback(body: unknown): {
  checkoutRequestId: string;
  resultCode: number;
  resultDescription: string;
  items: CallbackMetadataItem[];
} {
  const parsed = z
    .object({
      Body: z.object({
        stkCallback: z.object({
          CheckoutRequestID: z.string().min(1),
          ResultCode: z.number().int(),
          ResultDesc: z.string(),
          CallbackMetadata: z
            .object({
              Item: z.array(z.object({ Name: z.string(), Value: z.unknown() })),
            })
            .optional(),
        }),
      }),
    })
    .safeParse(body);
  if (!parsed.success) {
    throw new MpesaProviderError("Invalid STK callback payload.", 400);
  }
  const callback = parsed.data.Body.stkCallback;
  return {
    checkoutRequestId: callback.CheckoutRequestID,
    resultCode: callback.ResultCode,
    resultDescription: callback.ResultDesc,
    items: callback.CallbackMetadata?.Item ?? [],
  };
}

async function updateTreasuryCallback(
  store: MpesaStore,
  body: unknown,
  timedOut: boolean,
): Promise<void> {
  const parsed = z
    .object({
      Result: z
        .object({
          OriginatorConversationID: z.string().optional(),
          ConversationID: z.string().optional(),
          ResultCode: z
            .union([z.number().int(), z.string().trim().min(1)])
            .optional(),
          ResultDesc: z.string().optional(),
          ResultParameters: z
            .object({
              ResultParameter: z
                .array(
                  z.object({
                    Key: z.string(),
                    Value: z.union([z.string(), z.number()]).optional(),
                  }),
                )
                .optional(),
            })
            .optional(),
        })
        .optional(),
    })
    .safeParse(body);
  if (!parsed.success || !parsed.data.Result) {
    throw new MpesaProviderError("Invalid M-Pesa result callback.", 400);
  }

  const callback = parsed.data.Result;
  if (!timedOut && callback.ResultCode === undefined) {
    throw new MpesaProviderError(
      "M-Pesa result callback is missing its result code.",
      400,
    );
  }

  const identifiers = [
    callback.OriginatorConversationID,
    callback.ConversationID,
  ].filter((identifier): identifier is string => Boolean(identifier));
  if (identifiers.length === 0) {
    throw new MpesaProviderError(
      "M-Pesa callback is missing its conversation identifier.",
      400,
    );
  }

  let payment: MpesaPayment | undefined;
  for (const identifier of new Set(identifiers)) {
    payment = await store.findPaymentByConversationId(identifier);
    if (payment) {
      break;
    }
  }
  if (!payment) {
    throw new MpesaProviderError(
      "M-Pesa callback has no matching transaction yet; retry after the request is registered.",
      503,
    );
  }

  const parameters = callback.ResultParameters?.ResultParameter ?? [];
  const receipt = parameters.find((item) =>
    /receipt.*number/i.test(item.Key),
  )?.Value;
  const balanceDetails =
    payment.operation === "ACCOUNT_BALANCE"
      ? parameters.flatMap((item) =>
          item.Value === undefined
            ? []
            : [{ key: item.Key, value: item.Value }],
        )
      : undefined;
  const patch = {
    status: timedOut
      ? "TIMED_OUT"
      : String(callback.ResultCode) === "0"
        ? "COMPLETED"
        : "FAILED",
    resultCode: callback.ResultCode?.toString(),
    resultDescription: callback.ResultDesc,
    mpesaReceipt: receipt?.toString(),
    balanceDetails,
  };
  if (timedOut) {
    await store.updatePaymentUnlessCompleted(payment.id, patch);
    return;
  }
  await store.updatePayment(payment.id, patch);
}

function getProviderAcknowledgementStatus(
  result: unknown,
  hasAcceptedResponse: boolean,
): "FAILED" | "PENDING" | "UNKNOWN" {
  const parsed = z
    .object({ ResponseCode: darajaResponseCodeSchema })
    .passthrough()
    .safeParse(result);
  if (!parsed.success) {
    return "UNKNOWN";
  }
  if (String(parsed.data.ResponseCode) !== "0") {
    return "FAILED";
  }
  return hasAcceptedResponse ? "PENDING" : "UNKNOWN";
}
