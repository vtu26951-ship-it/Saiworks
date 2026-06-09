CREATE DATABASE IF NOT EXISTS stitch_atelier
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE stitch_atelier;

CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(190) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('admin', 'staff') NOT NULL DEFAULT 'staff',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY users_email_unique (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS designs (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  design_code VARCHAR(80) NOT NULL,
  total_stitches INT UNSIGNED NOT NULL,
  image_path VARCHAR(255) NOT NULL,
  original_filename VARCHAR(255) NOT NULL,
  created_by INT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY designs_code_index (design_code),
  KEY designs_created_by_index (created_by),
  CONSTRAINT designs_created_by_fk
    FOREIGN KEY (created_by) REFERENCES users(id)
    ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS orders (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  customer_name VARCHAR(160) NOT NULL,
  phone_number VARCHAR(40) NOT NULL DEFAULT '',
  blouse_type ENUM('Work', 'Normal') NOT NULL DEFAULT 'Work',
  design_name VARCHAR(160) NOT NULL DEFAULT '',
  design_code VARCHAR(80) NOT NULL DEFAULT '',
  rate DECIMAL(10,2) NOT NULL DEFAULT 0,
  stitching_cost DECIMAL(10,2) NOT NULL DEFAULT 0,
  order_date DATE NOT NULL,
  delivery_date DATE NOT NULL,
  advance_payment DECIMAL(10,2) NOT NULL DEFAULT 0,
  balance_payment DECIMAL(10,2) NOT NULL DEFAULT 0,
  design_image_path VARCHAR(255) NOT NULL DEFAULT '',
  original_filename VARCHAR(255) NOT NULL DEFAULT '',
  notes TEXT NULL,
  status ENUM('Pending', 'In Progress', 'Completed', 'Delivered') NOT NULL DEFAULT 'Pending',
  created_by INT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY orders_customer_index (customer_name),
  KEY orders_design_code_index (design_code),
  KEY orders_created_by_index (created_by),
  CONSTRAINT orders_created_by_fk
    FOREIGN KEY (created_by) REFERENCES users(id)
    ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS expenses (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  expense_name VARCHAR(180) NOT NULL,
  blouse_type VARCHAR(40) NOT NULL DEFAULT 'Work Blouse',
  category VARCHAR(80) NOT NULL,
  expense_date DATE NOT NULL,
  cost DECIMAL(10,2) NOT NULL DEFAULT 0,
  notes VARCHAR(255) NOT NULL DEFAULT '',
  created_by INT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY expenses_date_index (expense_date),
  KEY expenses_category_index (category),
  KEY expenses_created_by_index (created_by),
  CONSTRAINT expenses_created_by_fk
    FOREIGN KEY (created_by) REFERENCES users(id)
    ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
