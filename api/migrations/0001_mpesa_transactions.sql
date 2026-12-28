CREATE TABLE IF NOT EXISTS mpesa_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  operation text NOT NULL,
  status text NOT NULL DEFAULT 'PENDING',
  amount numeric(14, 2),
  phone text,
  external_reference text,
  idempotency_key text UNIQUE,
  request_fingerprint text,
  merchant_request_id text UNIQUE,
  checkout_request_id text UNIQUE,
  conversation_id text UNIQUE,
  originator_conversation_id text UNIQUE,
  mpesa_receipt text UNIQUE,
  result_code text,
  result_description text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT mpesa_transactions_amount_nonnegative CHECK (amount IS NULL OR amount > 0)
);

CREATE INDEX IF NOT EXISTS mpesa_transactions_external_reference_idx
  ON mpesa_transactions (external_reference);

CREATE UNIQUE INDEX IF NOT EXISTS mpesa_transactions_pending_c2b_reference_idx
  ON mpesa_transactions (external_reference)
  WHERE operation = 'C2B_INTENT' AND status = 'PENDING';
