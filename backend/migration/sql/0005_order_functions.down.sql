DROP VIEW IF EXISTS v_low_stock;
DROP FUNCTION IF EXISTS fn_sales_summary(uuid, timestamptz, timestamptz);
DROP PROCEDURE IF EXISTS sp_cancel_order(uuid, uuid, uuid);
DROP FUNCTION IF EXISTS fn_place_order(uuid, text, jsonb, text, text, text, uuid, text, boolean, timestamptz);
DROP FUNCTION IF EXISTS fn_next_order_number(uuid);
