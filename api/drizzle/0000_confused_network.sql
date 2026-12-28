CREATE TABLE "mpesa_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"operation" text NOT NULL,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"amount" numeric(14, 2),
	"phone" text,
	"external_reference" text,
	"idempotency_key" text,
	"request_fingerprint" text,
	"merchant_request_id" text,
	"checkout_request_id" text,
	"conversation_id" text,
	"originator_conversation_id" text,
	"mpesa_receipt" text,
	"result_code" text,
	"result_description" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mpesa_transactions_amount_nonnegative" CHECK ("mpesa_transactions"."amount" IS NULL OR "mpesa_transactions"."amount" > 0)
);
--> statement-breakpoint
CREATE INDEX "mpesa_transactions_external_reference_idx" ON "mpesa_transactions" USING btree ("external_reference");--> statement-breakpoint
CREATE UNIQUE INDEX "mpesa_transactions_idempotency_key_key" ON "mpesa_transactions" USING btree ("idempotency_key");--> statement-breakpoint
CREATE UNIQUE INDEX "mpesa_transactions_merchant_request_id_key" ON "mpesa_transactions" USING btree ("merchant_request_id");--> statement-breakpoint
CREATE UNIQUE INDEX "mpesa_transactions_checkout_request_id_key" ON "mpesa_transactions" USING btree ("checkout_request_id");--> statement-breakpoint
CREATE UNIQUE INDEX "mpesa_transactions_conversation_id_key" ON "mpesa_transactions" USING btree ("conversation_id");--> statement-breakpoint
CREATE UNIQUE INDEX "mpesa_transactions_originator_conversation_id_key" ON "mpesa_transactions" USING btree ("originator_conversation_id");--> statement-breakpoint
CREATE UNIQUE INDEX "mpesa_transactions_mpesa_receipt_key" ON "mpesa_transactions" USING btree ("mpesa_receipt");--> statement-breakpoint
CREATE UNIQUE INDEX "mpesa_transactions_pending_c2b_reference_idx" ON "mpesa_transactions" USING btree ("external_reference") WHERE "mpesa_transactions"."operation" = 'C2B_INTENT' AND "mpesa_transactions"."status" = 'PENDING';