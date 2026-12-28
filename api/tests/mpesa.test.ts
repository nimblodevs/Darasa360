import { randomUUID } from "node:crypto";
import express from "express";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createMpesaRouter,
  mpesaErrorHandler,
} from "../src/modules/mpesa/mpesa.routes.js";
import {
  createDarajaClient,
  getMpesaCredentials,
  MpesaProviderError,
} from "../src/modules/mpesa/mpesa.service.js";
import type {
  MpesaPayment,
  MpesaPaymentPatch,
  MpesaStore,
  NewMpesaPayment,
} from "../src/modules/mpesa/mpesa.service.js";

const apiKey = "unit-test-mpesa-api-key-with-at-least-32-chars";
const callbackToken = "unit-test-callback-token-with-more-than-32-characters";
const treasuryRetryCases = [
  {
    operation: "B2C_PAYOUT",
    path: "/b2c",
    idempotencyKey: "b2c-safe-retry-001",
    payload: {
      amount: 100,
      phone: "0712345678",
      commandId: "BusinessPayment",
      remarks: "Supplier payment",
    },
  },
  {
    operation: "REVERSAL",
    path: "/reversal",
    idempotencyKey: "reversal-safe-retry-001",
    payload: {
      transactionId: "QAB1234567",
      amount: 100,
      receiverParty: "600000",
      remarks: "Duplicate payment",
    },
  },
] as const;

class InMemoryMpesaStore implements MpesaStore {
  readonly payments: MpesaPayment[] = [];

  async createPayment(input: NewMpesaPayment) {
    const existing = this.payments.find(
      (payment) => payment.idempotency_key === input.idempotencyKey,
    );
    if (existing) {
      return { payment: existing, created: false };
    }

    const payment: MpesaPayment = {
      id: randomUUID(),
      operation: input.operation,
      status: input.status ?? "PENDING",
      amount: input.amount ?? null,
      phone: input.phone ?? null,
      external_reference: input.externalReference ?? null,
      idempotency_key: input.idempotencyKey ?? null,
      request_fingerprint: input.fingerprint ?? null,
      merchant_request_id: null,
      checkout_request_id: null,
      conversation_id: null,
      originator_conversation_id: null,
      mpesa_receipt: null,
      result_code: null,
      result_description: null,
      balance_details: null,
    };
    this.payments.push(payment);
    return { payment, created: true };
  }

  async updatePaymentUnlessCompleted(id: string, patch: MpesaPaymentPatch) {
    const payment = this.payments.find((entry) => entry.id === id);
    if (
      !payment ||
      payment.status === "COMPLETED" ||
      payment.status === "SUCCEEDED"
    ) {
      return;
    }
    await this.updatePayment(id, patch);
  }

  async claimNotSentRetry(id: string) {
    const payment = this.payments.find((entry) => entry.id === id);
    if (!payment || payment.status !== "NOT_SENT") {
      return false;
    }
    payment.status = "PENDING";
    return true;
  }

  async updatePayment(id: string, patch: MpesaPaymentPatch) {
    const payment = this.payments.find((entry) => entry.id === id);
    if (!payment) {
      throw new Error("Payment not found");
    }
    if (patch.status !== undefined) payment.status = patch.status;
    if (patch.merchantRequestId !== undefined) {
      payment.merchant_request_id = patch.merchantRequestId;
    }
    if (patch.checkoutRequestId !== undefined) {
      payment.checkout_request_id = patch.checkoutRequestId;
    }
    if (patch.conversationId !== undefined) {
      payment.conversation_id = patch.conversationId;
    }
    if (patch.originatorConversationId !== undefined) {
      payment.originator_conversation_id = patch.originatorConversationId;
    }
    if (patch.mpesaReceipt !== undefined) {
      payment.mpesa_receipt = patch.mpesaReceipt;
    }
    if (patch.resultCode !== undefined) payment.result_code = patch.resultCode;
    if (patch.resultDescription !== undefined) {
      payment.result_description = patch.resultDescription;
    }
    if (patch.balanceDetails !== undefined) {
      payment.balance_details = patch.balanceDetails;
    }
    if (patch.amount !== undefined) payment.amount = patch.amount;
    if (patch.phone !== undefined) payment.phone = patch.phone;
  }

  async findPaymentById(id: string) {
    return this.payments.find((payment) => payment.id === id);
  }

  async findPaymentByCheckoutRequestId(checkoutRequestId: string) {
    return this.payments.find(
      (payment) => payment.checkout_request_id === checkoutRequestId,
    );
  }

  async findPaymentByConversationId(conversationId: string) {
    return this.payments.find(
      (payment) =>
        payment.conversation_id === conversationId ||
        payment.originator_conversation_id === conversationId,
    );
  }

  async findC2bIntent(reference: string) {
    return this.payments.find(
      (payment) =>
        payment.operation === "C2B_INTENT" &&
        payment.external_reference === reference &&
        payment.status === "PENDING",
    );
  }

  async completeC2bIntent(
    reference: string,
    input: { receipt: string; amount: number; phone: string },
  ) {
    const existing = this.payments.find(
      (payment) =>
        payment.operation === "C2B_PAYMENT" &&
        payment.mpesa_receipt === input.receipt,
    );
    if (existing) {
      if (
        existing.external_reference === reference &&
        Number(existing.amount) === input.amount &&
        existing.phone === input.phone
      ) {
        return true;
      }
      throw new MpesaProviderError(
        "The M-Pesa receipt is already associated with a different transaction.",
        409,
      );
    }

    const payment = await this.findC2bIntent(reference);
    if (payment && Number(payment.amount) === input.amount) {
      payment.operation = "C2B_PAYMENT";
      payment.status = "COMPLETED";
      payment.mpesa_receipt = input.receipt;
      payment.phone = input.phone;
      return true;
    }

    this.payments.push({
      id: randomUUID(),
      operation: "C2B_PAYMENT",
      status: "COMPLETED",
      amount: input.amount,
      phone: input.phone,
      external_reference: reference,
      idempotency_key: null,
      request_fingerprint: null,
      merchant_request_id: null,
      checkout_request_id: null,
      conversation_id: null,
      originator_conversation_id: null,
      mpesa_receipt: input.receipt,
      result_code: null,
      result_description: null,
      balance_details: null,
    });
    return true;
  }
}

describe("M-Pesa Daraja API", () => {
  beforeEach(() => {
    vi.stubEnv("MPESA_ENVIRONMENT", "sandbox");
    vi.stubEnv("MPESA_CONSUMER_KEY", "sandbox-consumer-key");
    vi.stubEnv("MPESA_CONSUMER_SECRET", "sandbox-consumer-secret");
    vi.stubEnv("MPESA_SHORT_CODE", "174379");
    vi.stubEnv("MPESA_PASSKEY", "sandbox-pass-key");
    vi.stubEnv("MPESA_INITIATOR_NAME", "testapi");
    vi.stubEnv("MPESA_SECURITY_CREDENTIAL", "sandbox-security-credential");
    vi.stubEnv("MPESA_CALLBACK_BASE_URL", "https://example.test");
    vi.stubEnv("MPESA_CALLBACK_TOKEN", callbackToken);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("requires the server API key before accepting payment operations", async () => {
    const response = await request(
      createAppWithRouter(new InMemoryMpesaStore()),
    )
      .post("/api/payments/mpesa/stk-push")
      .send({});

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("MPESA_ERROR");
  });

  it("accepts the canonical M-Pesa API key header", async () => {
    const response = await request(
      createAppWithRouter(new InMemoryMpesaStore()),
    )
      .post("/api/v1/mpesa/c2b/intents")
      .set("x-mpesa-api-key", apiKey)
      .set("Idempotency-Key", "c2b-header-0001")
      .send({ reference: "INV-HEADER", amount: 100 });

    expect(response.status).toBe(201);
  });

  it("rejects idempotency keys containing unsupported characters", async () => {
    const response = await request(
      createAppWithRouter(new InMemoryMpesaStore()),
    )
      .post("/api/v1/mpesa/stk-push")
      .set("x-mpesa-api-key", apiKey)
      .set("Idempotency-Key", "invalid key!")
      .send({
        amount: 100,
        phone: "0712345678",
        accountReference: "INV-BAD",
      });

    expect(response.status).toBe(400);
  });

  it("validates STK inputs and normalizes Kenyan phone numbers before calling Daraja", async () => {
    const store = new InMemoryMpesaStore();
    const fetchImpl = vi.fn<typeof fetch>();
    fetchImpl.mockResolvedValueOnce(
      Response.json({ access_token: "sandbox-token", expires_in: 3600 }),
    );
    fetchImpl.mockResolvedValueOnce(
      Response.json({
        ResponseCode: "0",
        MerchantRequestID: "merchant-1",
        CheckoutRequestID: "checkout-1",
        ResponseDescription: "Accepted",
      }),
    );
    const app = createAppWithRouter(store, fetchImpl);

    const invalid = await request(app)
      .post("/api/payments/mpesa/stk-push")
      .set("Authorization", `Bearer ${apiKey}`)
      .set("Idempotency-Key", "stk-invalid-001")
      .send({
        amount: 0,
        phone: "0712345678",
        accountReference: "INV-001",
      });
    expect(invalid.status).toBe(400);
    expect(fetchImpl).not.toHaveBeenCalled();

    const response = await request(app)
      .post("/api/payments/mpesa/stk-push")
      .set("Authorization", `Bearer ${apiKey}`)
      .set("Idempotency-Key", "stk-valid-0001")
      .send({
        amount: 1200,
        phone: "0712345678",
        accountReference: "INV-001",
      });

    expect(response.status).toBe(202);
    expect(response.body.CheckoutRequestID).toBe("checkout-1");
    expect(store.payments[0]?.phone).toBe("254712345678");
    expect(store.payments[0]?.checkout_request_id).toBe("checkout-1");
    const submittedPayload = JSON.parse(
      String(fetchImpl.mock.calls[1]?.[1]?.body),
    ) as Record<string, unknown>;
    expect(submittedPayload.PartyA).toBe("254712345678");
    expect(submittedPayload.Amount).toBe(1200);
    expect(submittedPayload.CallBackURL).toContain(
      `/callbacks/${callbackToken}/stk`,
    );
  });

  it("does not submit a second STK request for a reused idempotency key", async () => {
    const store = new InMemoryMpesaStore();
    const fetchImpl = vi.fn<typeof fetch>();
    fetchImpl.mockResolvedValueOnce(
      Response.json({ access_token: "sandbox-token", expires_in: 3600 }),
    );
    fetchImpl.mockResolvedValueOnce(
      Response.json({
        ResponseCode: "0",
        MerchantRequestID: "merchant-1",
        CheckoutRequestID: "checkout-1",
        ResponseDescription: "Accepted",
      }),
    );
    const app = createAppWithRouter(store, fetchImpl);
    const payload = {
      amount: 1200,
      phone: "254712345678",
      accountReference: "INV-001",
    };

    await request(app)
      .post("/api/payments/mpesa/stk-push")
      .set("Authorization", `Bearer ${apiKey}`)
      .set("Idempotency-Key", "stk-repeat-0001")
      .send(payload)
      .expect(202);
    const repeated = await request(app)
      .post("/api/payments/mpesa/stk-push")
      .set("Authorization", `Bearer ${apiKey}`)
      .set("Idempotency-Key", "stk-repeat-0001")
      .send(payload);

    expect(repeated.status).toBe(200);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("allows one same-key retry when token acquisition proves the STK POST was not sent", async () => {
    const store = new InMemoryMpesaStore();
    const fetchImpl = vi.fn<typeof fetch>();
    fetchImpl.mockRejectedValueOnce(new TypeError("OAuth connection failed"));
    fetchImpl.mockResolvedValueOnce(
      Response.json({ access_token: "sandbox-token", expires_in: 3600 }),
    );
    fetchImpl.mockResolvedValueOnce(
      Response.json({
        ResponseCode: "0",
        MerchantRequestID: "merchant-retried",
        CheckoutRequestID: "checkout-retried",
      }),
    );
    const app = createAppWithRouter(store, fetchImpl);
    const send = () =>
      request(app)
        .post("/api/payments/mpesa/stk-push")
        .set("x-mpesa-api-key", apiKey)
        .set("Idempotency-Key", "stk-safe-retry-001")
        .send({
          amount: 100,
          phone: "0712345678",
          accountReference: "INV-RETRY",
        });

    const first = await send();
    expect(first.status).toBe(502);
    expect(store.payments[0]?.status).toBe("NOT_SENT");

    const retried = await send();
    expect(retried.status).toBe(202);
    expect(retried.body.status).toBe("PENDING");
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it.each(treasuryRetryCases)(
    "allows a same-key $operation retry when token acquisition proves the POST was not sent",
    async ({ operation, path, idempotencyKey, payload }) => {
      const store = new InMemoryMpesaStore();
      const fetchImpl = vi.fn<typeof fetch>();
      fetchImpl.mockRejectedValueOnce(new TypeError("OAuth connection failed"));
      fetchImpl.mockResolvedValueOnce(
        Response.json({ access_token: "sandbox-token", expires_in: 3600 }),
      );
      fetchImpl.mockResolvedValueOnce(
        Response.json({
          ResponseCode: "0",
          ConversationID: "conversation-retried",
          OriginatorConversationID: "originator-retried",
        }),
      );
      const app = createAppWithRouter(store, fetchImpl);
      const send = () =>
        request(app)
          .post(`/api/payments/mpesa${path}`)
          .set("x-mpesa-api-key", apiKey)
          .set("Idempotency-Key", idempotencyKey)
          .send(payload);

      const first = await send();
      expect(first.status).toBe(502);
      expect(store.payments[0]?.status).toBe("NOT_SENT");

      const retried = await send();
      expect(retried.status).toBe(202);
      expect(retried.body.status).toBe("PENDING");
      expect(fetchImpl).toHaveBeenCalledTimes(3);
    },
  );

  it.each(treasuryRetryCases)(
    "returns existing PENDING $operation without redispatch",
    async ({ operation, path, idempotencyKey, payload }) => {
      const store = new InMemoryMpesaStore();
      await store.createPayment({
        operation,
        status: "PENDING",
        idempotencyKey,
      });
      const fetchImpl = vi.fn<typeof fetch>();

      const response = await request(createAppWithRouter(store, fetchImpl))
        .post(`/api/payments/mpesa${path}`)
        .set("x-mpesa-api-key", apiKey)
        .set("Idempotency-Key", idempotencyKey)
        .send(payload);

      expect(response.status).toBe(200);
      expect(response.body.status).toBe("PENDING");
      expect(fetchImpl).not.toHaveBeenCalled();
    },
  );

  it("marks STK response-body transport failures unknown and does not redispatch", async () => {
    const store = new InMemoryMpesaStore();
    const fetchImpl = vi.fn<typeof fetch>();
    fetchImpl.mockResolvedValueOnce(
      Response.json({ access_token: "sandbox-token", expires_in: 3600 }),
    );
    fetchImpl.mockResolvedValueOnce(
      new Response(
        new ReadableStream<Uint8Array>({
          start(controller) {
            controller.error(new TypeError("body stream failed"));
          },
        }),
        { status: 200 },
      ),
    );
    const app = createAppWithRouter(store, fetchImpl);
    const send = () =>
      request(app)
        .post("/api/payments/mpesa/stk-push")
        .set("x-mpesa-api-key", apiKey)
        .set("Idempotency-Key", "stk-body-error-01")
        .send({
          amount: 100,
          phone: "0712345678",
          accountReference: "INV-BODY",
        });

    const first = await send();
    const retry = await send();

    expect(first.status).toBe(502);
    expect(store.payments[0]?.status).toBe("UNKNOWN");
    expect(retry.status).toBe(409);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("does not return PENDING for an STK acknowledgement missing its checkout ID", async () => {
    const store = new InMemoryMpesaStore();
    const fetchImpl = vi.fn<typeof fetch>();
    fetchImpl.mockResolvedValueOnce(
      Response.json({ access_token: "sandbox-token", expires_in: 3600 }),
    );
    fetchImpl.mockResolvedValueOnce(
      Response.json({
        ResponseCode: "0",
        MerchantRequestID: "merchant-incomplete",
      }),
    );
    const app = createAppWithRouter(store, fetchImpl);
    const send = () =>
      request(app)
        .post("/api/payments/mpesa/stk-push")
        .set("x-mpesa-api-key", apiKey)
        .set("Idempotency-Key", "stk-missing-id-01")
        .send({
          amount: 100,
          phone: "0712345678",
          accountReference: "INV-MISSING",
        });

    const first = await send();
    const retry = await send();

    expect(first.status).toBe(202);
    expect(first.body.status).toBe("UNKNOWN");
    expect(store.payments[0]?.status).toBe("UNKNOWN");
    expect(retry.status).toBe(409);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("accepts only matching C2B intents during validation callbacks", async () => {
    const store = new InMemoryMpesaStore();
    await store.createPayment({
      operation: "C2B_INTENT",
      amount: 2500,
      externalReference: "INV-002",
      idempotencyKey: "c2b-intent-0001",
    });
    const app = createAppWithRouter(store);

    const accepted = await request(app)
      .post(`/api/payments/mpesa/callbacks/${callbackToken}/c2b/validation`)
      .send({ BillRefNumber: " INV-002 ", TransAmount: "2500.00" });
    const rejected = await request(app)
      .post(`/api/payments/mpesa/callbacks/${callbackToken}/c2b/validation`)
      .send({ BillRefNumber: "INV-UNKNOWN", TransAmount: "2500.00" });

    expect(accepted.body).toEqual({ ResultCode: 0, ResultDesc: "Accepted" });
    expect(rejected.body.ResultCode).toBe("C2B00012");

    const invalidAmount = await request(app)
      .post(`/api/payments/mpesa/callbacks/${callbackToken}/c2b/validation`)
      .send({ BillRefNumber: "INV-002", TransAmount: true });
    expect(invalidAmount.status).toBe(400);
  });

  it("applies the production callback IP allowlist to the resolved source IP", async () => {
    vi.stubEnv("MPESA_ENVIRONMENT", "production");
    vi.stubEnv("MPESA_ALLOWED_IPS", "203.0.113.10");
    const store = new InMemoryMpesaStore();
    await store.createPayment({
      operation: "C2B_INTENT",
      amount: 2500,
      externalReference: "INV-IP",
      idempotencyKey: "c2b-allow-ip-001",
    });
    const app = createAppWithRouter(store);
    const path = `/api/payments/mpesa/callbacks/${callbackToken}/c2b/validation`;

    const allowed = await request(app)
      .post(path)
      .set("X-Forwarded-For", "203.0.113.10")
      .send({ BillRefNumber: "INV-IP", TransAmount: "2500.00" });
    const denied = await request(app)
      .post(path)
      .set("X-Forwarded-For", "198.51.100.11")
      .send({ BillRefNumber: "INV-IP", TransAmount: "2500.00" });

    expect(allowed.status).toBe(200);
    expect(allowed.body).toEqual({ ResultCode: 0, ResultDesc: "Accepted" });
    expect(denied.status).toBe(403);
  });

  it("records C2B confirmations that race after validation and acknowledges receipt replays", async () => {
    const store = new InMemoryMpesaStore();
    await store.createPayment({
      operation: "C2B_INTENT",
      amount: 2500,
      externalReference: "INV-RACE",
      idempotencyKey: "c2b-race-0001",
    });
    const app = createAppWithRouter(store);

    const validation = await request(app)
      .post(`/api/payments/mpesa/callbacks/${callbackToken}/c2b/validation`)
      .send({ BillRefNumber: "INV-RACE", TransAmount: 2500 });
    expect(validation.body.ResultCode).toBe(0);

    await store.completeC2bIntent("INV-RACE", {
      receipt: "QAB1111111",
      amount: 2500,
      phone: "254712345678",
    });

    const confirmationPath = `/api/payments/mpesa/callbacks/${callbackToken}/c2b/confirmation`;
    const confirmation = {
      BillRefNumber: " INV-RACE ",
      TransID: "QAB2222222",
      TransAmount: "2500.00",
      MSISDN: "254712345678",
    };
    const first = await request(app).post(confirmationPath).send(confirmation);
    const replay = await request(app).post(confirmationPath).send(confirmation);

    expect(first.status).toBe(200);
    expect(replay.status).toBe(200);
    expect(
      store.payments.filter((payment) => payment.operation === "C2B_PAYMENT"),
    ).toHaveLength(2);
  });

  it("rejects C2B confirmation amounts that are not numeric values or decimal strings", async () => {
    const response = await request(
      createAppWithRouter(new InMemoryMpesaStore()),
    )
      .post(`/api/payments/mpesa/callbacks/${callbackToken}/c2b/confirmation`)
      .send({
        BillRefNumber: "INV-001",
        TransID: "QAB1234567",
        TransAmount: [100],
        MSISDN: "254712345678",
      });

    expect(response.status).toBe(400);
  });

  it("rejects malformed C2B confirmation callbacks instead of acknowledging them", async () => {
    const response = await request(
      createAppWithRouter(new InMemoryMpesaStore()),
    )
      .post(`/api/payments/mpesa/callbacks/${callbackToken}/c2b/confirmation`)
      .send({});

    expect(response.status).toBe(400);
  });

  it("requires a result code for result callbacks but permits result-less timeout callbacks", async () => {
    const store = new InMemoryMpesaStore();
    const payment = await store.createPayment({
      operation: "B2C_PAYOUT",
      idempotencyKey: "b2c-result-code-01",
    });
    await store.updatePayment(payment.payment.id, {
      conversationId: "conversation-result-code",
    });
    const app = createAppWithRouter(store);

    const missingResultCode = await request(app)
      .post(`/api/payments/mpesa/callbacks/${callbackToken}/b2c/result`)
      .send({ Result: { ConversationID: "conversation-result-code" } });
    const timeout = await request(app)
      .post(`/api/payments/mpesa/callbacks/${callbackToken}/b2c/timeout`)
      .send({
        Result: {
          ConversationID: "conversation-result-code",
          ResultDesc: "Timed out",
        },
      });

    expect(missingResultCode.status).toBe(400);
    expect(timeout.status).toBe(200);
    expect(store.payments[0]?.status).toBe("TIMED_OUT");
  });

  it("does not allow a timeout callback to overwrite a completed payment", async () => {
    const store = new InMemoryMpesaStore();
    const payment = await store.createPayment({
      operation: "B2C_PAYOUT",
      status: "COMPLETED",
      idempotencyKey: "b2c-timeout-completed",
    });
    await store.updatePayment(payment.payment.id, {
      conversationId: "conversation-completed",
    });

    const response = await request(createAppWithRouter(store))
      .post(`/api/payments/mpesa/callbacks/${callbackToken}/b2c/timeout`)
      .send({
        Result: {
          ConversationID: "conversation-completed",
          ResultDesc: "Late timeout",
        },
      });

    expect(response.status).toBe(200);
    expect(store.payments[0]?.status).toBe("COMPLETED");
  });

  it("finds callbacks by either conversation ID and returns persisted balance details", async () => {
    const store = new InMemoryMpesaStore();
    const payment = await store.createPayment({
      operation: "ACCOUNT_BALANCE",
      idempotencyKey: "balance-operation-01",
    });
    await store.updatePayment(payment.payment.id, {
      conversationId: "balance-conversation",
    });
    const app = createAppWithRouter(store);

    const callback = await request(app)
      .post(`/api/payments/mpesa/callbacks/${callbackToken}/transaction/result`)
      .send({
        Result: {
          OriginatorConversationID: "not-yet-matched",
          ConversationID: "balance-conversation",
          ResultCode: 0,
          ResultParameters: {
            ResultParameter: [
              { Key: "AccountBalance", Value: "KES 1,250.00" },
              { Key: "WorkingAccount", Value: 1250 },
            ],
          },
        },
      });
    const lookup = await request(app)
      .get(`/api/payments/mpesa/transactions/${payment.payment.id}`)
      .set("x-mpesa-api-key", apiKey);

    expect(callback.status).toBe(200);
    expect(lookup.status).toBe(200);
    expect(lookup.body.balance_details).toEqual([
      { key: "AccountBalance", value: "KES 1,250.00" },
      { key: "WorkingAccount", value: 1250 },
    ]);
  });

  it("reconciles an STK callback only after Daraja confirms its request ID", async () => {
    const store = new InMemoryMpesaStore();
    const created = await store.createPayment({
      operation: "STK_PUSH",
      status: "PENDING",
      amount: 1200,
      phone: "254712345678",
      idempotencyKey: "stk-callback-0001",
    });
    await store.updatePayment(created.payment.id, {
      checkoutRequestId: "checkout-callback-1",
    });
    const fetchImpl = vi.fn<typeof fetch>();
    fetchImpl.mockResolvedValueOnce(
      Response.json({ access_token: "sandbox-token", expires_in: 3600 }),
    );
    fetchImpl.mockResolvedValueOnce(
      Response.json({
        ResultCode: "0",
        CheckoutRequestID: "checkout-callback-1",
        ResultDesc: "The service request is processed successfully.",
      }),
    );
    const app = createAppWithRouter(store, fetchImpl);

    const response = await request(app)
      .post(`/api/payments/mpesa/callbacks/${callbackToken}/stk`)
      .send({
        Body: {
          stkCallback: {
            CheckoutRequestID: "checkout-callback-1",
            ResultCode: 0,
            ResultDesc: "Success",
            CallbackMetadata: {
              Item: [
                { Name: "Amount", Value: 1200 },
                { Name: "MpesaReceiptNumber", Value: "QAB1234567" },
                { Name: "PhoneNumber", Value: 254712345678 },
              ],
            },
          },
        },
      });

    expect(response.status).toBe(200);
    expect(store.payments[0]?.status).toBe("COMPLETED");
    expect(store.payments[0]?.mpesa_receipt).toBe("QAB1234567");
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("keeps an STK callback nonterminal when the Daraja query is not correlated", async () => {
    const store = new InMemoryMpesaStore();
    const created = await store.createPayment({
      operation: "STK_PUSH",
      status: "PENDING",
      amount: 1200,
      phone: "254712345678",
      idempotencyKey: "stk-inconclusive-01",
    });
    await store.updatePayment(created.payment.id, {
      checkoutRequestId: "checkout-inconclusive",
    });
    const fetchImpl = vi.fn<typeof fetch>();
    fetchImpl.mockResolvedValueOnce(
      Response.json({ access_token: "sandbox-token", expires_in: 3600 }),
    );
    fetchImpl.mockResolvedValueOnce(
      Response.json({
        ResultCode: "0",
        CheckoutRequestID: "different-checkout",
      }),
    );

    const response = await request(createAppWithRouter(store, fetchImpl))
      .post(`/api/payments/mpesa/callbacks/${callbackToken}/stk`)
      .send({
        Body: {
          stkCallback: {
            CheckoutRequestID: "checkout-inconclusive",
            ResultCode: 0,
            ResultDesc: "Success",
            CallbackMetadata: {
              Item: [
                { Name: "Amount", Value: 1200 },
                { Name: "PhoneNumber", Value: "254712345678" },
              ],
            },
          },
        },
      });

    expect(response.status).toBe(200);
    expect(store.payments[0]?.status).toBe("UNKNOWN");
  });

  it("does not apply an STK query result for a different checkout request", async () => {
    const store = new InMemoryMpesaStore();
    const created = await store.createPayment({
      operation: "STK_PUSH",
      status: "PENDING",
      amount: 1200,
      phone: "254712345678",
      idempotencyKey: "stk-query-mismatch-1",
    });
    await store.updatePayment(created.payment.id, {
      checkoutRequestId: "checkout-requested",
    });
    const fetchImpl = vi.fn<typeof fetch>();
    fetchImpl.mockResolvedValueOnce(
      Response.json({ access_token: "sandbox-token", expires_in: 3600 }),
    );
    fetchImpl.mockResolvedValueOnce(
      Response.json({
        ResultCode: "1",
        CheckoutRequestID: "checkout-other",
      }),
    );

    const response = await request(createAppWithRouter(store, fetchImpl))
      .post("/api/payments/mpesa/stk-query")
      .set("x-mpesa-api-key", apiKey)
      .send({ checkoutRequestId: "checkout-requested" });

    expect(response.status).toBe(200);
    expect(store.payments[0]?.status).toBe("PENDING");
  });

  it("preserves callback-confirmed success against a later failed STK query", async () => {
    const store = new InMemoryMpesaStore();
    const created = await store.createPayment({
      operation: "STK_PUSH",
      status: "COMPLETED",
      amount: 1200,
      phone: "254712345678",
      idempotencyKey: "stk-query-completed-1",
    });
    await store.updatePayment(created.payment.id, {
      checkoutRequestId: "checkout-completed",
      mpesaReceipt: "QAB1234567",
    });
    const fetchImpl = vi.fn<typeof fetch>();
    fetchImpl.mockResolvedValueOnce(
      Response.json({ access_token: "sandbox-token", expires_in: 3600 }),
    );
    fetchImpl.mockResolvedValueOnce(
      Response.json({
        ResultCode: "1",
        CheckoutRequestID: "checkout-completed",
      }),
    );

    const response = await request(createAppWithRouter(store, fetchImpl))
      .post("/api/payments/mpesa/stk-query")
      .set("x-mpesa-api-key", apiKey)
      .send({ checkoutRequestId: "checkout-completed" });

    expect(response.status).toBe(200);
    expect(store.payments[0]?.status).toBe("COMPLETED");
    expect(store.payments[0]?.mpesa_receipt).toBe("QAB1234567");
  });

  it("does not acknowledge an STK callback without a matching payment", async () => {
    const response = await request(
      createAppWithRouter(new InMemoryMpesaStore()),
    )
      .post(`/api/payments/mpesa/callbacks/${callbackToken}/stk`)
      .send({
        Body: {
          stkCallback: {
            CheckoutRequestID: "unknown-checkout",
            ResultCode: 0,
            ResultDesc: "Success",
          },
        },
      });

    expect(response.status).toBe(503);
  });

  it("rejects callback requests with an invalid callback token", async () => {
    const response = await request(
      createAppWithRouter(new InMemoryMpesaStore()),
    )
      .post("/api/payments/mpesa/callbacks/wrong-token/c2b/validation")
      .send({ BillRefNumber: "INV-001", TransAmount: "1.00" });

    expect(response.status).toBe(401);
  });
});

function createAppWithRouter(
  store: MpesaStore,
  fetchImpl: typeof fetch = fetch,
  includeApiKey = true,
) {
  const app = express();
  app.set("trust proxy", 1);
  app.use(express.json());
  app.use(
    "/api/payments/mpesa",
    createMpesaRouter({
      store,
      getApiKey: () => (includeApiKey ? apiKey : undefined),
      fetchImpl,
    }),
  );
  app.use(
    "/api/v1/mpesa",
    createMpesaRouter({
      store,
      getApiKey: () => (includeApiKey ? apiKey : undefined),
      fetchImpl,
    }),
  );
  app.use(mpesaErrorHandler);
  return app;
}
