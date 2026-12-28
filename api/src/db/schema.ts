import {
  check,
  index,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const mpesaTransactions = pgTable(
  "mpesa_transactions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    operation: text("operation").notNull(),
    status: text("status").default("PENDING").notNull(),
    amount: numeric("amount", { precision: 14, scale: 2 }),
    phone: text("phone"),
    externalReference: text("external_reference"),
    idempotencyKey: text("idempotency_key"),
    requestFingerprint: text("request_fingerprint"),
    merchantRequestId: text("merchant_request_id"),
    checkoutRequestId: text("checkout_request_id"),
    conversationId: text("conversation_id"),
    originatorConversationId: text("originator_conversation_id"),
    mpesaReceipt: text("mpesa_receipt"),
    resultCode: text("result_code"),
    resultDescription: text("result_description"),
    balanceDetails:
      jsonb("balance_details").$type<
        Array<{ key: string; value: string | number }>
      >(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("mpesa_transactions_external_reference_idx").on(
      table.externalReference,
    ),
    uniqueIndex("mpesa_transactions_idempotency_key_key").on(
      table.idempotencyKey,
    ),
    uniqueIndex("mpesa_transactions_merchant_request_id_key").on(
      table.merchantRequestId,
    ),
    uniqueIndex("mpesa_transactions_checkout_request_id_key").on(
      table.checkoutRequestId,
    ),
    uniqueIndex("mpesa_transactions_conversation_id_key").on(
      table.conversationId,
    ),
    uniqueIndex("mpesa_transactions_originator_conversation_id_key").on(
      table.originatorConversationId,
    ),
    uniqueIndex("mpesa_transactions_mpesa_receipt_key").on(table.mpesaReceipt),
    uniqueIndex("mpesa_transactions_pending_c2b_reference_idx")
      .on(table.externalReference)
      .where(
        sql`${table.operation} = 'C2B_INTENT' AND ${table.status} = 'PENDING'`,
      ),
    check(
      "mpesa_transactions_amount_nonnegative",
      sql`${table.amount} IS NULL OR ${table.amount} > 0`,
    ),
  ],
);
