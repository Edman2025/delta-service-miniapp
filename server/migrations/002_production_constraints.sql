CREATE UNIQUE INDEX IF NOT EXISTS delta_orders_id_uidx
  ON delta_orders ((data->>'id'));

CREATE UNIQUE INDEX IF NOT EXISTS delta_payments_id_uidx
  ON delta_payments ((data->>'id'));

CREATE UNIQUE INDEX IF NOT EXISTS delta_payments_transaction_uidx
  ON delta_payments ((data->>'transactionId'))
  WHERE COALESCE(data->>'transactionId', '') <> '';

CREATE UNIQUE INDEX IF NOT EXISTS delta_payments_refund_no_uidx
  ON delta_payments ((data->'refund'->>'outRefundNo'))
  WHERE COALESCE(data->'refund'->>'outRefundNo', '') <> '';
