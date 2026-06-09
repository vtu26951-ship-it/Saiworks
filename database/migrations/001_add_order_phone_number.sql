SET @column_exists = (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'orders'
    AND COLUMN_NAME = 'phone_number'
);

SET @sql = IF(
  @column_exists = 0,
  'ALTER TABLE orders ADD COLUMN phone_number VARCHAR(40) NOT NULL DEFAULT '''' AFTER customer_name',
  'SELECT ''phone_number already exists'' AS message'
);

PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
