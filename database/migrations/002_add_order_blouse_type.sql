SET @has_blouse_type := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'orders'
    AND COLUMN_NAME = 'blouse_type'
);

SET @add_blouse_type := IF(
  @has_blouse_type = 0,
  'ALTER TABLE orders ADD COLUMN blouse_type ENUM(''Work'', ''Normal'') NOT NULL DEFAULT ''Work'' AFTER phone_number',
  'SELECT 1'
);

PREPARE add_blouse_type_statement FROM @add_blouse_type;
EXECUTE add_blouse_type_statement;
DEALLOCATE PREPARE add_blouse_type_statement;

ALTER TABLE orders
  MODIFY COLUMN design_name VARCHAR(160) NOT NULL DEFAULT '',
  MODIFY COLUMN design_code VARCHAR(80) NOT NULL DEFAULT '',
  MODIFY COLUMN design_image_path VARCHAR(255) NOT NULL DEFAULT '',
  MODIFY COLUMN original_filename VARCHAR(255) NOT NULL DEFAULT '';
