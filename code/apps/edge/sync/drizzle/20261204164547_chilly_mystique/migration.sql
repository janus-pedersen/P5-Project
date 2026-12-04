CREATE TABLE `packet` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`type` text NOT NULL,
	`payload` text NOT NULL,
	`sent` integer DEFAULT false NOT NULL
);
