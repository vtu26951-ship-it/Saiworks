ALTER TABLE expenses
  ADD COLUMN blouse_type VARCHAR(40) NOT NULL DEFAULT 'Work Blouse' AFTER expense_name;
