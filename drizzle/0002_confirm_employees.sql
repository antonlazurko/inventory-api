ALTER TABLE `employees` ADD `confirmed_at` integer;--> statement-breakpoint
ALTER TABLE `employees` ADD `confirmed_by` integer REFERENCES employees(id);--> statement-breakpoint
-- An Admin is always Confirmed. Existing Staff stay unconfirmed until an Admin confirms them.
UPDATE `employees` SET `confirmed_at` = unixepoch() * 1000 WHERE `role` = 'admin';
