ALTER TABLE mpesa_transactions
  ADD COLUMN IF NOT EXISTS balance_details jsonb;
