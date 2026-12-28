import { and, eq, notInArray, or, sql } from "drizzle-orm";
import { z } from "zod";
import { getDatabase } from "../../config/database.js";
import { mpesaTransactions } from "../../db/schema.js";
import { MpesaProviderError } from "./mpesa.daraja.js";

export {
  createDarajaClient,
  createStkPassword,
  getMpesaCredentials,
  MpesaProviderError,
  normalizeMpesaPhone,
} from "./mpesa.daraja.js";

const paymentSchema = z.object({
  id: z.string().uuid(),
  operation: z.string(),
  status: z.string(),
  amount: z.union([z.string(), z.number()]).nullable(),
  phone: z.string().nullable(),
  external_reference: z.string().nullable(),
  idempotency_key: z.string().nullable(),
  request_fingerprint: z.string().nullable(),
  merchant_request_id: z.string().nullable(),
  checkout_request_id: z.string().nullable(),
  conversation_id: z.string().nullable(),
  originator_conversation_id: z.string().nullable(),
  mpesa_receipt: z.string().nullable(),
  result_code: z.string().nullable(),
  result_description: z.string().nullable(),
  balance_details: z
    .array(
      z.object({
        key: z.string(),
        value: z.union([z.string(), z.number()]),
      }),
    )
    .nullable(),
});

export type MpesaPayment = z.infer<typeof paymentSchema>;

export interface NewMpesaPayment {
  operation: string;
  amount?: number;
  phone?: string;
  externalReference?: string;
  idempotencyKey?: string;
  fingerprint?: string;
  status?: string;
}

export interface MpesaPaymentPatch {
  status?: string;
  merchantRequestId?: string;
  checkoutRequestId?: string;
  conversationId?: string;
  originatorConversationId?: string;
  mpesaReceipt?: string;
  resultCode?: string;
  resultDescription?: string;
  balanceDetails?: Array<{ key: string; value: string | number }>;
  amount?: number;
  phone?: string;
}

export interface MpesaStore {
  createPayment(
    payment: NewMpesaPayment,
  ): Promise<{ payment: MpesaPayment; created: boolean }>;
  updatePayment(id: string, patch: MpesaPaymentPatch): Promise<void>;
  updatePaymentUnlessCompleted(
    id: string,
    patch: MpesaPaymentPatch,
  ): Promise<void>;
  claimNotSentRetry(id: string): Promise<boolean>;
  findPaymentById(id: string): Promise<MpesaPayment | undefined>;
  findPaymentByCheckoutRequestId(
    checkoutRequestId: string,
  ): Promise<MpesaPayment | undefined>;
  findPaymentByConversationId(
    conversationId: string,
  ): Promise<MpesaPayment | undefined>;
  findC2bIntent(reference: string): Promise<MpesaPayment | undefined>;
  completeC2bIntent(
    reference: string,
    input: { receipt: string; amount: number; phone: string },
  ): Promise<boolean>;
}

export function createMpesaStore(
  connectionString = process.env.DATABASE_URL,
): MpesaStore {
  if (!connectionString) {
    throw new MpesaProviderError(
      "Neon database is not configured. Set DATABASE_URL.",
      503,
    );
  }

  const db = getDatabase(connectionString);

  const paymentColumns = {
    id: mpesaTransactions.id,
    operation: mpesaTransactions.operation,
    status: mpesaTransactions.status,
    amount: mpesaTransactions.amount,
    phone: mpesaTransactions.phone,
    external_reference: mpesaTransactions.externalReference,
    idempotency_key: mpesaTransactions.idempotencyKey,
    request_fingerprint: mpesaTransactions.requestFingerprint,
    merchant_request_id: mpesaTransactions.merchantRequestId,
    checkout_request_id: mpesaTransactions.checkoutRequestId,
    conversation_id: mpesaTransactions.conversationId,
    originator_conversation_id: mpesaTransactions.originatorConversationId,
    mpesa_receipt: mpesaTransactions.mpesaReceipt,
    result_code: mpesaTransactions.resultCode,
    result_description: mpesaTransactions.resultDescription,
    balance_details: mpesaTransactions.balanceDetails,
  };

  async function parsePayment(row: unknown): Promise<MpesaPayment> {
    const parsed = paymentSchema.safeParse(row);
    if (!parsed.success) {
      throw new MpesaProviderError(
        "The M-Pesa transaction record is invalid.",
        500,
      );
    }
    return parsed.data;
  }

  async function findC2bPaymentByReceipt(
    receipt: string,
  ): Promise<MpesaPayment | undefined> {
    const rows = await db
      .select(paymentColumns)
      .from(mpesaTransactions)
      .where(eq(mpesaTransactions.mpesaReceipt, receipt))
      .limit(1);
    return rows[0] ? parsePayment(rows[0]) : undefined;
  }

  function isMatchingC2bReplay(
    payment: MpesaPayment,
    reference: string,
    input: { receipt: string; amount: number; phone: string },
  ): boolean {
    return (
      payment.operation === "C2B_PAYMENT" &&
      payment.external_reference === reference &&
      payment.mpesa_receipt === input.receipt &&
      Number(payment.amount) === input.amount &&
      payment.phone === input.phone
    );
  }

  async function acknowledgeC2bReplay(
    reference: string,
    input: { receipt: string; amount: number; phone: string },
  ): Promise<boolean> {
    const existing = await findC2bPaymentByReceipt(input.receipt);
    if (!existing) {
      return false;
    }
    if (isMatchingC2bReplay(existing, reference, input)) {
      return true;
    }
    throw new MpesaProviderError(
      "The M-Pesa receipt is already associated with a different transaction.",
      409,
    );
  }

  async function applyPaymentPatch(
    id: string,
    patch: MpesaPaymentPatch,
    onlyIfNotCompleted: boolean,
  ): Promise<void> {
    const where = onlyIfNotCompleted
      ? and(
          eq(mpesaTransactions.id, id),
          notInArray(mpesaTransactions.status, ["COMPLETED", "SUCCEEDED"]),
        )
      : eq(mpesaTransactions.id, id);

    await db
      .update(mpesaTransactions)
      .set({
        status: patch.status,
        merchantRequestId: patch.merchantRequestId,
        checkoutRequestId: patch.checkoutRequestId,
        conversationId: patch.conversationId,
        originatorConversationId: patch.originatorConversationId,
        mpesaReceipt: patch.mpesaReceipt,
        resultCode: patch.resultCode,
        resultDescription: patch.resultDescription,
        balanceDetails: patch.balanceDetails,
        amount: patch.amount === undefined ? undefined : String(patch.amount),
        phone: patch.phone,
        updatedAt: sql`now()`,
      })
      .where(where);
  }

  async function claimNotSentRetry(id: string): Promise<boolean> {
    const rows = await db
      .update(mpesaTransactions)
      .set({ status: "PENDING", updatedAt: sql`now()` })
      .where(
        and(
          eq(mpesaTransactions.id, id),
          eq(mpesaTransactions.status, "NOT_SENT"),
        ),
      )
      .returning({ id: mpesaTransactions.id });
    return rows.length > 0;
  }

  return {
    async createPayment(payment) {
      const rows = await db
        .insert(mpesaTransactions)
        .values({
          operation: payment.operation,
          status: payment.status ?? "PENDING",
          amount: payment.amount === undefined ? null : String(payment.amount),
          phone: payment.phone ?? null,
          externalReference: payment.externalReference ?? null,
          idempotencyKey: payment.idempotencyKey ?? null,
          requestFingerprint: payment.fingerprint ?? null,
        })
        .onConflictDoNothing()
        .returning(paymentColumns);

      if (rows[0]) {
        return { payment: await parsePayment(rows[0]), created: true };
      }

      if (!payment.idempotencyKey) {
        throw new MpesaProviderError(
          "Could not create the M-Pesa transaction record.",
          500,
        );
      }

      const existing = await db
        .select(paymentColumns)
        .from(mpesaTransactions)
        .where(eq(mpesaTransactions.idempotencyKey, payment.idempotencyKey))
        .limit(1);
      if (existing[0]) {
        const existingPayment = await parsePayment(existing[0]);
        if (
          payment.fingerprint &&
          existingPayment.request_fingerprint !== payment.fingerprint
        ) {
          throw new MpesaProviderError(
            "This Idempotency-Key was already used with a different request.",
            409,
          );
        }
        return { payment: existingPayment, created: false };
      }

      const intent = payment.externalReference
        ? await db
            .select(paymentColumns)
            .from(mpesaTransactions)
            .where(
              and(
                eq(mpesaTransactions.operation, "C2B_INTENT"),
                eq(mpesaTransactions.status, "PENDING"),
                eq(
                  mpesaTransactions.externalReference,
                  payment.externalReference,
                ),
              ),
            )
            .limit(1)
        : [];
      if (intent[0] && payment.operation === "C2B_INTENT") {
        throw new MpesaProviderError(
          "A C2B intent is already pending for this reference.",
          409,
        );
      }

      if (!payment.idempotencyKey) {
        throw new MpesaProviderError(
          "Could not create the M-Pesa transaction record.",
          500,
        );
      }
      throw new MpesaProviderError(
        "Could not load the existing M-Pesa transaction.",
        500,
      );
    },

    async updatePayment(id, patch) {
      await applyPaymentPatch(id, patch, false);
    },

    async updatePaymentUnlessCompleted(id, patch) {
      await applyPaymentPatch(id, patch, true);
    },

    claimNotSentRetry,

    async findPaymentById(id) {
      const rows = await db
        .select(paymentColumns)
        .from(mpesaTransactions)
        .where(eq(mpesaTransactions.id, id))
        .limit(1);
      return rows[0] ? parsePayment(rows[0]) : undefined;
    },

    async findPaymentByCheckoutRequestId(checkoutRequestId) {
      const rows = await db
        .select(paymentColumns)
        .from(mpesaTransactions)
        .where(eq(mpesaTransactions.checkoutRequestId, checkoutRequestId))
        .limit(1);
      return rows[0] ? parsePayment(rows[0]) : undefined;
    },

    async findPaymentByConversationId(conversationId) {
      const rows = await db
        .select(paymentColumns)
        .from(mpesaTransactions)
        .where(
          or(
            eq(mpesaTransactions.conversationId, conversationId),
            eq(mpesaTransactions.originatorConversationId, conversationId),
          ),
        )
        .limit(1);
      return rows[0] ? parsePayment(rows[0]) : undefined;
    },

    async findC2bIntent(reference) {
      const rows = await db
        .select(paymentColumns)
        .from(mpesaTransactions)
        .where(
          and(
            eq(mpesaTransactions.operation, "C2B_INTENT"),
            eq(mpesaTransactions.externalReference, reference),
            eq(mpesaTransactions.status, "PENDING"),
          ),
        )
        .limit(1);
      return rows[0] ? parsePayment(rows[0]) : undefined;
    },

    async completeC2bIntent(reference, input) {
      if (await acknowledgeC2bReplay(reference, input)) {
        return true;
      }

      let updated: Array<{ id: string }>;
      try {
        updated = await db
          .update(mpesaTransactions)
          .set({
            operation: "C2B_PAYMENT",
            status: "COMPLETED",
            mpesaReceipt: input.receipt,
            phone: input.phone,
            updatedAt: sql`now()`,
          })
          .where(
            and(
              eq(mpesaTransactions.operation, "C2B_INTENT"),
              eq(mpesaTransactions.externalReference, reference),
              eq(mpesaTransactions.status, "PENDING"),
              eq(mpesaTransactions.amount, String(input.amount)),
            ),
          )
          .returning({ id: mpesaTransactions.id });
      } catch (error) {
        if (!isUniqueConstraintViolation(error)) {
          throw error;
        }
        return acknowledgeC2bReplay(reference, input);
      }

      if (updated.length > 0) {
        return true;
      }

      const recorded = await db
        .insert(mpesaTransactions)
        .values({
          operation: "C2B_PAYMENT",
          status: "COMPLETED",
          amount: String(input.amount),
          phone: input.phone,
          externalReference: reference,
          mpesaReceipt: input.receipt,
        })
        .onConflictDoNothing()
        .returning({ id: mpesaTransactions.id });
      if (recorded.length > 0) {
        return true;
      }

      return acknowledgeC2bReplay(reference, input);
    },
  };
}

function isUniqueConstraintViolation(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "23505";
}
