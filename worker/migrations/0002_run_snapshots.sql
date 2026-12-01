-- Existing active runs use the preserved v2.0 quiz and v4 copy.
ALTER TABLE runs ADD COLUMN snapshot TEXT;
ALTER TABLE runs ADD COLUMN revision INTEGER NOT NULL DEFAULT 0;
ALTER TABLE codes ADD COLUMN order_key TEXT;
CREATE UNIQUE INDEX idx_codes_order_key ON codes(order_key) WHERE order_key IS NOT NULL;
